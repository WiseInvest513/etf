#!/usr/bin/env python3
"""Run the shared US macro collector once or watch the local clock."""

import argparse
import fcntl
import json
import os
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from api.macro_calendar import with_fed_release_seed
from api.macro_data import load_snapshot
from api.macro_refresh import collect_snapshot


def atomic_write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")
    os.replace(temporary, path)


def read_json(path):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return {}


def refresh(output, state_path, bootstrap=False, start=None, end=None):
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.with_suffix(".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return {"status": "busy", "provider_requests": 0}
        seed = load_snapshot(ROOT / "api/macro_snapshot.json") or {}
        record = load_snapshot(output) or seed
        if not record:
            raise ValueError("No valid macro seed snapshot")
        record = with_fed_release_seed(record, seed)
        state = read_json(state_path)
        result = collect_snapshot(record, state, time.time(), bootstrap=(start, end) if bootstrap else None)
        if result["status"] != "idle":
            atomic_write(output, record)
            atomic_write(state_path, state)
            result["output"] = str(output)
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT/"_work/local-macro-snapshot.json")
    parser.add_argument("--state", type=Path, default=ROOT/"_work/local-macro-state.json")
    parser.add_argument("--watch", action="store_true")
    parser.add_argument("--bootstrap", action="store_true")
    parser.add_argument("--from", dest="start")
    parser.add_argument("--to", dest="end")
    args = parser.parse_args()
    if os.environ.get("VERCEL") or os.environ.get("APP_ENV") == "production":
        parser.error("This collector is local only")
    if args.bootstrap and (not args.start or not args.end):
        parser.error("--bootstrap requires --from and --to")
    if args.output.resolve() == args.state.resolve():
        parser.error("Snapshot and scheduler state must use different paths")
    while True:
        print(json.dumps(refresh(args.output, args.state, args.bootstrap, args.start, args.end), ensure_ascii=False), flush=True)
        args.bootstrap = False
        if not args.watch:
            return
        time.sleep(30)


if __name__ == "__main__":
    main()
