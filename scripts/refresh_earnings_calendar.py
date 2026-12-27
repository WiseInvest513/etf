#!/usr/bin/env python3
"""Refresh only earnings schedules; never run QDII or existing production cron jobs.

python3 scripts/refresh_earnings_calendar.py --start 2026-12-07 --days 5
python3 scripts/refresh_earnings_calendar.py --week next
python3 scripts/refresh_earnings_calendar.py --watch

Only Nasdaq's original date endpoint is used, never a reference website's snapshot.
No API key or paid subscription is configured. Public redistribution rights and
production availability must be verified separately before deployment.

--watch is an opt-in foreground local worker (not an installed cron). Checks hourly;
successful near dates refresh every 6h, far dates daily, failures back off from 1h.
The rolling request window is the previous week plus five weeks by default;
retention is bounded to 14 days back / 55 days ahead, at most 2 MB in one file.
No database or quotes/QDII files are written. A failed request never clears a
successful date; a valid empty date does. Three failures stop the current batch.
"""
import argparse
from datetime import date, datetime, timedelta, timezone
import fcntl
from pathlib import Path
import sys
import time
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.earnings_calendar import merge_days, parse_day, read_snapshot, snapshot_path, timestamp, write_snapshot
from api.earnings_refresh import DENIED, _calendar_targets, calendar_due as due, failure_code, fetch_day


def refresh(path, start=None, count=42, force=False, *, rolling=False):
    now = datetime.now(timezone.utc)
    today = now.astimezone(ZoneInfo("America/New_York")).date()
    start = start or today - timedelta(days=7)
    old = read_snapshot(path)
    indexed = {d["date"]: d for d in old.get("coverage", [])}
    updates, failures = [], 0
    targets = ([date.fromisoformat(key) for key in _calendar_targets(old, now)] if rolling else
               [start + timedelta(days=offset) for offset in range(count)])
    for day in targets:
        if day.weekday() >= 5 or (not force and not due(day, indexed.get(day.isoformat(), {}), now)):
            continue
        checked = timestamp()
        try:
            value = parse_day(day.isoformat(), fetch_day(day.isoformat()), checked)
            failures = 0
            print(f'{day}: {len(value["events"])} events', flush=True)
        except Exception as exc:
            value = {"date": day.isoformat(), "status": "unavailable", "checkedAt": checked,
                     "errorCode": failure_code(exc)}
            failures += 1
            print(f"{day}: unavailable ({type(exc).__name__}); retained last success", flush=True)
        updates.append(value)
        if value.get("errorCode") in DENIED:
            print("Provider declined the request; stopped without retry.", flush=True)
            break
        if failures >= 3:
            print("Stopped after 3 consecutive failures; no immediate retries.", flush=True)
            break
        time.sleep(1)
    value = merge_days(old, updates, today)
    write_snapshot(path, value)
    print(f'Saved {len(value["coverage"])} dates / {sum(len(d["events"]) for d in value["coverage"])} events; {path.stat().st_size} bytes', flush=True)
    return sum(d["status"] == "available" for d in updates), len(updates)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=date.fromisoformat)
    parser.add_argument("--week", choices=["this", "next"], help="Fetch a complete US calendar week (five dates)")
    parser.add_argument("--days", type=int, default=42)
    parser.add_argument("--output", type=Path, default=snapshot_path())
    parser.add_argument("--watch", action="store_true", help="Foreground local worker; check once per hour, use per-date TTL")
    parser.add_argument("--force", action="store_true", help="One manual refresh ignoring date TTLs; still honors the circuit breaker")
    args = parser.parse_args()
    if not 1 <= args.days <= 56:
        parser.error("--days must be between 1 and 56")
    if args.week and args.start:
        parser.error("choose --week or --start")
    if args.watch and (args.start or args.week or args.force):
        parser.error("--watch uses rolling dates and TTLs; omit --start, --week and --force")
    if args.week:
        today = datetime.now(ZoneInfo("America/New_York")).date()
        args.start = today - timedelta(days=today.weekday()) + timedelta(days=7 if args.week == "next" else 0)
        args.days = 5
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with open(str(args.output) + ".lock", "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("Earnings refresh already running.")
            return 0
        while True:
            success, attempts = refresh(args.output, args.start, args.days, args.force, rolling=args.watch)
            if not args.watch:
                return 0 if success == attempts else 1
            time.sleep(3600)


if __name__ == "__main__":
    raise SystemExit(main())
