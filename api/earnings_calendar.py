"""Bounded earnings schedule snapshots. Public reads never contact the provider."""
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
import hashlib
import json
import math
import os
from pathlib import Path
import re
import tempfile
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request, Response
from api.earnings_results import create_results_router
from api.us_market_session import day_note

DEFAULT_PATH = Path(__file__).parent / "data" / "earnings-calendar.json"
BACKUP_PATH = Path(__file__).parent / "data" / "earnings-calendar-backup.json"
MAX_BYTES = 2_000_000
MAX_DAYS = 70
STALE_HOURS = 36


class MissingCalendarRows(ValueError):
    """The requested date was echoed, but no list was supplied (not rows=[])."""


def snapshot_path():
    return Path(os.environ.get("EARNINGS_CALENDAR_FILE", DEFAULT_PATH))


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def parse_day(day, payload, checked_at):
    """Reject ambiguous/malformed responses rather than erasing a good day."""
    date.fromisoformat(day)
    data = payload.get("data") if isinstance(payload, dict) else None
    status = payload.get("status") if isinstance(payload, dict) else None
    if (not isinstance(status, dict) or status.get("rCode") != 200 or not isinstance(data, dict)
            or payload.get("message") or status.get("bCodeMessage") or status.get("developerMessage")):
        raise ValueError("provider_unavailable")
    try:
        provider_day = datetime.strptime(data["asOf"], "%a, %b %d, %Y").date().isoformat()
    except (KeyError, ValueError, TypeError) as exc:
        raise ValueError("invalid_provider_date") from exc
    if provider_day != day:
        raise ValueError("invalid_provider_scope")
    if "rows" in data and data["rows"] is None:
        raise MissingCalendarRows("missing_calendar_rows")
    if not isinstance(data.get("rows"), list) or len(data["rows"]) > 1500:
        raise ValueError("invalid_provider_scope")
    events = {}
    for row in data["rows"]:
        if not isinstance(row, dict):
            raise ValueError("invalid_company_row")
        if not isinstance(row.get("symbol"), str) or not isinstance(row.get("name"), str):
            raise ValueError("invalid_company_row")
        symbol = row["symbol"].strip().upper()
        name = row["name"].strip()
        if not re.fullmatch(r"[A-Z0-9][A-Z0-9.^/-]{0,14}", symbol) or not name or symbol in events:
            raise ValueError("invalid_company_row")
        cap = re.sub(r"[$,]", "", str(row.get("marketCap") or ""))
        amount = float(cap) if re.fullmatch(r"\d+(\.\d+)?", cap) else None
        events[symbol] = {
            "symbol": symbol, "name": name[:200], "date": day,
            "session": {"time-pre-market": "before", "time-after-hours": "after"}.get(row.get("time"), "unknown"),
            "confirmation": "estimated", "eventType": "release",
            "fiscalPeriod": str(row.get("fiscalQuarterEnding") or "")[:40],
            "marketCap": amount if amount is not None and math.isfinite(amount) else None,
            "source": "Nasdaq 财报日历",
            "url": f"https://www.nasdaq.com/market-activity/earnings?date={day}",
        }
    return {"date": day, "status": "available", "checkedAt": checked_at,
            "lastSuccessAt": checked_at, "events": list(events.values())}


def _calendar_content(events):
    # Market-cap changes only affect which companies rank first. Keep the
    # relative order, not every new market-cap quote or provider row ordering.
    if not all(isinstance(event, dict) for event in events):
        return events

    def order(event):
        cap = event.get("marketCap")
        return (-(cap if isinstance(cap, (int, float)) else 0), str(event.get("symbol", "")))

    return [{key: value for key, value in event.items() if key != "marketCap"}
            for event in sorted(events, key=order)]


def merge_days(previous, updates, today):
    """Replace a successful date, keep failed dates' last good rows, prune history."""
    first, last = today - timedelta(days=14), today + timedelta(days=55)
    days = {d["date"]: deepcopy(d) for d in previous.get("coverage", [])
            if first.isoformat() <= d["date"] <= last.isoformat()}
    for update in updates:
        key = update["date"]
        if not first.isoformat() <= key <= last.isoformat():
            continue
        old = days.get(key, {})
        old_check = _observed_time(old.get("checkedAt")) or _observed_time(old.get("lastSuccessAt"))
        check = _observed_time(update.get("checkedAt"))
        if not check or (old_check and old_check > check):
            continue
        material_at = old.get("materialUpdatedAt")
        if update["status"] == "available":
            days[key] = deepcopy(update)
            if not old.get("lastSuccessAt") or _calendar_content(old.get("events", [])) != _calendar_content(update["events"]):
                material_at = update.get("lastSuccessAt")
        else:
            days[key] = {**old, **update, "events": old.get("events", []),
                         "failureCount": min(6, old.get("failureCount", 0) + 1),
                         "lastSuccessAt": old.get("lastSuccessAt"),
                         "status": "stale" if old.get("lastSuccessAt") else "unavailable"}
        if material_at:
            days[key]["materialUpdatedAt"] = material_at
        else:
            # Historical snapshots may predate material-version tracking.
            days[key].pop("materialUpdatedAt", None)
    return {"schemaVersion": 1, "timezone": "America/New_York", "provider": "Nasdaq",
            "coverage": sorted(days.values(), key=lambda d: d["date"])[:MAX_DAYS]}


def valid_snapshot(value):
    try:
        if value.get("schemaVersion") != 1 or not isinstance(value.get("coverage"), list):
            return False
        if len(value["coverage"]) > MAX_DAYS:
            return False
        seen = set()
        for day in value["coverage"]:
            date.fromisoformat(day["date"])
            if (day["date"] in seen or not isinstance(day.get("events"), list) or len(day["events"]) > 1500
                    or not isinstance(day.get("failureCount", 0), int)):
                return False
            seen.add(day["date"])
            for event in day["events"]:
                if (not isinstance(event, dict) or event.get("date") != day["date"]
                        or not isinstance(event.get("symbol"), str) or not event["symbol"]):
                    return False
                cap = event.get("marketCap")
                if cap is not None and (not isinstance(cap, (float, int)) or not math.isfinite(cap)):
                    return False
        return True
    except (ValueError, AttributeError, KeyError, TypeError, OverflowError):
        return False


def read_snapshot(path=None):
    path = Path(path or snapshot_path())
    try:
        if path.stat().st_size <= MAX_BYTES:
            value = json.loads(path.read_text())
            if valid_snapshot(value):
                return value
    except (OSError, ValueError, AttributeError, KeyError, TypeError):
        pass
    return {"coverage": []}


def write_snapshot(path, value):
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    if len(payload) > MAX_BYTES or len(value.get("coverage", [])) > MAX_DAYS:
        raise ValueError("snapshot_limit_exceeded")
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as handle:
            temp_path = handle.name
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, path)
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


def _observed_time(value):
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo is not None else None
    except (AttributeError, TypeError, ValueError):
        return None


def with_bundled_days(cloud, bundled, now):
    """Read-only reconciliation of direct Nasdaq observations. Never seed a job
    with a public fallback or let a more recent failure replace a successful date.
    """
    days = {row["date"]: row for row in cloud.get("coverage", [])}
    today = now.astimezone(ZoneInfo("America/New_York")).date()
    first = (today - timedelta(days=14)).isoformat()
    last = (today + timedelta(days=55)).isoformat()
    for row in bundled.get("coverage", []):
        key = row["date"]
        if not first <= key <= last or row.get("isFallback"):
            continue
        current = days.get(key, {})
        observed = _observed_time(row.get("lastSuccessAt"))
        prior = _observed_time(current.get("lastSuccessAt"))
        checked = _observed_time(current.get("checkedAt"))
        if not observed:
            # An observation without a list can only explain a previously unknown date.
            attempt = _observed_time(row.get("checkedAt"))
            if not prior and not row["events"] and attempt and attempt <= now and (not checked or attempt > checked):
                days[key] = row
            continue
        if (row.get("status") not in ("available", "stale") or observed > now + timedelta(minutes=5)
                or (prior and observed <= prior <= now + timedelta(minutes=5))):
            continue
        selected = {**row, "isBundled": True}
        if checked and (_observed_time(row.get("checkedAt")) or observed) < checked <= now + timedelta(minutes=5):
            selected.update(status="stale", checkedAt=current["checkedAt"], errorCode=current.get("errorCode"))
        days[key] = selected
    return {"coverage": [days[key] for key in sorted(days) if first <= key <= last]}


def _backup_coverage(coverage, backup, now):
    """Use a dated, estimated secondary snapshot only in the public view.

    The original success and attempt timestamps belong to Nasdaq. The backup
    never changes Redis or takes precedence over fresh/younger original data.
    """
    by_date = {day["date"]: day for day in coverage}
    today = now.astimezone(ZoneInfo("America/New_York")).date()
    first = (today - timedelta(days=14)).isoformat()
    last = (today + timedelta(days=55)).isoformat()
    for row in (backup or {}).get("coverage", []):
        day = row["date"]
        observed = _observed_time(row.get("lastSuccessAt"))
        if (row.get("isFallback") is not True or row.get("status") != "available"
                or not observed or observed > now + timedelta(minutes=5)
                or not first <= day <= last or not row.get("provider") or not row.get("sourceUrl")):
            continue
        if not all(isinstance(event, dict) and event.get("date") == day
                   and event.get("confirmation") == "estimated" and event.get("symbol")
                   and event.get("source") and event.get("url") for event in row["events"]):
            continue
        primary = by_date.get(day, {"date": day, "status": "unavailable", "checkedAt": None,
                                    "lastSuccessAt": None, "events": []})
        primary_observed = _observed_time(primary.get("lastSuccessAt"))
        if primary_observed and (primary.get("status") == "available" or primary_observed >= observed
                                 or (primary["events"] and not row["events"])):
            continue
        by_date[day] = {**primary, "events": deepcopy(row["events"]), "isFallback": True,
                        "fallbackAsOf": row["lastSuccessAt"], "provider": row["provider"],
                        "sourceUrl": row["sourceUrl"]}
        by_date[day].pop("isBundled", None)
        if row.get("note"):
            by_date[day]["fallbackNote"] = row["note"]
        if row.get("evidenceUrl"):
            by_date[day]["fallbackEvidenceUrl"] = row["evidenceUrl"]
    return sorted(by_date.values(), key=lambda day: day["date"])[:MAX_DAYS]


def public_snapshot(snapshot, now=None, backup=None):
    now = now or datetime.now(timezone.utc)
    coverage = deepcopy(snapshot.get("coverage", []))
    for day in coverage:
        day.pop("failureCount", None)
        note = day_note(date.fromisoformat(day["date"]))
        if note.endswith("休市"):
            day["marketHoliday"] = note
        observed = _observed_time(day.get("lastSuccessAt"))
        if not observed or observed > now + timedelta(minutes=5):
            day.update(status="unavailable", lastSuccessAt=None, events=[])
        elif now - observed > timedelta(hours=STALE_HOURS):
            day["status"] = "stale"
    successful = [d for d in coverage if d.get("lastSuccessAt")]
    status = "available" if any(day["status"] == "available" for day in successful) else "stale" if successful else "unavailable"
    if backup:
        coverage = _backup_coverage(coverage, backup, now)
    fallback_days = [day for day in coverage if day.get("isFallback")]
    data = {"timezone": "America/New_York", "provider": "Nasdaq", "coverage": coverage,
            "sourceUrl": "https://www.nasdaq.com/market-activity/earnings",
            "updatedAt": max((d["lastSuccessAt"] for d in successful), key=_observed_time, default=None)}
    if fallback_days:
        data["fallbackUpdatedAt"] = max(day["fallbackAsOf"] for day in fallback_days)
        data["fallbackDates"] = [day["date"] for day in fallback_days]
    bundled_dates = [day["date"] for day in coverage if day.get("isBundled") and day.get("lastSuccessAt")]
    if bundled_dates:
        data["bundledDates"] = bundled_dates
    return {"status": status, "data": data}


@lru_cache(maxsize=2)
def _cached_file(path, modified_ns):
    return read_snapshot(path)


def _local_file(path):
    try:
        return _cached_file(str(path), path.stat().st_mtime_ns)
    except OSError:
        return {"coverage": []}


def create_earnings_router(read_cloud=None, read_standby=None):
    from api import earnings_standby
    router = APIRouter()
    router.include_router(create_results_router(read_cloud, read_standby))

    @router.get("/api/market/earnings-calendar")
    def earnings_calendar(request: Request):
        now = datetime.now(timezone.utc)
        cloud = read_cloud("calendar") if read_cloud else None
        local = _local_file(snapshot_path())
        valid_cloud = valid_snapshot(cloud)
        snapshot = with_bundled_days(cloud, local, now) if valid_cloud else local
        output = public_snapshot(snapshot, now, _local_file(BACKUP_PATH))
        if valid_cloud:
            observations = [day["lastSuccessAt"] for day in cloud["coverage"]
                            if not day.get("isBundled") and not day.get("isFallback")
                            and _observed_time(day.get("lastSuccessAt"))
                            and _observed_time(day["lastSuccessAt"]) <= now + timedelta(minutes=5)]
            output["data"]["cloudUpdatedAt"] = max(observations, key=_observed_time, default=None)
        standby = earnings_standby.read("calendar", now, read_standby)
        earnings_standby.overlay(output, "calendar", standby, now)
        body = json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        etag = '"' + hashlib.sha256(body.encode()).hexdigest()[:24] + '"'
        headers = {"Cache-Control": "public, max-age=300", "ETag": etag}
        if request.headers.get("if-none-match") == etag:
            return Response(status_code=304, headers=headers)
        return Response(content=body, media_type="application/json", headers=headers)

    return router
