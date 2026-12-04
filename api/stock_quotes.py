"""Public price-only projection of the existing QDII quote store. No upstream I/O."""
import math
import re
from datetime import datetime, timezone, timedelta

from api.us_market_session import NEW_YORK, periods_for_day

SYMBOL = re.compile(r"[A-Z0-9^][A-Z0-9.\^-]{0,19}\Z")


def requested_symbols(value):
    symbols = sorted(set(value.strip().upper().split(",")))
    symbols = [s.strip() for s in symbols if s.strip()]
    if not symbols or len(symbols) > 150 or any(not SYMBOL.fullmatch(s) for s in symbols):
        raise ValueError("Provide 1–150 comma-separated stock symbols")
    return sorted(set(symbols))


def number(value):
    try:
        return value if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) else None
    except OverflowError:
        return None


def quote_source(row):
    source = row.get('source')
    return source if isinstance(source, str) and 0 < len(source) <= 160 else 'qdii_quote_snapshot'


def instant(value):
    try:
        result = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return result.astimezone(timezone.utc) if result.tzinfo else None
    except (ValueError, TypeError):
        return None


def us_session_views(row, *, now):
    """Separate dated US session observations; no invented final close or ticks.

    Only an explicitly identified New York equity quote can use this calendar.
    Re-reading an old REGULAR quote after 16:00 never turns it into a close.
    """
    result = {}
    regular = instant(row.get('regular_as_of'))
    fetched = instant(row.get('fetched_at'))
    price = number(row.get('regular_price'))
    if (row.get('exchange_timezone') != 'America/New_York' or row.get('currency') != 'USD'
            or not regular or not fetched or not regular <= fetched <= now
            or price is None or price <= 0 or row.get('data_status') != 'fresh'):
        return result
    day = regular.astimezone(NEW_YORK).date()
    period = next((p for p in periods_for_day(day) if p['phase'] == 'regular'), None)
    if not period or not instant(period['start']) <= regular <= instant(period['end']):
        return result
    state = row.get('market_state')
    source = quote_source(row)
    base = {'currency': 'USD', 'fetchedAt': fetched.isoformat(timespec='seconds'),
            'source': source, 'realtime': False}
    close_end = instant(period['end'])
    if state in {'POST', 'POSTPOST', 'CLOSED', 'PRE', 'PREPRE'} and fetched >= close_end + timedelta(minutes=5):
        result['close'] = {**base, 'price': price, 'changePct': number(row.get('regular_return_pct')),
                           'asOf': regular.isoformat(timespec='seconds'), 'tradingDate': day.isoformat(),
                           'session': 'close', 'changeBasis': 'previous_close',
                           'closeStatus': 'provider_reported', 'adjustment': 'unadjusted'}

    observed = instant(row.get('extended_as_of'))
    extended = number(row.get('extended_price'))
    session = row.get('live_session')
    if not observed or not regular < observed <= fetched or extended is None or extended <= 0:
        return result
    extended_day = observed.astimezone(NEW_YORK).date()
    if session == 'post' and state in {'POST', 'POSTPOST', 'CLOSED'} and extended_day == day:
        key, phase, basis = 'postMarket', 'post_market', 'regular_close'
        if 'close' not in result:
            return result
    elif session == 'pre' and state in {'PRE', 'PREPRE'} and extended_day > day:
        # The reference must be the immediately preceding equity trading day.
        cursor = day + timedelta(days=1)
        if (extended_day - day).days > 10:
            return result
        while cursor < extended_day:
            if periods_for_day(cursor):
                return result
            cursor += timedelta(days=1)
        key, phase, basis = 'preMarket', 'pre_market', 'previous_close'
    else:
        return result
    window = next((p for p in periods_for_day(extended_day) if p['phase'] == phase), None)
    if not window or not instant(window['start']) <= observed <= instant(window['end']):
        return result
    change = number((extended / price - 1) * 100)
    if change is None:
        return result
    result[key] = {**base, 'price': extended, 'changePct': round(change, 6),
                   'asOf': observed.isoformat(timespec='seconds'), 'tradingDate': extended_day.isoformat(),
                   'session': phase, 'changeBasis': basis, 'basisPrice': price,
                   'basisAsOf': regular.isoformat(timespec='seconds')}
    return result


def local_quote_payload(local):
    """Older local files stored only valuations. Project safe regular-session fields.

    Never associate a post/pre-market timestamp with a regular close. New local
    refreshes save the original normalized quote map and bypass this adapter.
    """
    if isinstance(local.get("quotes"), dict):
        return local["quotes"]
    snapshot = local.get("valuations") or {}
    quotes = {}
    for fund in snapshot.get("funds", []):
        if fund.get("valuation_kind") not in {"previous_close", "latest_close", "intraday"}:
            continue
        for holding in fund.get("holdings", []):
            symbol = holding.get("symbol")
            if not symbol:
                continue
            row = {
                "symbol": symbol,
                "currency": holding.get("currency"),
                "regular_price": holding.get("asset_price"),
                "regular_return_pct": holding.get("asset_return_pct"),
                "regular_as_of": holding.get("price_as_of"),
                "source": "qdii_local_valuation",
                "market_state": "REGULAR" if fund.get("valuation_kind") == "intraday" else "CLOSED",
                "fetched_at": snapshot.get("updated_at"),
                "data_status": holding.get("quote_status"),
            }
            old = quotes.get(symbol)
            if not old or (row["regular_as_of"] or "") > (old["regular_as_of"] or ""):
                quotes[symbol] = row
    return {"updated_at": snapshot.get("updated_at"), "quotes": quotes}


def public_quotes(symbols, payloads, *, now=None):
    """Project explicit fields only; newest valid observation wins across hot/LKG.

    A missing/undated/partial quote is not zero. Cache timestamps never replace
    market timestamps. Fund names, holdings, weights and access never escape.
    """
    now = now or datetime.now(timezone.utc)
    output = {}
    for payload in payloads:
        if not isinstance(payload, dict) or not isinstance(payload.get("quotes"), dict):
            continue
        for symbol in symbols:
            row = payload["quotes"].get(symbol)
            if not isinstance(row, dict):
                continue
            price, change = number(row.get("regular_price")), number(row.get("regular_return_pct"))
            observed = instant(row.get("regular_as_of"))
            currency = row.get("currency")
            if price is None or price <= 0 or not observed or observed > now or not isinstance(currency, str) or not re.fullmatch(r"[A-Z]{3}", currency):
                continue
            fetched = instant(row.get("fetched_at")) or instant(payload.get("updated_at"))
            recent = bool(fetched and timedelta(0) <= now - fetched <= timedelta(minutes=15))
            recent = recent and now - observed <= timedelta(days=4) and row.get("data_status") == "fresh"
            quote = {
                "symbol": symbol, "price": price, "changePct": change,
                "currency": currency, "session": "regular",
                "marketState": row.get("market_state") if row.get("market_state") in {"REGULAR", "PRE", "PREPRE", "POST", "POSTPOST", "CLOSED"} else "UNKNOWN",
                "asOf": observed.isoformat(timespec="seconds"),
                "fetchedAt": fetched.isoformat(timespec="seconds") if fetched else None,
                "source": quote_source(row),
                "status": "cached" if recent else "stale",
                "changeBasis": "previous_close", "realtime": False,
            }
            quote.update(us_session_views(row, now=now))
            previous = output.get(symbol)
            if previous is None or (quote["asOf"], quote["fetchedAt"] or "") > (previous["asOf"], previous["fetchedAt"] or ""):
                output[symbol] = quote
    missing = [symbol for symbol in symbols if symbol not in output]
    return {
        "schema_version": "1", "status": "available" if output else "unavailable",
        "data": {"quotes": output, "missing_symbols": missing, "requested_count": len(symbols),
                 "available_count": len(output), "cached_count": sum(q["status"] == "cached" for q in output.values())},
        "basis": "regular_session_previous_close", "store": "qdii:v3:quotes",
    }
