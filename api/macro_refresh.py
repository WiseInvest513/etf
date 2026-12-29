"""Collect and publish US macro snapshots at disclosure windows."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
import json
import secrets
import time

import requests

from api.macro_calendar import (
    NASDAQ_API, NY, content_hash, due_days, fed_releases, merge_records, nasdaq_query_day,
    normalize_day, releases_with_fed_schedule, validate_release_day, with_fed_release_seed,
)
from api.macro_data import (
    CALENDARS, DETAIL_SERIES, KEY, METRIC_SERIES, PARSERS, SERIES, detail_raw_limit,
    fed_release_month, fed_release_url, parse_fred_csv, shifted_month,
)

LOCK_KEY = "wise:job-lock:macro"

# Keep the whole snapshot and its scheduler state in one atomic write.
# Recheck the lease inside Redis so an expired worker cannot supersede a new one.
COMMIT = """
if redis.call('get', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('set', KEYS[2], ARGV[2])
return 1
"""
UNLOCK = """
if redis.call('get', KEYS[1]) == ARGV[1] then
    return redis.call('del', KEYS[1])
end
return 0
"""


def collect_day(day, now):
    response = requests.get(NASDAQ_API, params={"date": nasdaq_query_day(day)},
        headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json,text/plain,*/*", "Referer": "https://www.nasdaq.com/"}, timeout=(4, 12))
    response.raise_for_status()
    if len(response.content) > 2_000_000:
        raise ValueError("Unexpected calendar payload size")
    payload = response.json()
    # A response crossing the deadline cannot be treated as a pre-release
    # observation merely because the scheduled tick began before publication.
    stamp = datetime.fromtimestamp(max(now, time.time()), timezone.utc).isoformat()
    rows, excluded = normalize_day(payload, day, stamp)
    # Future published results are a wrong-date or wrong-provider response.
    if any(r.get("actual") and r.get("at") and r["at"] > stamp for r in rows):
        raise ValueError("Calendar has premature results; date convention needs review")
    return rows, excluded




def _fetch_schedule(key, now):
    next_year = key == "bea_next"
    if next_year:
        key = "bea"
    url = fed_release_url(fed_release_month(now)) if key == "fed_releases" else CALENDARS[key]
    if next_year:
        url += "/next-year"
    response = requests.get(url, timeout=(3, 8))
    response.raise_for_status()
    rows = PARSERS[key](response.text, now)
    if next_year:
        for row in rows:
            row["url"] = url
    return rows


def _fetch_series(symbol, record, now):
    old = record["series"].get(symbol, {})
    today = datetime.fromtimestamp(now, timezone.utc).date()
    # One CSV request, including reporting lag (120 days monthly, 200 days
    # quarterly). Moving January must not remove an entire year of history.
    start = shifted_month(today.isoformat(), -54) if symbol in DETAIL_SERIES else f"{today.year - 2}-01-01"
    response = requests.get(
        "https://fred.stlouisfed.org/graph/fredgraph.csv",
        params={"id": symbol, "cosd": start},
        timeout=(3, 12),
    )
    response.raise_for_status()
    value = parse_fred_csv(symbol, response.text, now, old)
    if old.get("observations") and value["observations"][-1][0] < old["observations"][-1][0]:
        raise ValueError("Regressed reference period")
    if symbol in DETAIL_SERIES:
        rows = value["observations"]
        stride = 3 if SERIES[symbol][0] == "Quarterly" else 1
        if rows[0][0] > shifted_month(rows[-1][0], -(detail_raw_limit(symbol) - 1) * stride):
            raise ValueError("Truncated FRED history")
    return value


def _attempt(function, *args):
    try:
        return function(*args), None
    except (requests.RequestException, ValueError, TypeError, KeyError) as error:
        if isinstance(error, requests.HTTPError) and error.response is not None:
            return None, f"HTTP {error.response.status_code}"
        return None, type(error).__name__


def _ready(failure, now):
    return failure.get("retry_at", 0) <= now and failure.get("attempts", 0) < 3


def _fail(failures, key, error, now, delay):
    failures[key] = {"error": error, "retry_at": now + delay,
                     "attempts": failures.get(key, {}).get("attempts", 0) + 1}


def _add_reference(row, calendars):
    for source in calendars.values():
        for event in source.get("events", []):
            if event["metric"] == row["metric"] and event["date"] == row["date"] and event.get("referencePeriod"):
                row["referencePeriod"] = event["referencePeriod"]
                row["reference_source_url"] = event["url"]
                return


def collect_snapshot(record, state, now, *, bootstrap=None, cloud=False):
    """Update caller-owned data and scheduler state. Idle ticks make no provider calls."""
    stamp = datetime.fromtimestamp(now, timezone.utc).isoformat()
    today = datetime.fromtimestamp(now, timezone.utc).astimezone(NY).date().isoformat()
    daily = state.get("calendar_day") != today
    if daily:
        for name in ("failures", "series_failures", "schedule_retries"):
            for failure in state.get(name, {}).values():
                failure.update(attempts=0, retry_at=0)
        state["calendar_pending"] = due_days(record, state, now)
        state["calendar_day"] = today

    checked_days = state.setdefault("checked_days", {})
    failures = state.setdefault("failures", {})
    series_failures = state.setdefault("series_failures", {})
    schedule_retries = state.setdefault("schedule_retries", {})
    schedule_failures = state.setdefault("schedule_failures", {})
    pending = state.setdefault("calendar_pending", [])
    pending_series = set(state.get("series_pending", []))
    release_days = due_days(record, state, now)
    retry_days = sorted(day for day, failure in failures.items() if _ready(failure, now))
    if bootstrap:
        start, end = map(date.fromisoformat, bootstrap)
        if not 0 <= (end - start).days <= 62:
            raise ValueError("Bootstrap window must be at most 63 days")
        days = [(start + timedelta(days=i)).isoformat() for i in range((end - start).days + 1)]
    else:
        # Releases and catch-up checks take priority over the rolling calendar.
        candidates = dict.fromkeys([*release_days, *retry_days, *pending])
        days = [day for day in candidates if _ready(failures.get(day, {}), now)]
        if cloud:
            days = days[:4]

    schedule_keys = set(CALENDARS) if daily or bootstrap else {
        key for key, failure in schedule_retries.items() if _ready(failure, now)
    }
    fed_due = any(
        item["metric"] == "fomc" and item["date"] in release_days and item["date"] in days
        for item in releases_with_fed_schedule(record.get("releases", []), fed_releases(record))
    )
    if fed_due and _ready(schedule_retries.get("fed_policy", {}), now):
        schedule_keys.add("fed_policy")

    series = set(SERIES) if bootstrap else pending_series | {
        key for key, failure in series_failures.items() if _ready(failure, now)
    }
    if not days and not schedule_keys and not series:
        return {"status": "idle", "provider_requests": 0}

    before = content_hash(record)
    dates = record.setdefault("calendar_days", {})
    calendars = record.setdefault("calendars", {})
    readings = record.setdefault("series", {})
    with ThreadPoolExecutor(max_workers=6 if cloud else 4) as pool:
        # Follow the official rollover link only on an already budgeted retry.
        # No extra network call, new calendar provider or scheduler change.
        schedule_jobs = {}
        for key in sorted(schedule_keys):
            rollover = key == "bea" and schedule_retries.get(key, {}).get("error") == "BeaNextYear"
            schedule_jobs[key] = pool.submit(_attempt, _fetch_schedule, "bea_next" if rollover else key, now)
        date_jobs = {day: pool.submit(_attempt, collect_day, day, now) for day in days}

        # New official dates participate in validation before incoming vendor rows are merged.
        for key, job in schedule_jobs.items():
            events, error = job.result()
            if error:
                schedule_failures[key] = error
                _fail(schedule_retries, key, error, now, 1800)
                continue
            old_events = calendars.get(key, {}).get("events", [])
            if key == "fed_releases":
                month = fed_release_month(now).isoformat()[:7]
                old_month = [event for event in old_events if event["date"].startswith(month)]
                if old_month and not events:
                    schedule_failures[key] = "Official schedule no longer lists previously confirmed events"
                    _fail(schedule_retries, key, "Calendar changed", now, 1800)
                    continue
                old_events = [event for event in old_events if event not in old_month]
            merged = {event["id"]: event for event in old_events}
            merged.update({event["id"]: event for event in events})
            calendars[key] = {"events": sorted(merged.values(), key=lambda event: event["date"]), "checked_at": stamp}
            schedule_failures.pop(key, None)
            schedule_retries.pop(key, None)

        incoming, failed_days, checked = [], [], False
        for day, job in date_jobs.items():
            result, error = job.result()
            if not error:
                rows, excluded = result
                _, error = _attempt(validate_release_day, rows, day, record)
            if error:
                failed_days.append(day)
                _fail(failures, day, error, now, 300)
                continue
            for row in rows:
                _add_reference(row, calendars)
            incoming.extend(rows)
            dates[day] = {"checked_at": stamp, "events": len(rows)}
            checked_days[day] = now
            failures.pop(day, None)
            state.setdefault("excluded_names", {}).update(excluded)
            checked = True

        # Check official series around known disclosures even when the vendor result
        # is delayed, ambiguous or temporarily unavailable.
        affected = {
            item["metric"] for item in releases_with_fed_schedule([*record.get("releases", []), *incoming], fed_releases(record))
            if item["date"] in days and item.get("at") and item["at"] <= stamp and not item.get("text_event")
        }
        # A failed Nasdaq day can still have an official BEA/BLS release. Only
        # use days already selected above and the existing per-tick series cap.
        affected.update(
            event["metric"] for agency in ("bea", "bls") for event in calendars.get(agency, {}).get("events", [])
            if event["date"] in days and event.get("at") and event["at"] <= stamp
        )
        series.update(symbol for key in affected for symbol in METRIC_SERIES.get(key, []))
        series = sorted(symbol for symbol in series if _ready(series_failures.get(symbol, {}), now))
        if cloud:
            pending_series = set(series[6:])
            series = series[:6]
        else:
            pending_series.clear()
        series_jobs = {symbol: pool.submit(_attempt, _fetch_series, symbol, record, now) for symbol in series}
        for symbol, job in series_jobs.items():
            value, error = job.result()
            if error:
                _fail(series_failures, symbol, error, now, 1800)
                continue
            if readings.get(symbol, {}).get("observations") != value["observations"]:
                readings[symbol] = value
            series_failures.pop(symbol, None)

    record["releases"] = merge_records(record.get("releases", []), incoming, stamp)
    state["calendar_pending"] = [day for day in pending if day not in date_jobs]
    state["series_pending"] = sorted(pending_series)
    # Retries beyond catch-up and the front-end's calendar horizon are no longer useful.
    cutoff = (date.fromisoformat(today) - timedelta(days=7)).isoformat()
    state["failures"] = {day: failure for day, failure in failures.items() if day >= cutoff}
    state["checked_days"] = {day: checked_at for day, checked_at in checked_days.items() if day >= cutoff}
    record["last_attempt_at"] = stamp
    if checked:
        record["last_checked_at"] = stamp
    record["collection_issues"] = {
        "failed_days": sorted(state["failures"]),
        "failed_series": sorted(series_failures),
        "schedule_sources": sorted(schedule_failures),
    }
    changed = before != content_hash(record)
    if changed:
        record["updated_at"] = stamp
    return {
        "status": "changed" if changed else "unchanged",
        "releases": len(record["releases"]),
        "provider_requests": len(days) + len(series) + len(schedule_keys),
        "failed_days": failed_days,
        "series_failures": sorted(series_failures),
        "schedule_failures": sorted(schedule_failures),
        # Private tick result only. Never log provider bodies, URLs or exception messages.
        "attempt_issues": {
            "days": {day: failures[day]["error"] for day in failed_days},
            "schedules": {key: schedule_failures[key] for key in schedule_keys if key in schedule_failures},
            "series": {key: series_failures[key]["error"] for key in series if key in series_failures},
        },
    }


def run_cloud_tick(redis, seed, now=None):
    """Run one bounded tick and persist the last known data and scheduler together."""
    token = secrets.token_urlsafe(18)
    if not redis.set(LOCK_KEY, token, nx=True, ex=70):
        return {"status": "busy", "provider_requests": 0}
    try:
        raw = redis.get(KEY)
        stored = json.loads(raw) if isinstance(raw, str) else raw
        if stored is None:
            record = deepcopy(seed)
        elif isinstance(stored, dict) and stored.get("schema_version") == 2 and isinstance(stored.get("releases"), list):
            record = with_fed_release_seed(stored, seed)
        else:
            raise ValueError("Invalid persisted macro snapshot")
        state = record.pop("_scheduler", {})
        result = collect_snapshot(record, state, time.time() if now is None else now, cloud=True)
        if result["status"] == "idle":
            return result
        record["_scheduler"] = state
        payload = json.dumps(record, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        if not redis.eval(COMMIT, keys=[LOCK_KEY, KEY], args=[token, payload]):
            raise RuntimeError("Macro refresh lease expired before publish")
        return result
    finally:
        try:
            redis.eval(UNLOCK, keys=[LOCK_KEY], args=[token])
        except Exception:
            # A dropped unlock cannot clear another worker's token; the lease expires.
            pass
