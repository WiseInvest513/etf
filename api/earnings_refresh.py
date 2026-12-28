"""Bounded earnings collection and atomic publication to the existing Redis store."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import partial
from http.client import HTTPException
import json
import logging
from pathlib import Path
import secrets
import time
import urllib.error
import urllib.request
from urllib.parse import quote
from zoneinfo import ZoneInfo

from api import earnings_calendar, earnings_results

NY = ZoneInfo("America/New_York")
CATALOG_PATH = Path(__file__).resolve().parents[1] / "stocks-preview" / "taxonomy.json"
SNAPSHOT_KEY = "wise:earnings:snapshot:v1"
LOCK_KEY = "wise:job-lock:earnings"
MAX_CALENDAR_DAYS = 6
MAX_RESULT_COMPANIES = 10
WORKERS = 4
TIMEOUT = 6
# Three calendar checks leave one result check within the old outage batch
# of four. Under sustained failure spend the same 24 socket-seconds on 2+1.
CALENDAR_WORKERS = 3
RECOVERY_TIMEOUT = 9
PROVIDER_BUDGET = 30
LARGE_CAP = 10_000_000_000
COMMIT = """
if redis.call('get', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('set', KEYS[2], ARGV[2])
return 1
"""
UNLOCK = """
if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end
return 0
"""


def _fetch(path, limit, timeout=TIMEOUT):
    request = urllib.request.Request(f"https://api.nasdaq.com/{path}", headers={
        "User-Agent": "Mozilla/5.0", "Accept": "application/json", "Referer": "https://www.nasdaq.com/",
    })
    stage = "open"
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            stage = "read"
            raw = response.read(limit + 1)
    except (OSError, HTTPException) as error:
        logging.getLogger(__name__).warning("[earnings] endpoint=%s phase=%s error=%s",
            "calendar" if path.startswith("api/calendar/") else "results", stage, failure_code(error))
        raise
    if len(raw) > limit:
        raise ValueError("response_too_large")
    return json.loads(raw)


def fetch_day(day, *, timeout=TIMEOUT):
    return _fetch(f"api/calendar/earnings?date={quote(day, safe='')}", earnings_calendar.MAX_BYTES, timeout)


def fetch_company(symbol):
    path = f"api/company/{quote(symbol, safe='')}/earnings-surprise"
    return _fetch(path, earnings_results.MAX_BYTES)


def research_universe(calendar):
    catalog = json.loads(CATALOG_PATH.read_text())
    directory = {company["symbol"] for company in catalog["companies"]}
    large_caps = {event["symbol"] for day in calendar.get("coverage", []) for event in day["events"]
                  if (event.get("marketCap") or 0) >= LARGE_CAP}
    return sorted(directory) + sorted(large_caps - directory)


def _age_hours(value, now):
    try:
        checked = datetime.fromisoformat(value["checkedAt"].replace("Z", "+00:00"))
        return (now - checked).total_seconds() / 3600
    except (AttributeError, KeyError, TypeError, ValueError):
        return float("inf")


def calendar_due(day, previous, now):
    normal = 6 if abs((day - now.astimezone(NY).date()).days) <= 7 else 24
    if previous.get("status") != "available":
        failures = max(1, min(previous.get("failureCount", 1), 6))
        hours = min(normal, 2 ** (failures - 1))
    else:
        hours = normal
    return _age_hours(previous, now) >= hours


def result_due(company, now, expected=None):
    if company.get("status") != "available":
        hours = 6
    elif expected and not any(row["released"] >= expected for row in company["reports"]):
        hours = 1
    else:
        hours = 24
    return _age_hours(company, now) >= hours


def _recovering(calendar, now):
    # Existing snapshots already carry failures, so this also works immediately
    # after a release, without a new Redis key or a separate retry job.
    attempts = sorted((row for row in calendar.get("coverage", []) if row.get("checkedAt")),
                      key=lambda row: _age_hours(row, now))
    return len(attempts) >= 3 and all(
        row.get("status") != "available" and row.get("errorCode") not in (None, "MissingCalendarRows")
        for row in attempts[:3]
    )


def _calendar_targets(calendar, now):
    today = now.astimezone(NY).date()
    # The calendar opens on the next Monday during the weekend. Complete that
    # whole displayed week before spending requests on older or distant dates.
    week_start = today - timedelta(days=today.weekday())
    if today.weekday() >= 5:
        week_start += timedelta(days=7)
    week_end = week_start + timedelta(days=4)
    previous = {row["date"]: row for row in calendar.get("coverage", [])}
    candidates = []
    for offset in range(-7, 35):
        day = today + timedelta(days=offset)
        key = day.isoformat()
        old = previous.get(key, {})
        if day.weekday() < 5 and calendar_due(day, old, now):
            urgent = -1 <= offset <= 3
            missing_week = week_start <= day <= week_end and not old.get("lastSuccessAt")
            if offset == 0:
                priority = 0
            elif missing_week or (urgent and not old.get("lastSuccessAt")):
                priority = 1
            elif urgent:
                priority = 2
            else:
                priority = 3
            candidates.append((priority, -_age_hours(old, now), abs(offset), key))
    candidates.sort()
    if len(candidates) > 1 and _recovering(calendar, now):
        # Do not let the same incomplete week starve every following week.
        oldest = min(candidates[1:], key=lambda entry: entry[1:])
        return [candidates[0][-1], oldest[-1]]
    return [key for _, _, _, key in candidates[:MAX_CALENDAR_DAYS]]


def _expected_releases(calendar, now, symbols):
    local = now.astimezone(NY)
    today = local.date().isoformat()
    earliest = (local.date() - timedelta(days=2)).isoformat()
    expected = {}
    for day in calendar.get("coverage", []):
        if not earliest <= day["date"] <= today or not day.get("lastSuccessAt"):
            continue
        for event in day["events"]:
            symbol = event["symbol"]
            if symbol not in symbols:
                continue
            # The scheduled session only prioritizes checks. The results source confirms the actual release.
            start_hour = 16 if event.get("session") == "after" else 8
            if day["date"] == today and local.hour < start_hour:
                continue
            expected[symbol] = max(expected.get(symbol, ""), day["date"])
    return expected


def _result_targets(calendar, results, now):
    symbols = research_universe(calendar)[:earnings_results.MAX_COMPANIES]
    expected = _expected_releases(calendar, now, set(symbols))
    previous = {row["symbol"]: row for row in results.get("companies", [])}
    upcoming, regular = [], []
    for symbol in symbols:
        old = previous.get(symbol, {})
        release = expected.get(symbol)
        if result_due(old, now, release):
            urgent = release and not any(row["released"] >= release for row in old.get("reports", []))
            (upcoming if urgent else regular).append((old.get("checkedAt") or "", symbol))
    # Leave room for background coverage even on a busy earnings day.
    upcoming.sort()
    priority = upcoming[:6]
    remainder = sorted(regular)[:MAX_RESULT_COMPANIES - len(priority)]
    remaining = MAX_RESULT_COMPANIES - len(priority) - len(remainder)
    return [symbol for _, symbol in [*priority, *remainder, *upcoming[6:6 + remaining]]]


def failure_code(error):
    if isinstance(error, urllib.error.HTTPError):
        return f"HTTP_{error.code}"
    if isinstance(getattr(error, "reason", None), TimeoutError):
        return "TimeoutError"
    return type(error).__name__


def _collect(targets, key, fetch, parse, checked_at, *, deadline, workers=WORKERS, timeout=TIMEOUT):
    def collect(identifier):
        try:
            return parse(identifier, fetch(identifier), checked_at)
        except (OSError, HTTPException, ValueError, TypeError, KeyError, AttributeError, OverflowError) as error:
            return {key: identifier, "status": "unavailable", "checkedAt": checked_at,
                    "errorCode": failure_code(error)}

    updates = []
    failures = 0
    with ThreadPoolExecutor(max_workers=workers) as worker:
        for offset in range(0, len(targets), workers):
            if time.monotonic() + timeout > deadline:
                break
            batch = list(worker.map(collect, targets[offset:offset + workers]))
            for entry in batch:
                failures = failures + 1 if entry["status"] != "available" else 0
            updates.extend(batch)
            if failures >= 3 or any(row.get("errorCode") in DENIED for row in batch):
                break
    return updates


DENIED = {"HTTP_401", "HTTP_403", "HTTP_429"}


def read_cloud_snapshot(read, section):
    value = read(SNAPSHOT_KEY)
    if isinstance(value, dict) and value.get("schemaVersion") == 1:
        return value.get(section)
    return None


def _encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _publish(redis, token, calendar, results):
    if len(_encode(calendar).encode()) > earnings_calendar.MAX_BYTES or len(_encode(results).encode()) > earnings_results.MAX_BYTES:
        raise ValueError("Earnings snapshot exceeds storage limit")
    output = _encode({"schemaVersion": 1, "calendar": calendar, "results": results})
    if not redis.eval(COMMIT, keys=[LOCK_KEY, SNAPSHOT_KEY], args=[token, output]):
        raise RuntimeError("Earnings refresh lease expired before publish")


def run_cloud_tick(redis, now=None):
    """Refresh due records within the function budget, keeping last-good rows on failure."""
    now = now or datetime.now(timezone.utc)
    checked_at = now.isoformat(timespec="seconds")
    local_date = now.astimezone(NY).date()
    token = secrets.token_urlsafe(18)
    if not redis.set(LOCK_KEY, token, nx=True, ex=75):
        return {"status": "busy", "provider_requests": 0}
    try:
        raw = redis.get(SNAPSHOT_KEY)
        stored = json.loads(raw) if isinstance(raw, str) else raw
        if stored is None:
            calendar = earnings_calendar.read_snapshot()
            results = earnings_results.read_snapshot()
        elif (isinstance(stored, dict) and stored.get("schemaVersion") == 1
              and earnings_calendar.valid_snapshot(stored.get("calendar"))
              and earnings_results.valid_snapshot(stored.get("results"))):
            calendar, results = stored["calendar"], stored["results"]
        else:
            raise ValueError("Invalid persisted earnings snapshot")

        deadline = time.monotonic() + PROVIDER_BUDGET
        recovering = _recovering(calendar, now)
        days = _collect(_calendar_targets(calendar, now), "date",
                        partial(fetch_day, timeout=RECOVERY_TIMEOUT) if recovering else fetch_day,
                        earnings_calendar.parse_day, checked_at, deadline=deadline,
                        workers=1 if recovering else CALENDAR_WORKERS,
                        timeout=RECOVERY_TIMEOUT if recovering else TIMEOUT)
        calendar = earnings_calendar.merge_days(calendar, days, local_date)
        previous = {row["symbol"]: row for row in results.get("companies", [])}

        def verified_company(symbol, payload, stamp):
            parsed = earnings_results.parse_company(symbol, payload, stamp)
            if not parsed["reports"] and previous.get(symbol, {}).get("reports"):
                raise ValueError("Previously reported earnings temporarily empty")
            return parsed

        # Calendar timeouts do not establish that the earnings-surprise endpoint
        # is down too. Reserve one due company, but respect provider denials.
        denied = any(row.get("errorCode") in DENIED for row in days)
        symbols = [] if denied else _result_targets(calendar, results, now)
        if recovering or (days and all(row["status"] != "available" for row in days)):
            symbols = symbols[:1]
        companies = _collect(symbols, "symbol", fetch_company, verified_company, checked_at, deadline=deadline)
        attempted = days + companies
        if not attempted:
            return {"status": "idle", "provider_requests": 0}
        results = earnings_results.merge_companies(results, companies)
        _publish(redis, token, calendar, results)
        failures = sum(row["status"] != "available" for row in attempted)
        return {"status": "degraded" if failures == len(attempted) else "partial" if failures else "updated",
                "calendar_attempts": len(days), "results_attempts": len(companies),
                "calendar_errors": dict(Counter(entry["errorCode"] for entry in days if "errorCode" in entry)),
                "results_errors": dict(Counter(entry["errorCode"] for entry in companies if "errorCode" in entry)),
                "recovery": recovering,
                "failed": failures, "provider_requests": len(attempted)}
    finally:
        try:
            redis.eval(UNLOCK, keys=[LOCK_KEY], args=[token])
        except Exception:
            # Ownership-aware unlock may expire if storage is down.
            pass
