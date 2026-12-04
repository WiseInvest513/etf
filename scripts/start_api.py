#!/usr/bin/env python3
"""Start the local API with Python 3.12+; the frontend remains on port 5555."""
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]


def main():
    candidates=[str(ROOT/'.venv/bin/python'),sys.executable,shutil.which('python3.12')]
    executable=None
    for candidate in candidates:
        if not candidate or not Path(candidate).is_file():continue
        result=subprocess.run([candidate,'-c','import sys;sys.exit(0 if sys.version_info >= (3,12) else 1)'],capture_output=True)
        if result.returncode==0:
            executable=candidate;break
    if not executable:
        raise SystemExit('Python 3.12+ required. Create .venv with Python 3.12, then install requirements.txt; see README.')
    os.chdir(ROOT)
    os.execv(executable,[executable,'-m','uvicorn','api.index:app','--reload','--host','127.0.0.1','--port','8000'])


if __name__=='__main__':main()
