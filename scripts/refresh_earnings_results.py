#!/usr/bin/env python3
"""Local bounded refresh: company directory + upcoming large-cap calendar companies.

Retain four reports/company, at most 200 companies / 500 KB. Daily TTL; failures
retry after six hours. No database, production cron, quote or QDII writes.
Usage: python3 scripts/refresh_earnings_results.py [--symbols AVGO,MU] [--force]
"""
import argparse
from datetime import datetime, timezone
import fcntl
import json
from pathlib import Path
import re
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from api.earnings_calendar import read_snapshot as read_calendar, write_snapshot, timestamp
from api.earnings_refresh import fetch_company, research_universe, result_due
from api.earnings_results import MAX_BYTES, MAX_COMPANIES, merge_companies, parse_company, read_snapshot, snapshot_path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--symbols", help="Optional comma-separated symbols; default is the dynamic research universe")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    symbols = sorted(set(args.symbols.upper().split(","))) if args.symbols else research_universe(read_calendar())[:MAX_COMPANIES]
    if len(symbols) > MAX_COMPANIES or any(not re.fullmatch(r"[A-Z0-9][A-Z0-9.^/-]{0,14}", s) for s in symbols):
        parser.error("Provide 1–200 valid company symbols")
    path = snapshot_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(str(path) + ".lock", "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("Results refresh already running")
            return 0
        old = read_snapshot(path)
        indexed = {c["symbol"]: c for c in old.get("companies", [])}
        updates, failures = [], 0
        for symbol in symbols:
            if not args.force and not result_due(indexed.get(symbol, {}), datetime.now(timezone.utc)):
                continue
            checked = timestamp()
            try:
                value = parse_company(symbol, fetch_company(symbol), checked)
                if not value["reports"] and indexed.get(symbol, {}).get("reports"):
                    raise ValueError("Previously reported earnings temporarily empty")
                failures = 0
                print(f'{symbol}: {len(value["reports"])} quarters', flush=True)
            except Exception as exc:
                failures += 1
                value = {"symbol": symbol, "checkedAt": checked, "status": "unavailable", "errorCode": type(exc).__name__}
                print(f"{symbol}: unavailable ({type(exc).__name__}); retained previous results", flush=True)
            updates.append(value)
            # Atomic checkpoints let a cancelled batch keep the successful work.
            merged = merge_companies(old, updates)
            if len(json.dumps(merged, ensure_ascii=False).encode()) > MAX_BYTES:
                raise ValueError("snapshot_limit_exceeded")
            write_snapshot(path, merged)
            if failures >= 3:
                print("Stopped after three consecutive failures", flush=True)
                break
            time.sleep(0.6)
        print(f"Saved {len(read_snapshot(path)['companies'])} companies; {path.stat().st_size if path.exists() else 0} bytes", flush=True)
        return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
