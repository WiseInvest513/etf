"""Identity and observation checks shared by the daily fund feeds and snapshots."""
from collections import defaultdict
from datetime import date
import re

from .normalizers import parse_number


GROUPS = (("nav", "nav_date"), ("day_change", "day_change_as_of"),
          ("rolling_1y", "rolling_1y_as_of"))
_SCRIPT_CODE = re.compile(r"""\bvar\s+fS_code\s*=\s*([^;]*);""")


def script_matches(code, text):
    # The requested URL alone does not identify a response. Do not choose
    # between two declarations, even if one happens to match the request.
    codes = _SCRIPT_CODE.findall(text or "")
    return len(codes) == 1 and codes[0].strip() in (f'"{code}"', f"'{code}'")


def valid_day(stamp, today):
    try:
        day = date.fromisoformat(stamp)
    except (TypeError, ValueError):
        return False
    return stamp == day.isoformat() and day <= today and day.weekday() < 5


def clear_group(row, field, stamp):
    row[field] = row[stamp] = None
    if field == "nav":
        for key in ("nav_as_of", "nav_source", "return_ytd", "return_ytd_as_of"):
            if key in row:
                row[key] = None
        row["nav_status"] = "unavailable"


def _check_row(row, today, *, reject, legacy):
    """Never change the independent agency, tracking or catalog fields."""
    invalid = False
    for field, stamp in GROUPS:
        value = row.get(field)
        day = row.get(stamp)
        if value is None and (day is None or (legacy and field == "nav" and "nav" not in row)):
            continue
        # Older live_data projections carried just one date. Respect explicit
        # per-field dates (including explicit nulls) whenever they exist.
        if legacy and field != "nav" and stamp not in row:
            day = row.get("nav_date")
        number = parse_number(value)
        if (reject or number is None or not valid_day(day, today)
                or (field == "nav" and (number <= 0 or row.get("nav_as_of") not in (None, day)))):
            clear_group(row, field, stamp)
            invalid = True
        else:
            row[field] = number
    # Old NAV-only fallbacks could inadvertently inherit a previous live
    # YTD from BasicInformation. ytd_return is a different, catalog field.
    if row.get("return_ytd") is not None and (
            row.get("nav") is None or row.get("return_ytd_as_of") not in (None, row.get("nav_date"))
            or (row.get("nav_source") or row.get("source")) == "eastmoney_pingzhongdata"
            or parse_number(row["return_ytd"]) is None):
        row["return_ytd"] = None
        if "return_ytd_as_of" in row:
            row["return_ytd_as_of"] = None
    if invalid:
        row["daily_source_status"] = "partial"
        if row.get("data_status") not in ("stale", "reference"):
            row["data_status"] = row["daily_status"] = "partial"
        if not any(row.get(field) is not None for field, _ in GROUPS):
            for key in ("source", "fetched_at"):
                if key in row:
                    row[key] = None


def checked_rows(rows, today, masters, *, legacy=False):
    """Quarantine an exact full quote repeated across unrelated funds.

    Legacy snapshots have lost the provider's identity. Require the same
    NAV, NAV date, daily change AND rolling return on at least three distinct
    portfolios. Shared index moves and share classes alone are not evidence.
    """
    if not rows:
        return rows
    portfolios = defaultdict(set)
    signatures = []
    for row in rows:
        signature = None
        if isinstance(row, dict) and isinstance(row.get("code"), str):
            code = row["code"]
            values = tuple(parse_number(row.get(key)) for key, _ in GROUPS)
            if code and None not in values and valid_day(row.get("nav_date"), today):
                signature = (row["nav_date"], *values)
                master = masters.get(code) or row.get("master_code")
                portfolios[signature].add(master if isinstance(master, str) and master else code)
        signatures.append(signature)
    output = []
    for original, signature in zip(rows, signatures):
        if not isinstance(original, dict):
            output.append(original)
            continue
        row = original.copy()
        reject = signature is not None and len(portfolios[signature]) >= 3
        _check_row(row, today, reject=reject, legacy=legacy)
        output.append(row)
    return output


def merge_quotes(target, incoming, previous):
    """Apply checked, dated observations without re-stamping retained data."""
    accepted = set()
    if (previous.get("nav") is not None and incoming.get("nav") is not None
            and previous.get("nav_date") == incoming.get("nav_date")
            and previous["nav"] != incoming["nav"]):
        return accepted
    for field, stamp in GROUPS:
        day = incoming.get(stamp)
        if incoming.get(field) is None or not day or day < (previous.get(stamp) or ""):
            continue
        target[field], target[stamp] = incoming[field], day
        accepted.add(field)
        if field == "nav":
            # A new NAV without YTD must clear the old value, even on a
            # partial refresh. Never transfer it to another date or source.
            target["return_ytd"] = incoming.get("return_ytd")
            target["nav_source"] = incoming.get("nav_source") or incoming.get("source")
            if "nav_as_of" in target:
                target["nav_as_of"] = day
            if "nav_status" in target:
                target.pop("nav_status")
    return accepted
