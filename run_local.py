"""Single-user launcher. Never expose this listener via a tunnel or reverse proxy."""

import os
import subprocess
import sys
from pathlib import Path

if __name__ == "__main__":
    subprocess.run(
        [
            sys.executable,
            "-m",
            "streamlit",
            "run",
            "app.py",
            "--server.address=127.0.0.1",
        ],
        cwd=Path(__file__).resolve().parent,
        env={**os.environ, "TRACE_STORAGE": "local"},
        check=True,
    )
