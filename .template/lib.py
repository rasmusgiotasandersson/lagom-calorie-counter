"""Shared by update.py, contribute.py, bootstrap.py and new_project.py. Standard library only.

A project records where its .template/ came from in .template-source (git-config format):
    [template] url = <address>   commit = <template commit .template/ was last synced to>
"""
import subprocess
import sys
from pathlib import Path

SOURCE_FILE = ".template-source"


def die(*message):
    print(*message, file=sys.stderr)
    sys.exit(1)


def git(*args, cwd=None, check=True, input=None):
    """Run git; return its stdout as text. check=False returns the CompletedProcess's stdout even on failure."""
    r = subprocess.run(["git", *args], cwd=cwd, input=input, capture_output=True)
    if check and r.returncode:
        die(r.stderr.decode(errors="replace").strip() or f"git {' '.join(args)} failed")
    return r.stdout.decode(errors="replace")


def git_ok(*args, cwd=None):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True).returncode == 0


def project_root():
    return Path(git("rev-parse", "--show-toplevel").strip())


def source_get(key, root):
    return git("config", "-f", str(root / SOURCE_FILE), f"template.{key}", cwd=root, check=False).strip()


def source_set(key, value, root):
    git("config", "-f", str(root / SOURCE_FILE), f"template.{key}", value, cwd=root)


def require_project():
    root = project_root()
    if not (root / SOURCE_FILE).exists():
        die(f"This is not a project made from the template (no {SOURCE_FILE}).")
    return root


def ensure_remote(root):
    """The template is a fetch-only remote. Its branches arrive as template/*, its tags under refs/template-tags/
    (outside refs/tags/, so `git push --tags` never sends them), and nothing of it is pushed to the project's own origin."""
    url = source_get("url", root)
    if git_ok("remote", "get-url", "template", cwd=root):
        git("remote", "set-url", "template", url, cwd=root)
    else:
        git("remote", "add", "template", url, cwd=root)
        git("config", "remote.template.pushurl", "DISABLED", cwd=root)
        git("config", "remote.template.tagopt", "--no-tags", cwd=root)
        git("config", "--replace-all", "remote.template.fetch", "+refs/heads/*:refs/remotes/template/*", cwd=root)
        git("config", "--add", "remote.template.fetch", "+refs/tags/*:refs/template-tags/*", cwd=root)
    git("fetch", "-q", "template", cwd=root)


def resolve(ref, root):
    """A tag, branch or commit in the template's history -> commit id, or None."""
    for candidate in (f"refs/template-tags/{ref}", f"refs/remotes/template/{ref}", ref):
        r = subprocess.run(["git", "rev-parse", "-q", "--verify", f"{candidate}^{{commit}}"], cwd=root, capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout.strip()
    return None


def need_uv():
    import shutil
    if not shutil.which("uv"):
        die("uv is missing. It runs the template's Python scripts on every operating system and brings the Python version it needs.\n"
            "Install it by following https://docs.astral.sh/uv/getting-started/installation/ (it lists each OS), then run this again.")
