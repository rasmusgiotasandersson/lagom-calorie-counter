#!/usr/bin/env python3
"""Run with: uv run .template/workspace/test_server.py
Starts the real server on a throwaway folder and checks its protection and its auto-close."""
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

TOKEN = "testtoken"


class TestServer(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "proj"; self.root.mkdir()
        env = {**os.environ, "WORKSPACE_TOKEN": TOKEN, "WORKSPACE_LEFT_FOR": "1", "NO_OPEN": "1"}
        self.proc = subprocess.Popen([sys.executable, str(HERE / "server.py"), "--root", str(self.root), "--port", "0"],
                                     stdout=subprocess.PIPE, text=True, env=env)
        line = self.proc.stdout.readline()
        self.port = int(line.split("localhost:")[1].split()[0])
        self.base = f"http://127.0.0.1:{self.port}"

    def tearDown(self):
        self.proc.terminate()
        try:
            self.proc.wait(5)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        self.proc.stdout.close()
        self.tmp.cleanup()

    def call(self, path, body=None, token=TOKEN, host=None):
        headers = {"X-Workspace-Token": token} if token else {}
        if host:
            headers["Host"] = host
        req = urllib.request.Request(self.base + path, data=None if body is None else body.encode(), headers=headers, method="POST" if body is not None else "GET")
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    def raw(self, path, headers=None):
        req = urllib.request.Request(self.base + path, headers=headers or {})
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.read(), r.headers
        except urllib.error.HTTPError as e:
            return e.code, e.read(), e.headers

    def test_images_are_served_for_img_tags(self):
        types = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "svg": "image/svg+xml", "avif": "image/avif"}
        (self.root / "docs").mkdir()
        for ext in types:
            (self.root / "docs" / f"pic.{ext}").write_bytes(b"<svg/>" if ext == "svg" else b"\x00bytes-" + ext.encode())
        for ext, ctype in types.items():
            status, body, h = self.raw(f"/img?path=docs/pic.{ext}&token={TOKEN}")
            self.assertEqual(status, 200); self.assertEqual(h["Content-Type"], ctype)
            self.assertEqual(body, (self.root / "docs" / f"pic.{ext}").read_bytes())
            self.assertEqual(h["X-Content-Type-Options"], "nosniff"); self.assertEqual(h["Cache-Control"], "no-cache")
            self.assertEqual(h["Content-Security-Policy"] if ext == "svg" else None, "default-src 'none'; style-src 'unsafe-inline'" if ext == "svg" else None)
        status, _, h = self.raw(f"/img?path=docs/pic.png&token={TOKEN}")
        self.assertIsNotNone(h["Last-Modified"])
        self.assertEqual(self.raw(f"/img?path=docs/pic.png&token={TOKEN}", {"If-None-Match": h["ETag"]})[0], 304)   # revalidates cheaply
        (self.root / "docs" / "pic.png").write_bytes(b"changed")
        self.assertEqual(self.raw(f"/img?path=docs/pic.png&token={TOKEN}", {"If-None-Match": h["ETag"]})[0], 200)   # a regenerated chart refreshes

    def test_the_image_route_is_confined(self):
        (self.root / "a.png").write_bytes(b"x"); (self.root / "notes.md").write_text("hi")
        outside = Path(self.tmp.name) / "secret.png"; outside.write_bytes(b"secret")
        (self.root / "link.png").symlink_to(outside)
        self.assertEqual(self.raw("/img?path=a.png")[0], 403)                          # no token
        self.assertEqual(self.raw("/img?path=a.png&token=wrong")[0], 403)
        self.assertEqual(self.raw(f"/img?path=a.png&token={TOKEN}", {"Host": "evil.example"})[0], 403)
        self.assertEqual(self.raw(f"/img?path=notes.md&token={TOKEN}")[0], 415)         # not an image
        self.assertEqual(self.raw(f"/img?path=../secret.png&token={TOKEN}")[0], 403)    # escapes the root
        self.assertEqual(self.raw(f"/img?path=link.png&token={TOKEN}")[0], 403)         # symlink out of the root
        status, body, _ = self.raw(f"/img?path=missing.png&token={TOKEN}")
        self.assertEqual(status, 404); self.assertNotIn(str(self.root).encode(), body)
        self.assertEqual(self.raw(f"/img?path=&token={TOKEN}")[0], 415)
        self.assertEqual(self.raw("/api/file?path=a.png&token=" + TOKEN)[0], 403)       # the query token works for /img only

    def exited(self, within):
        end = time.time() + within
        while time.time() < end:
            if self.proc.poll() is not None:
                return True
            time.sleep(0.2)
        return False

    def test_the_api_needs_the_token_and_a_localhost_host(self):
        self.assertEqual(self.call("/api/tree", token=None)[0], 403)
        self.assertEqual(self.call("/api/tree", token="wrong")[0], 403)
        self.assertEqual(self.call("/api/tree")[0], 200)
        self.assertEqual(self.call("/api/tree", host="evil.example")[0], 403)      # DNS rebinding
        self.assertEqual(self.call("/", host="evil.example")[0], 403)
        status, page = self.call("/", token=None)
        self.assertEqual(status, 200); self.assertIn(TOKEN, page); self.assertNotIn("__WORKSPACE_TOKEN__", page)
        self.assertEqual(json.loads(self.call("/api/alive", token=None)[1])["root"], str(self.root.resolve()))

    def test_it_closes_itself_when_the_last_window_goes(self):
        self.call("/api/ping", "window-1")
        time.sleep(2.5)
        self.assertIsNone(self.proc.poll())                   # still open: not closed yet
        self.call("/api/bye", "window-1")
        self.assertTrue(self.exited(6), "the server should end shortly after the last window said goodbye")

    def test_a_reload_does_not_close_it(self):
        self.call("/api/ping", "old"); self.call("/api/bye", "old"); self.call("/api/ping", "new")   # the new page is up before the grace ends
        time.sleep(3)
        self.assertIsNone(self.proc.poll())

    def test_it_removes_its_registry_file_when_it_ends(self):
        reg = next(Path(tempfile.gettempdir()).glob("workspace-*.json"), None)
        self.assertIsNotNone(reg)
        self.call("/api/ping", "w"); self.call("/api/bye", "w")
        self.assertTrue(self.exited(6))
        info = json.loads(reg.read_text()) if reg.exists() else {}
        self.assertNotEqual(info.get("pid"), self.proc.pid)


if __name__ == "__main__":
    unittest.main()
