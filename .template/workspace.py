#!/usr/bin/env python3
"""Open this project's workspace in your browser:
    uv run .template/workspace.py

If the workspace is already running, this just opens another window on it. Otherwise it starts it here, opens a
window, and keeps running until the last window is closed (press Ctrl-C to stop it sooner). Standard library only.
"""
import os
import signal
import subprocess
import sys
import urllib.request
import webbrowser
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER = ROOT / ".template" / "workspace" / "server.py"
sys.path.insert(0, str(SERVER.parent))


def running_url():
    """The address of a workspace already running for this project, or None."""
    import server
    try:
        info = json.loads(server.registry_file(ROOT).read_text())
        with urllib.request.urlopen(f"http://127.0.0.1:{info['port']}/api/alive", timeout=2) as r:
            if json.load(r).get("root") == str(ROOT):
                return f"http://localhost:{info['port']}"
    except (OSError, ValueError, KeyError):
        pass
    return None


def main():
    url = running_url()
    if url:
        print(f"The workspace is already running; opening it again at {url}")
        if sys.stdout.isatty() and not os.environ.get("NO_OPEN"):
            webbrowser.open(url)
        return
    child = subprocess.Popen([sys.executable, str(SERVER), "--root", str(ROOT), "--open"])
    signal.signal(signal.SIGTERM, lambda *_: child.terminate())      # stopping this stops the workspace too
    try:
        child.wait()
    except KeyboardInterrupt:
        child.terminate()
        child.wait()


if __name__ == "__main__":
    main()
