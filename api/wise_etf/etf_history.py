"""Complete, dated, single-instrument close/NAV observations. No network I/O."""
from datetime import date
from functools import lru_cache
import json
from pathlib import Path

BASIS = "same_day_close_vs_same_day_nav"
SOURCES = ("eastmoney_nav+sina_close", "eastmoney_nav+eastmoney_close")
FIELDS = ("full_date", "market_price", "nav", "premium", "basis", "source")


@lru_cache(maxsize=1)
def _seed():
    try:
        return json.loads((Path(__file__).parent.parent / "data/etf-close-history.json").read_text())
    except (OSError, ValueError):
        return {}


def verified(rows, code, today):
    """Reject malformed batches, including ambiguous dates. Never patch individual fields."""
    if not isinstance(rows, list) or not 0 < len(rows) <= 90:
        return []
    days = {}
    for p in rows:
        if not isinstance(p, dict) or p.get("code", code) != code:
            return []
        day = p.get("full_date")
        try:
            stamp = date.fromisoformat(day)
        except (ValueError, TypeError):
            return []
        if (stamp.isoformat() != day or stamp.weekday() >= 5 or day > today or day in days
                or p.get("basis") != BASIS or p.get("source") not in SOURCES
                or any(p.get(field, day) != day for field in ("nav_date", "quote_date"))
                or not all(type(p.get(k)) in (int, float) and -1e12 < p[k] < 1e12
                           for k in ("market_price", "nav", "premium"))):
            return []
        price, nav = p["market_price"], p["nav"]
        if (nav <= 0 or price <= 0 or p["premium"] <= -100
                or round((price - nav) / nav * 100, 2) != p["premium"]):
            return []
        days[day] = {field: p[field] for field in FIELDS}
    return [days[day] for day in sorted(days)]


def bundled(code, today):
    rows = [dict(full_date=d, market_price=p, nav=n, premium=v, basis=BASIS, source=SOURCES[0])
            for d, p, n, v in _seed().get(code, []) if d <= today]
    return verified(rows, code, today)


def rolling(previous, update):
    """Append only across an exact matching suffix, otherwise present the new series on its own."""
    if not previous or not update:
        return previous or update
    end = previous[-1]["full_date"]
    if update[-1]["full_date"] < end:
        return previous
    if len(update) == 90:
        return update
    if update[-1]["full_date"] == end and len(update) < len(previous):
        # A vendor may omit a day without correcting any published value.
        by_day = {p["full_date"]: p for p in previous}
        if all(by_day.get(p["full_date"]) == p for p in update):
            return previous
    overlap = [p for p in update if p["full_date"] <= end]
    if (not overlap or overlap != previous[-len(overlap):]
            or any(p["source"] != previous[-1]["source"] for p in update)):
        return update
    return (previous + update[len(overlap):])[-90:]


def latest(code, today, *batches):
    history = bundled(code, today)
    for batch in batches:
        history = rolling(history, verified(batch, code, today))
    return history


def with_labels(rows):
    return [dict(p, date=f'{int(p["full_date"][5:7])}/{int(p["full_date"][8:10])}') for p in rows]
