"""Opt-in, read-only Nasdaq standby. Never used by the scheduled worker."""
from datetime import date, timedelta
import json
import os
import re
from pathlib import Path

KEY = "wise:earnings:mac:v1"
LIMIT = 900_000
TTL = timedelta(hours=48)
DEFAULT_DIR = Path.home() / "Library/Application Support/WiseTicks/earnings-standby"
FILE = "nasdaq-v1.json"


def encode(value):
    blob = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    if len(blob.encode()) > LIMIT:
        raise ValueError("standby_size_limit")
    return blob


def load_file(directory):
    with (Path(directory) / FILE).open("rb") as stream:
        blob = stream.read(LIMIT + 1)
    if len(blob) > LIMIT:
        raise ValueError("standby_size_limit")
    return json.loads(blob)


def check(value):
    if (not isinstance(value, dict) or value.get("schemaVersion") != 1
            or value.get("provider") != "Nasdaq"
            or not isinstance(value.get("calendar"), dict) or len(value["calendar"]) > 70
            or not isinstance(value.get("results"), dict) or len(value["results"]) > 200):
        raise ValueError("invalid_standby")
    encode(value)


def parse(section, key, sample):
    # Reparse provider payloads on both ends. Links and release flags are built
    # by the same parsers as the main source, never supplied by the relay.
    from api import earnings_calendar, earnings_results
    payload, stamp = sample["payload"], sample["at"]
    if (not isinstance(payload, dict) or payload.get("message")
            or (payload.get("status") or {}).get("bCodeMessage")
            or (payload.get("status") or {}).get("developerMessage")):
        raise ValueError("invalid_provider")
    if section == "calendar":
        day = date.fromisoformat(key)
        if day.isoformat() != key or day.weekday() >= 5:
            raise ValueError("invalid_date")
        row = earnings_calendar.parse_day(key, payload, stamp)
        if not row["events"]:
            raise ValueError("empty_calendar")
    else:
        if not re.fullmatch(r"[A-Z0-9][A-Z0-9.-]{0,14}", key):
            raise ValueError("invalid_symbol")
        row = earnings_results.parse_company(key, payload, stamp)
        if not row["reports"] or any(r["eps"] is None for r in row["reports"]):
            raise ValueError("no_actual_eps")
    return row


def read(section, now, redis_read=None):
    from api.earnings_calendar import _observed_time
    from api.earnings_refresh import NY
    from api.earnings_results import valid_snapshot

    try:
        if redis_read:
            value = redis_read(KEY)
        else:
            directory = os.environ.get("WISE_EARNINGS_STANDBY_DIR")
            if not directory or os.environ.get("VERCEL"):
                return {}
            value = load_file(directory)
        check(value)
        issued = _observed_time(value["generatedAt"])
        if not issued or not now - TTL <= issued <= now:
            return {}
        today = now.astimezone(NY).date()
        rows = {}
        for key, sample in value[section].items():
            stamp = _observed_time(sample["at"])
            age_limit = timedelta(hours=36) if section == "calendar" else TTL
            if not stamp or not now - age_limit <= stamp <= issued:
                continue
            if section == "calendar":
                day = date.fromisoformat(key)
                if not today - timedelta(days=14) <= day <= today + timedelta(days=55):
                    continue
            row = parse(section, key, sample)
            if section == "results" and not valid_snapshot({"schemaVersion": 1, "companies": [row]}):
                continue
            rows[key] = row
        return rows
    except Exception:
        # Bad file, Redis outage or malformed provider data must not affect
        # availability of the original public snapshot.
        return {}


def retains_quarters(old, new):
    """A new reply may roll the oldest quarter off, but cannot lose a newer one."""
    previous = {(r["released"], r["periodEnd"]) for r in old["reports"]}
    incoming = {(r["released"], r["periodEnd"]) for r in new["reports"]}
    return set(sorted(previous | incoming, reverse=True)[:4]) == incoming


def overlay(output, section, rows, now):
    from api.earnings_calendar import _observed_time
    if not rows:
        return output
    daily = section == "calendar"
    field, key, maximum = ("coverage", "date", 70) if daily else ("companies", "symbol", 200)
    data = output["data"]
    current = {row[key]: row for row in data[field]}
    used = []
    for identity, row in rows.items():
        old = current.get(identity, {})
        if not old and len(current) >= maximum:
            continue
        at = _observed_time(row["lastSuccessAt"])
        prior = _observed_time(old.get("lastSuccessAt"))
        other = _observed_time(old.get("fallbackAsOf"))
        direct = old.get("status") == "available" and not old.get("isBundled")
        if ((prior and prior <= now + timedelta(minutes=5) and (direct or prior >= at))
                or (other and other >= at)):
            continue
        if not daily and old.get("reports") and not retains_quarters(old, row):
            continue
        if daily:
            selected = {**old, "date": identity, "events": row["events"],
                        "status": old.get("status", "unavailable"),
                        "isStandby": True, "isFallback": True,
                        "fallbackAsOf": row["lastSuccessAt"], "provider": "Nasdaq (Mac mini)",
                        "sourceUrl": row["events"][0]["url"]}
            for flag in ("isBundled", "fallbackNote", "fallbackEvidenceUrl"):
                selected.pop(flag, None)
        else:
            selected = {**row, "isStandby": True, "primaryCheckedAt": old.get("checkedAt"),
                        "primaryLastSuccessAt": old.get("lastSuccessAt"),
                        "primaryErrorCode": old.get("errorCode")}
        current[identity] = selected
        used.append(identity)
    if used:
        data[field] = [current[identity] for identity in sorted(current)]
        data["standbyDates" if daily else "standbySymbols"] = sorted(used)
        data["standbyUpdatedAt"] = max((rows[i]["lastSuccessAt"] for i in used), key=_observed_time)
        if daily:
            data["bundledDates"] = sorted(k for k, v in current.items() if v.get("isBundled"))
            data["fallbackDates"] = sorted(k for k, v in current.items() if v.get("isFallback"))
            data["fallbackUpdatedAt"] = max((current[k]["fallbackAsOf"] for k in data["fallbackDates"]),
                                             key=_observed_time)
        else:
            output["status"] = "available"
    return output
