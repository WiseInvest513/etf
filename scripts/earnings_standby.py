"""Run once on a Mac. Local by default. Never imports the production application."""
import argparse
from collections import Counter
from datetime import date, datetime, timedelta, timezone
import fcntl
from http.client import HTTPException
import json
import os
from pathlib import Path
import sys
import time
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api import earnings_calendar as calendar, earnings_refresh as job, earnings_standby as standby


def now():
    return datetime.now(timezone.utc).replace(microsecond=0)


def load(directory):
    try:
        value = standby.load_file(directory)
        standby.check(value)
        return value
    except FileNotFoundError:
        return {"schemaVersion": 1, "provider": "Nasdaq", "calendar": {}, "results": {}}


def prune(snapshot, instant):
    for section in ("calendar", "results"):
        for key, sample in list(snapshot[section].items()):
            if not instant - standby.TTL <= calendar._observed_time(sample["at"]) <= instant:
                del snapshot[section][key]
    snapshot["attempts"] = {k: v for k, v in snapshot.get("attempts", {}).items()
                            if calendar._observed_time(v) > instant - timedelta(days=2)}


def targets(snapshot, instant, dates, symbols):
    observed = {"coverage": []}
    for key, sample in snapshot["calendar"].items():
        observed["coverage"].append(standby.parse("calendar", key, sample))
    results = {"companies": [standby.parse("results", key, sample)
                             for key, sample in snapshot["results"].items()]}
    today = instant.astimezone(job.NY).date()
    if dates or symbols:
        if len(dates) > job.MAX_CALENDAR_DAYS or len(symbols) > job.MAX_RESULT_COMPANIES:
            raise ValueError("too_many_targets")
        for day in dates:
            parsed = date.fromisoformat(day)
            if not today - timedelta(days=14) <= parsed <= today + timedelta(days=55) or parsed.weekday() >= 5:
                raise ValueError("outside_calendar_window")
        if set(symbols) - set(job.research_universe(observed)):
            raise ValueError("unknown_company")
    else:
        # Failed targets have no successful sample. Defer them so a repeated
        # null holiday or sparse company never monopolises subsequent batches.
        for key, at in snapshot["attempts"].items():
            section = "calendar" if len(key) == 10 and key[4] == "-" else "results"
            accepted = snapshot[section].get(key, {}).get("at")
            if accepted and accepted >= at:
                continue
            if section == "calendar":
                observed["coverage"].append({"date": key, "checkedAt": at, "events": [],
                                             "status": "unavailable", "failureCount": 4})
            else:
                results["companies"].append({"symbol": key, "checkedAt": at, "reports": [],
                                              "status": "unavailable"})
        dates = job._calendar_targets(observed, instant)
        symbols = job._result_targets(observed, results, instant)
    for section, keys in (("calendar", dates), ("results", symbols)):
        for key in dict.fromkeys(keys):
            previous = calendar._observed_time(snapshot["attempts"].get(key))
            if not previous or instant - previous >= timedelta(hours=1):
                yield section, key


def collect(directory, dates=(), symbols=()):
    snapshot = load(directory)
    instant = now()
    previous = calendar._observed_time(snapshot.get("checkedAt"))
    if previous and instant - previous < timedelta(hours=1):
        return {"status": "cooldown", "requests": 0}
    prune(snapshot, instant)
    errors = Counter()
    accepted = []
    calendar_failures = 0
    deadline = time.monotonic() + 120
    for section, key in targets(snapshot, instant, dates, symbols):
        if section == "calendar" and calendar_failures >= 2:
            continue
        if time.monotonic() + 9 > deadline:
            break
        snapshot["attempts"][key] = now().isoformat()
        try:
            raw = job.fetch_day(key, timeout=9) if section == "calendar" else job.fetch_company(key)
            # Only columns consumed by the existing parser are needed in transit.
            data = raw["data"]
            if section == "calendar" and isinstance(data.get("rows"), list):
                columns = ("symbol", "name", "time", "marketCap", "fiscalQuarterEnding")
                data = {"asOf": data["asOf"], "rows": [{k: row.get(k) for k in columns}
                                                       for row in data["rows"]]}
            elif section == "results":
                data = {"symbol": data["symbol"],
                        "earningsSurpriseTable": {"rows": data["earningsSurpriseTable"]["rows"]}}
            sample = {"payload": {"data": data, "status": raw["status"], "message": raw.get("message")},
                      "at": now().isoformat()}
            parsed = standby.parse(section, key, sample)
            if section == "results" and key in snapshot["results"]:
                prior = standby.parse(section, key, snapshot["results"][key])
                if not standby.retains_quarters(prior, parsed):
                    raise ValueError("incomplete_quarters")
            trial = {**snapshot, section: {**snapshot[section], key: sample}}
            if len(standby.encode(trial).encode()) > standby.LIMIT - 4096:
                raise ValueError("standby_capacity")
            standby.check(trial)
            snapshot[section][key] = sample
            accepted.append(key)
        except (OSError, HTTPException, ValueError, TypeError, KeyError, AttributeError, OverflowError) as exc:
            code = job.failure_code(exc)
            errors[code] += 1
            if section == "calendar":
                calendar_failures += 1
            if code in job.DENIED or sum(errors.values()) >= 3:
                break
        time.sleep(0.25)
    requests = len(accepted) + sum(errors.values())
    if requests:
        snapshot["checkedAt"] = now().isoformat()
        if accepted:
            snapshot["generatedAt"] = snapshot["checkedAt"]
        standby.check(snapshot)
        calendar.write_snapshot(directory / standby.FILE, snapshot)
    return {"status": "partial" if errors and accepted else "failed" if errors else "ok" if accepted else "idle",
            "requests": requests, "accepted": accepted, "errors": dict(errors)}


# The one writer uses a distinct key; reject late, duplicate and conflicting publications.
PUBLISH = """
local current = redis.call('GET',KEYS[1])
if current and cjson.decode(current).generatedAt >= ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3])
return 1
"""


def publish(directory, client):
    value = load(directory)
    stamp = calendar._observed_time(value.get("generatedAt"))
    if not stamp or not now() - timedelta(hours=1) <= stamp <= now():
        raise ValueError("not_recent")
    if not value["calendar"] and not value["results"]:
        raise ValueError("no_evidence")
    for section in ("calendar", "results"):
        for key, sample in value[section].items():
            if not stamp - standby.TTL <= calendar._observed_time(sample["at"]) <= stamp:
                raise ValueError("invalid_timestamp")
            standby.parse(section, key, sample)
    sent = client.eval(PUBLISH, keys=[standby.KEY], args=[
        value["generatedAt"], standby.encode(value), int(standby.TTL.total_seconds())])
    return {"status": "published" if sent else "not_newer"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=standby.DEFAULT_DIR)
    parser.add_argument("--date", action="append", default=[])
    parser.add_argument("--symbol", action="append", default=[])
    parser.add_argument("--publish-only", action="store_true")
    args = parser.parse_args()
    args.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (args.directory / ".nasdaq.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.publish_only:
            if args.date or args.symbol:
                parser.error("publish-only does not accept collection options")
            from api.storage_client import bounded_redis
            url = os.environ["WISE_EARNINGS_STANDBY_REST_URL"]
            parsed = urlsplit(url)
            if (parsed.scheme != "https" or not (parsed.hostname or "").endswith(".upstash.io")
                    or parsed.username or parsed.password or parsed.path not in ("", "/")
                    or parsed.query or parsed.fragment):
                raise ValueError("invalid_endpoint")
            report = publish(args.directory, bounded_redis(url, os.environ["WISE_EARNINGS_STANDBY_TOKEN"]))
        else:
            report = collect(args.directory, args.date, args.symbol)
        print(json.dumps(report))
        return int(report["status"] in ("partial", "failed"))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        sys.exit(f"Standby stopped: {type(exc).__name__}")
