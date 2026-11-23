#!/usr/bin/env python3
"""Workspace server: serves a project's file tree and edits its files.

Usage: uv run .template/workspace/server.py [--root DIR] [--port N] [--open] [--keep-alive]
Standard library only. Binds to localhost, and only answers requests that carry this run's secret token (which the page
it serves holds) from a localhost host name, so another web page open in your browser cannot drive it.
It exits by itself a few seconds after the last browser window using it closes, unless --keep-alive is given. The easy way to start it is: uv run .template/workspace.py
"""
import argparse
import atexit
import hashlib
import hmac
import json
import os
import re
import secrets
import signal
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from email.utils import formatdate
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import parse_qs, urlparse

from gitnotes import commit_notes
from links import mentions, referrers, rename, roles
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import eval_tables

HERE = Path(__file__).parent
# Image files the viewer may load through /img, for pictures and charts in documents.
IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
               ".svg": "image/svg+xml", ".avif": "image/avif"}
# Listed like everything else, but their contents load only when expanded: they hold thousands of files.
HEAVY = {".git", ".venv", "node_modules", "__pycache__"}
NOTES = "notes"
UNTITLED = "untitled"
def should_open() -> bool:
    """Open the browser only when a person started the server from a terminal, never from an agent, script or test."""
    return sys.stdout.isatty() and not os.environ.get("NO_OPEN")


def slug(line: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", re.sub(r"[#*_`>\[\]()!-]+", " ", line).lower()).strip("-")
    return "-".join(s.split("-")[:8])[:60].strip("-")


def autoname(root: Path, rel: str, text: str, final: bool) -> str | None:
    """New path for a still-untitled note, named from its first line, or None.
    Named once there is a second line of content, or when the user leaves the note."""
    p = Path(rel)
    if p.parent.as_posix() != NOTES or not re.fullmatch(UNTITLED + r"(-\d+)?\.md", p.name):
        return None
    lines = [l for l in text.splitlines() if l.strip()]
    if not lines or not (final or len(lines) > 1):
        return None
    base = slug(lines[0])
    if not base:
        return None
    new, n = f"{NOTES}/{base}.md", 2
    while (root / new).exists():
        new, n = f"{NOTES}/{base}-{n}.md", n + 1
    return new


def tree(d: Path, root: Path, shallow: bool = False):
    """The directory as it is on disk. Heavy folders, and everything below a shallow listing, are
    marked lazy and listed empty; the page asks for their contents when they are opened."""
    out = []
    for p in sorted(d.iterdir(), key=lambda p: (p.is_file(), p.name.lower())):
        rel = p.relative_to(root).as_posix()
        if not p.is_dir():
            out.append({"name": p.name, "path": rel, "dir": False})
        elif shallow or p.name in HEAVY:
            out.append({"name": p.name, "path": rel, "dir": True, "lazy": True, "children": []})
        else:
            out.append({"name": p.name, "path": rel, "dir": True, "children": tree(p, root)})
    return out


def registry_file(root: Path) -> Path:
    """Where a running server for this project says so, so the launcher can reuse it."""
    return Path(tempfile.gettempdir()) / f"workspace-{hashlib.sha1(str(root).encode()).hexdigest()[:12]}.json"


class Lifecycle:
    """Browser windows say they are open by pinging; when none is left, the server ends."""
    GONE_AFTER = 120      # a window that stopped pinging (a closed laptop, a crash) counts as gone after this many seconds
    LEFT_FOR = float(os.environ.get("WORKSPACE_LEFT_FOR", 8))   # no window for this long ends the server; a reload leaves and returns well within it (the variable is for tests)

    def __init__(self, ctx, first_grace):
        self.ctx, self.first_grace = ctx, first_grace
        self.clients, self.ever, self.empty_since, self.started = {}, False, None, time.time()

    def touch(self, cid):
        self.clients[cid] = time.time(); self.ever = True; self.empty_since = None

    def leave(self, cid):
        self.clients.pop(cid, None)

    def watch(self, srv):
        def loop():
            while True:
                time.sleep(1)
                now = time.time()
                for cid, t in list(self.clients.items()):
                    if now - t > self.GONE_AFTER:
                        self.clients.pop(cid, None)
                if self.clients:
                    self.empty_since = None
                    continue
                self.empty_since = self.empty_since or now
                waited = now - (self.empty_since if self.ever else self.started)
                if waited > (self.LEFT_FOR if self.ever else self.first_grace):
                    print("The browser window was closed, so the workspace is closing." if self.ever else "No browser window came, so the workspace is closing.", flush=True)
                    srv.shutdown()
                    return
        threading.Thread(target=loop, daemon=True).start()


def make_handler(root: Path, ctx):
    def safe(rel: str) -> Path:
        p = (root / rel).resolve()
        if p != root and root not in p.parents:
            raise PermissionError(rel)
        return p

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def reply(self, code, body, ctype="application/json"):
            data = body if isinstance(body, bytes) else (
                body.encode() if isinstance(body, str) else json.dumps(body).encode())
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def image(self, q):
            """Raw bytes of an image file, for <img> tags, which cannot send the token header: the token comes in the query,
            for this route only. Images only; the path is confined to the root exactly like the API's."""
            if not hmac.compare_digest(q.get("token", ""), ctx.token):
                return self.reply(403, {"error": "missing or wrong token"})
            p = safe(q.get("path", ""))
            ctype = IMAGE_TYPES.get(p.suffix.lower())
            if not ctype:
                return self.reply(415, {"error": "not an image"})
            if not p.is_file():
                return self.reply(404, {"error": "not found"})
            st = p.stat()
            etag = f'"{st.st_mtime_ns:x}-{st.st_size:x}"'
            headers = {"ETag": etag, "Last-Modified": formatdate(st.st_mtime, usegmt=True), "Cache-Control": "no-cache",
                       "X-Content-Type-Options": "nosniff"}
            if ctype == "image/svg+xml":     # an SVG opened directly must not be able to run script
                headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'"
            if etag in (self.headers.get("If-None-Match") or "").split(", "):
                self.send_response(304)
                for k, v in headers.items():
                    self.send_header(k, v)
                self.end_headers()
                return
            data = p.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            for k, v in headers.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def route(self, method):
            u = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            length = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(length).decode() if length else ""
            if (self.headers.get("Host") or "").lower() not in ctx.hosts:          # stops DNS-rebinding from another web page
                return self.reply(403, {"error": "unexpected host"})
            if u.path.startswith("/api/") and u.path != "/api/alive" and not hmac.compare_digest(self.headers.get("X-Workspace-Token", ""), ctx.token):
                return self.reply(403, {"error": "missing or wrong token"})            # stops other pages from using the API
            try:
                if method == "GET" and u.path == "/":
                    page = (HERE / "index.html").read_text(encoding="utf-8").replace("__WORKSPACE_TOKEN__", ctx.token)
                    return self.reply(200, page, "text/html; charset=utf-8")
                if method == "GET" and u.path == "/img":
                    return self.image(q)
                if method == "GET" and u.path == "/api/alive":                          # the launcher asks this before starting a second server
                    return self.reply(200, {"root": str(root)})
                if method == "POST" and u.path in ("/api/ping", "/api/bye"):
                    (ctx.life.touch if u.path == "/api/ping" else ctx.life.leave)(body.strip())
                    return self.reply(200, {"ok": True})
                if method == "GET" and u.path == "/api/tree":
                    if "path" in q:
                        return self.reply(200, {"children": tree(safe(q["path"]), root, shallow=True)})
                    return self.reply(200, {"name": root.name, "children": tree(root, root)})
                if method == "GET" and u.path == "/api/file":
                    return self.reply(200, safe(q["path"]).read_text(), "text/plain; charset=utf-8")
                if method == "GET" and u.path == "/api/stat":
                    return self.reply(200, {"mtime": safe(q["path"]).stat().st_mtime_ns})
                if method == "POST" and u.path == "/api/eval":   # recompute and align the formula tables in a snippet
                    text, errors = eval_tables.process_text(body)
                    return self.reply(200, {"text": text, "errors": errors})
                if method == "GET" and u.path == "/api/info":   # what deleting this path would cost
                    p = safe(q["path"]); rel = p.relative_to(root).as_posix()
                    git = lambda *a: subprocess.run(["git", "-C", str(root), *a], capture_output=True, text=True)
                    return self.reply(200, {"dir": p.is_dir(), "tracked": git("ls-files", "--error-unmatch", "--", rel).returncode == 0,
                                            "modified": bool(git("status", "--porcelain", "--", rel).stdout.strip()), "linkers": referrers(root, rel),
                                            "roles": roles(rel), "mentions": mentions(root, rel)})
                if method == "POST" and u.path == "/api/delete":
                    p = safe(json.loads(body)["path"]); rel = p.relative_to(root).as_posix()
                    if p == root or rel == ".git" or rel.startswith(".git/"):
                        return self.reply(403, {"error": "not allowed"})
                    try:
                        p.rmdir() if p.is_dir() else p.unlink()   # a folder only when it is empty
                    except OSError:
                        return self.reply(409, {"error": "folder is not empty"})
                    return self.reply(200, {"path": rel})
                if method == "POST" and u.path == "/api/commit":   # commit notes (only paths under notes/ are ever committed)
                    rels = [safe(p).relative_to(root).as_posix() for p in json.loads(body)["paths"]]
                    return self.reply(200, commit_notes(root, rels))
                if method == "GET" and u.path == "/api/head":   # the last committed version of a file
                    rel = safe(q["path"]).relative_to(root).as_posix()
                    r = subprocess.run(["git", "-C", str(root), "show", f"HEAD:{rel}"], capture_output=True)
                    return self.reply(404, {"error": "not committed"}) if r.returncode else self.reply(200, r.stdout, "text/plain; charset=utf-8")
                if method == "PUT" and u.path == "/api/file":
                    p = safe(q["path"])
                    # base = the mtime the page last saw (a JavaScript number, so compared as a float); if the file changed since, refuse rather than overwrite it
                    if "base" in q and not p.exists():   # deleted since the page read it: do not quietly bring it back
                        return self.reply(409, {"error": "gone"})
                    if "base" in q and float(p.stat().st_mtime_ns) != float(q["base"]):
                        return self.reply(409, {"error": "changed", "mtime": p.stat().st_mtime_ns})
                    p.parent.mkdir(parents=True, exist_ok=True)
                    p.write_text(body)
                    rel = p.relative_to(root).as_posix()
                    new = autoname(root, rel, body, q.get("final") == "1")
                    if new:
                        rename(root, rel, new)
                        rel, p = new, root / new
                    return self.reply(200, {"path": rel, "mtime": p.stat().st_mtime_ns})
                if method == "POST" and u.path == "/api/rename":
                    req = json.loads(body)
                    changed = rename(root, req["from"], req["to"])
                    return self.reply(200, {"path": req["to"], "changed": changed})
                if method == "POST" and u.path == "/api/new":
                    req = json.loads(body or "{}")
                    if req.get("dir"):
                        safe(req["path"]).mkdir(parents=True, exist_ok=True)
                        return self.reply(200, {"path": req["path"]})
                    rel = req.get("path")
                    if not rel:
                        rel, n = f"{NOTES}/{UNTITLED}.md", 2
                        while (root / rel).exists():
                            rel, n = f"{NOTES}/{UNTITLED}-{n}.md", n + 1
                    p = safe(rel)
                    if p.exists():
                        return self.reply(409, {"error": "exists"})
                    p.parent.mkdir(parents=True, exist_ok=True)
                    p.write_text("")
                    return self.reply(200, {"path": p.relative_to(root).as_posix()})
                return self.reply(404, {"error": "not found"})
            except PermissionError:
                return self.reply(403, {"error": "outside project"})
            except UnicodeDecodeError:
                return self.reply(415, {"error": "not a text file"})
            except FileExistsError:
                return self.reply(409, {"error": "exists"})
            except (FileNotFoundError, KeyError, IsADirectoryError):
                return self.reply(404, {"error": "not found"})

        def do_GET(self):
            self.route("GET")

        def do_PUT(self):
            self.route("PUT")

        def do_POST(self):
            self.route("POST")

    return Handler


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--port", type=int, default=0, help="0 picks a free port")
    ap.add_argument("--open", action="store_true", help="open the page in the browser")
    ap.add_argument("--keep-alive", action="store_true", help="keep running after the last browser window closes")
    a = ap.parse_args()
    root = Path(a.root).resolve()
    ctx = SimpleNamespace(token=os.environ.get("WORKSPACE_TOKEN") or secrets.token_urlsafe(24), hosts=set())
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(root, ctx))
    port = srv.server_address[1]
    ctx.hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    ctx.life = Lifecycle(ctx, first_grace=180 if (a.open and should_open()) else 900)
    url = f"http://localhost:{port}"
    reg = registry_file(root)
    reg.write_text(json.dumps({"pid": os.getpid(), "port": port, "root": str(root)}))

    def cleanup():
        try:
            if json.loads(reg.read_text()).get("pid") == os.getpid():
                reg.unlink()
        except (OSError, ValueError):
            pass
    atexit.register(cleanup)
    signal.signal(signal.SIGTERM, lambda *_: threading.Thread(target=srv.shutdown).start())
    print(f"workspace for {root} at {url}" + ("" if a.keep_alive else "  (closes when the browser window does)"), flush=True)
    if a.open and should_open():
        webbrowser.open(url)
    if not a.keep_alive:
        ctx.life.watch(srv)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        cleanup()


if __name__ == "__main__":
    main()
