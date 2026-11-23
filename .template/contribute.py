#!/usr/bin/env python3
"""Send improvements you committed to .template/ back to the template. Run from the project:
    uv run .template/contribute.py

Your commits that touched .template/ are applied, with their messages, to a new branch cut from the template's
latest master and pushed. A github.com template gets a fork and a pull request (needs the GitHub CLI, signed in
with `gh auth login`; untested). Any other address gets the branch to review and merge.
"""
import os
import re
import shutil
import subprocess
import tempfile

from lib import SOURCE_FILE, die, ensure_remote, git, require_project, resolve, source_get


def main():
    root = require_project()
    if git("status", "--porcelain", "--", ".template", cwd=root).strip():
        die("Commit your changes to .template/ first.")
    ensure_remote(root)
    url = source_get("url", root)
    base = os.environ.get("TEMPLATE_REF", "master")
    tip = resolve(base, root)
    if not tip:
        die(f"The template has no '{base}' branch.")

    # What to send: commits that changed .template/ (not updates), after the last contribution.
    r = subprocess.run(["git", "rev-parse", "-q", "--verify", "refs/template/contributed"], cwd=root, capture_output=True, text=True)
    since = r.stdout.strip()
    log = ["log", "--reverse", "--no-merges", "--format=%H", f"{since}..HEAD" if since else "HEAD", "--", ".template"]
    commits = []
    for c in git(*log, cwd=root).split():
        files = git("diff-tree", "--root", "--no-commit-id", "--name-only", "-r", c, cwd=root).split("\n")
        files = [f for f in files if f]
        if SOURCE_FILE in files:
            continue
        if any(not f.startswith(".template/") for f in files):
            die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} changes .template/ and other files. "
                "Split it so the template part stands alone.")
        commits.append(c)
    if not commits:
        print("No new commits to .template/ to send.")
        return

    from datetime import datetime
    branch = "contrib/" + datetime.now().strftime("%Y%m%d-%H%M%S")
    wt = os.path.join(tempfile.mkdtemp(), "wt")
    git("worktree", "add", "-q", "-b", branch, wt, tip, cwd=root)
    try:
        sent = 0
        for c in commits:
            patch = subprocess.run(["git", "diff", f"{c}^", c, "--", ".template"], cwd=root, capture_output=True).stdout
            if subprocess.run(["git", "apply", "--3way", "--index"], cwd=wt, input=patch).returncode:
                die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} does not apply to the template's latest version. "
                    "Run .template/update.py first, then try again.")
            if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=wt).returncode == 0:
                continue   # already in the template
            git("commit", "-q", "--no-verify", "-C", c, cwd=wt)
            sent += 1
        if not sent:
            git("update-ref", "refs/template/contributed", "HEAD", cwd=root)
            print("Everything is already in the template.")
            return
        if "github.com" in url:
            if not shutil.which("gh"):
                die("The GitHub CLI is needed: https://cli.github.com, then run: gh auth login")
            repo = re.sub(r"\.git$", "", re.sub(r"^.*github\.com[:/]", "", url))
            login = subprocess.run(["gh", "api", "user", "-q", ".login"], capture_output=True, text=True).stdout.strip()
            subprocess.run(["gh", "repo", "fork", repo, "--clone=false"], capture_output=True)   # no-op if you already have a fork
            fork = os.environ.get("FORK_URL", f"https://github.com/{login}/{repo.split('/')[-1]}")
            git("push", "-q", fork, branch, cwd=wt)
            subprocess.run(["gh", "pr", "create", "--repo", repo, "--head", f"{login}:{branch}", "--base", base, "--fill"], cwd=root, check=False)
        else:
            git("push", "-q", url, branch, cwd=wt)
            print(f"Pushed {sent} commit(s) as branch {branch} to {url}. Review it there and merge it into {base}.")
        git("update-ref", "refs/template/contributed", "HEAD", cwd=root)
    finally:
        subprocess.run(["git", "worktree", "remove", "--force", wt], cwd=root, capture_output=True)
        subprocess.run(["git", "branch", "-qD", branch], cwd=root, capture_output=True)


if __name__ == "__main__":
    main()
