#!/usr/bin/env python3
"""Take a newer template version into this project. Run from the project:
    uv run .template/update.py            (the template's latest master)
    uv run .template/update.py v1.2       (a specific tag, branch or commit of the template)

The changes between your version and the new one are applied to .template/ as a three-way patch, so edits
you made there are kept. Conflicts are left for you to resolve.
"""
import os
import subprocess
import sys

from lib import SOURCE_FILE, die, ensure_remote, git, require_project, resolve, source_get, source_set


def main():
    root = require_project()
    if git("status", "--porcelain", "--", ".template", cwd=root).strip():
        die("Commit your changes to .template/ first.")
    if git("diff", "--cached", "--name-only", cwd=root).strip():
        die("Commit or unstage what is staged first.")
    ensure_remote(root)

    old = source_get("commit", root)
    wanted = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TEMPLATE_REF", "master")
    new = resolve(wanted, root)
    if not new:
        die(f"No such template version: {wanted}")
    short = lambda c: git("rev-parse", "--short", c, cwd=root).strip()
    if old == new:
        print(f"Already at {short(new)}.")
        return

    r = subprocess.run(["git", "diff", old, new, "--", ".template"], cwd=root, capture_output=True)
    if r.returncode:
        die(f"Cannot compare with {short(old)}: it is missing from the template's history.")
    source_set("commit", new, root)
    git("add", SOURCE_FILE, cwd=root)
    if r.stdout.strip():
        a = subprocess.run(["git", "apply", "--3way", "--index"], cwd=root, input=r.stdout)
        if a.returncode:
            die("\nSome changes conflict with your edits to .template/. Fix the files listed above, git add them,\n"
                "then commit. To give up instead: git reset --hard HEAD")
    git("commit", "-q", "--no-verify", "-m", f"Update .template to {short(new)} (from {short(old)})", cwd=root)
    print(f"Updated .template/ to {short(new)}.")


if __name__ == "__main__":
    main()
