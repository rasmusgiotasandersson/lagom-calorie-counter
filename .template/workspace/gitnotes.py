"""Commit notes to git as they are edited. Standard library only.

Only paths under notes/ are ever committed, and only those paths (a pathspec commit), so anything else the person has
staged or changed is left alone. The repo's own pre-commit hook still runs.
"""
import subprocess
import threading
from pathlib import Path

NOTES = "notes/"
_lock = threading.Lock()


def _git(root, *args):
    return subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, encoding="utf-8", errors="replace")


def _title(path: Path) -> str:
    for line in path.read_text(errors="ignore").splitlines():
        line = line.strip().lstrip("#").strip()
        if line:
            return line[:70]
    return path.stem


def commit_notes(root: Path, paths: list[str]) -> dict:
    """Commit changes to the given note paths. Returns {"committed": bool, "reason"/"error": str}."""
    root = Path(root).resolve()
    paths = sorted({p for p in paths if p.startswith(NOTES)})
    if not paths:
        return {"committed": False, "reason": "not a note"}
    if _git(root, "rev-parse", "--git-dir").returncode:
        return {"committed": False, "reason": "not a git repository"}
    with _lock:
        tracked = {p: _git(root, "ls-files", "--error-unmatch", "--", p).returncode == 0 for p in paths}
        keep = []
        for p in paths:
            f = root / p
            if f.exists() and not f.read_text(errors="ignore").strip() and not tracked[p]:
                continue                                  # an empty new note is not worth a commit
            keep.append(p)
        if not keep:
            return {"committed": False, "reason": "nothing to commit"}
        _git(root, "add", "--", *keep)                    # also stages a deletion
        if _git(root, "diff", "--cached", "--quiet", "--", *keep).returncode == 0:
            return {"committed": False, "reason": "nothing to commit"}
        if len(keep) == 1:
            p = keep[0]; f = root / p
            verb = "Remove note" if not f.exists() else "Update note" if tracked[p] else "Add note"
            message = f"{verb}: {_title(f) if f.exists() else Path(p).name}"
        else:
            message = "Update notes: " + ", ".join(Path(p).name for p in keep)
        r = _git(root, "commit", "-q", "-m", message, "--", *keep)
        if r.returncode:
            lines = [l for l in (r.stdout + r.stderr).strip().splitlines() if l.strip()]
            return {"committed": False, "error": (lines[-1] if lines else "git commit failed")[:200]}
        return {"committed": True, "message": message}
