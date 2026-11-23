#!/usr/bin/env python3
"""Run with: uv run .template/workspace/test_gitnotes.py"""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from gitnotes import commit_notes


@unittest.skipUnless(shutil.which("git"), "needs git")
class TestCommitNotes(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        env = {"GIT_AUTHOR_NAME": "T", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "T", "GIT_COMMITTER_EMAIL": "t@example.com"}
        os.environ.update(env)
        self.git("init", "-q"); self.git("commit", "-q", "--allow-empty", "-m", "init")

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *a):
        return subprocess.run(["git", "-C", str(self.root), *a], capture_output=True, text=True).stdout

    def write(self, rel, text):
        p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text)

    def subjects(self):
        return self.git("log", "--format=%s").split("\n")[:-1]

    def test_new_note_then_update_then_remove(self):
        self.write("notes/pricing.md", "# Pricing ideas\n\nfirst\n")
        self.assertTrue(commit_notes(self.root, ["notes/pricing.md"])["committed"])
        self.assertEqual(self.subjects()[0], "Add note: Pricing ideas")
        self.assertFalse(commit_notes(self.root, ["notes/pricing.md"])["committed"])            # unchanged: no empty commit
        self.write("notes/pricing.md", "# Pricing ideas\n\nsecond\n")
        commit_notes(self.root, ["notes/pricing.md"])
        self.assertEqual(self.subjects()[0], "Update note: Pricing ideas")
        (self.root / "notes/pricing.md").unlink()
        commit_notes(self.root, ["notes/pricing.md"])
        self.assertEqual(self.subjects()[0], "Remove note: pricing.md")
        self.assertEqual(self.git("status", "--porcelain").strip(), "")

    def test_only_the_note_is_committed(self):
        self.write("notes/a.md", "# A\n"); self.write("other.md", "not a note\n"); self.write("staged.md", "staged\n")
        self.git("add", "staged.md")
        commit_notes(self.root, ["notes/a.md"])
        self.assertEqual(self.git("show", "--name-only", "--format=", "HEAD").split(), ["notes/a.md"])
        self.assertIn("A  staged.md", self.git("status", "--porcelain"))     # what was staged stays staged, uncommitted
        self.assertIn("?? other.md", self.git("status", "--porcelain"))

    def test_ignores_paths_outside_notes_and_empty_new_notes(self):
        self.write("PROJECT.md", "x\n"); self.write("notes/empty.md", "\n")
        self.assertEqual(commit_notes(self.root, ["PROJECT.md"])["reason"], "not a note")
        self.assertFalse(commit_notes(self.root, ["notes/empty.md"])["committed"])
        self.assertEqual(self.subjects(), ["init"])

    def test_a_failing_hook_is_reported_not_raised(self):
        hooks = self.root / "hooks"; hooks.mkdir()
        hook = hooks / "pre-commit"; hook.write_text("#!/bin/sh\necho 'stale table in a note' >&2\nexit 1\n"); hook.chmod(0o755)
        self.git("config", "core.hooksPath", str(hooks))
        self.write("notes/a.md", "# A\n")
        r = commit_notes(self.root, ["notes/a.md"])
        self.assertFalse(r["committed"]); self.assertIn("stale table", r["error"])


if __name__ == "__main__":
    unittest.main()
