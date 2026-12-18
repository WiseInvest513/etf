"""Verify IPO trading dates and unadjusted closing milestones, without changing issuer snapshots.

Run after refresh.py. --limit is a per-market request budget. Days 1/5/30/90
count confirmed positive-volume sessions including the first day, not calendar
days. The current local date is excluded so intraday quotes cannot become closes.
"""
import argparse
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import requests

from refresh import MARKETS, OUT, atomic_write, market_today, now, number, read_json

STEPS = (1, 5, 30, 90)
KEYS = ("id", "symbol", "name", "price", "currency")
YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/"
TENCENT = "https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param="
SINA = "https://quotes.sina.cn/cn/api/json_v2.php/CN_MarketDataService.getKLineData?symbol="
HOSTS = {"www2.hkexnews.hk", "www1.hkexnews.hk", "www.hkex.com.hk",
         "data.eastmoney.com", "www.nasdaq.com", "www.sec.gov",
         *(urlparse(u).hostname for u in (YAHOO, TENCENT, SINA))}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def valid_url(value):
    url = urlparse(value)
    return url.scheme == "https" and url.netloc in HOSTS


def issuer(name):
    """Compare full company names, excluding SEC domicile and security suffixes."""
    raw = (name or "").lower().replace("&", "and")
    raw = re.sub(r"/\s*(?:[a-z]{2}|cayman)/?$", "", raw)
    raw = re.sub(r"^the\s+", "", raw)
    raw = re.sub(r"\s+(?:class [abc] )?(?:common stock|ordinary shares|units|american depositary shares|shares of beneficial interest)\.?$", "", raw)
    for word, short in (("corporation", "corp"), ("limited", "ltd"), ("incorporated", "inc"),
                        ("company", "co"), ("international", "intl")):
        raw = re.sub(r"\b" + word + r"\b", short, raw)
    return re.sub("[^a-z0-9]", "", raw)


def ticker(market, row):
    symbol = row["symbol"]
    if market == "hk":
        return f"{int(symbol):04d}.HK"
    # SEC reports NYSE SPAC units as e.g. KACQU. Never look up the underlying share.
    nyse = row.get("exchange") in ("NYSE", "New York Stock Exchange", "NYSE MKT")
    unit = (row.get("securityType") == "SPAC unit" or symbol.endswith("'U")
            or (row.get("price") == 10 and re.search(r"\b(acquisition|merger)\b", row["name"], re.I)))
    if nyse and symbol.endswith("U") and unit:
        return symbol[:-1].rstrip("'") + "-UN"
    return symbol


def anchor(row):
    return date.fromisoformat(row.get("listingDate") or row.get("filingDate") or row.get("expectedDate"))


def eligible(market, row, today):
    if not (row.get("status") == "listed" or (market == "us" and row.get("status") == "priced")):
        return False
    # The $50 subscription was for PSUS. PS was a distribution to those buyers.
    # https://www.sec.gov/Archives/edgar/data/2026053/000119312526257665/ps-20260331.htm
    if market == "us" and row["id"] == "1299328-117295" and row.get("symbol") == "PS":
        return False
    symbol = row.get("symbol") or ""
    pattern = {"hk": r"\d{5}", "cn": r"\d{6}", "us": r"[A-Z][A-Z0-9.-]{0,14}(?:'U)?"}[market]
    if not (re.fullmatch(pattern, symbol) and row.get("currency") == MARKETS[market][0]
            and (number(row.get("price")) or 0) > 0 and row.get("name")):
        return False
    if not row.get("listingDate") and market != "us":
        return False
    try:
        return anchor(row) <= today
    except (ValueError, TypeError):
        return False


def source(market, row, today, attempts):
    # Rotate failed HK matches onto a second daily feed. Avoid pre-adjusted data.
    symbol = row["symbol"]
    day = anchor(row)
    if market == "us" or (market == "hk" and attempts % 2):
        if (today - day).days < 700:
            window = "range=2y"
        else:
            start = datetime.combine(day - timedelta(days=30), datetime.min.time(), timezone.utc)
            end = start + timedelta(days=220)
            window = f"period1={int(start.timestamp())}&period2={int(end.timestamp())}"
        return f"{YAHOO}{ticker(market, row)}?{window}&interval=1d&events=splits"
    if market == "cn":
        prefix = {"北京证券交易所": "bj", "上海证券交易所": "sh", "深圳证券交易所": "sz"}[row["exchange"]]
        if row.get("firstDayGain") is not None and (prefix == "bj" or attempts % 2 == 0):
            return f"{SINA}{prefix}{symbol}&scale=240&ma=no&datalen=1050"
    else:
        prefix = "hk"
    start = day - timedelta(days=10)
    end = min(day + timedelta(days=180), today - timedelta(days=1))
    return f"{TENCENT}{prefix}{symbol},day,{start},{end},185,"


def yahoo(market, row, payload):
    chart = payload["chart"]
    require(not chart.get("error") and len(chart["result"]) == 1, "ambiguous result")
    q = chart["result"][0]
    m = q["meta"]
    require(m["symbol"] == ticker(market, row) and m["instrumentType"] == "EQUITY", "ticker")
    require((m["currency"], m["exchangeTimezoneName"]) == MARKETS[market], "venue")
    if market == "us":
        exchange = row["exchange"].upper()
        venues = ({"NGM", "NCM", "NMS"} if exchange.startswith("NASDAQ") else
                  {"ASE"} if exchange in {"NYSE MKT", "NYSE AMERICAN"} else
                  {"NYQ", "NYS"} if exchange in {"NYSE", "NEW YORK STOCK EXCHANGE"} else set())
        require(m["exchangeName"] in venues, "exchange")
        company = issuer(row["name"])
        require(company and company in {issuer(m.get("longName")), issuer(m.get("shortName"))}, "issuer")
    else:
        require(m["exchangeName"] == "HKG", "exchange")
    # Yahoo close may be split-adjusted even when adjclose is ignored.
    require(not q.get("events", {}).get("splits"), "split")
    zone = ZoneInfo(m["exchangeTimezoneName"])
    require(m.get("firstTradeDate"), "no confirmed trading date")
    first = datetime.fromtimestamp(m["firstTradeDate"], zone).date()
    # Legacy Nasdaq rows contain an unverified calendar date. An inconsistent
    # firstTradeDate may simply be the start of a truncated history. Require
    # agreement for those rows, never use the calendar as the observed date.
    window = 0 if row.get("legacyDateUnverified") else 14
    require(abs((first - anchor(row)).days) <= window, "offering date mismatch")
    values = q["indicators"]["quote"][0]
    bars = ((datetime.fromtimestamp(ts, zone).date().isoformat(), values["close"][i],
             values["high"][i], values["low"][i], values["volume"][i])
            for i, ts in enumerate(q["timestamp"]))
    return first.isoformat(), bars


def daily(market, row, url, payload):
    if url.startswith(YAHOO):
        require(market in ("hk", "us"), "market")
        return yahoo(market, row, payload)
    listing = row["listingDate"]
    if url.startswith(SINA):
        # This response has no symbol metadata. Require the exact IPO date AND
        # an independently matching first-day return from the issuance feed.
        require(market == "cn" and row.get("firstDayGain") is not None, "no independent match")
        return listing, ((v["day"], v["close"], v["high"], v["low"], v["volume"]) for v in payload)
    require(url.startswith(TENCENT) and payload["code"] == 0, "no quote")
    key = url[len(TENCENT):].split(",")[0]
    data = payload["data"][key]
    require(data["qt"][key][2] == row["symbol"], "ticker")
    if market == "cn":
        require(row.get("firstDayGain") is not None or data["qt"][key][1] == row["name"], "issuer")
    return listing, ((v[0], v[2], v[3], v[4], v[5]) for v in data["day"])


def gain(close, price):
    return round((close / price - 1) * 100, 6)


def snapshot(market, row, today, url, payload, stamp):
    if url.startswith(YAHOO):
        require(url.startswith(YAHOO + ticker(market, row) + "?"), "request symbol")
    else:
        prefix = {"北京证券交易所": "bj", "上海证券交易所": "sh", "深圳证券交易所": "sz", "HKEX": "hk"}[row["exchange"]]
        key = prefix + row["symbol"]
        require(url.startswith((SINA + key + "&", TENCENT + key + ",")), "request symbol")
    listing, bars = daily(market, row, url, payload)
    require(not row.get("listingDate") or listing == row["listingDate"], "listing date")
    milestones = {}
    previous = None
    count = 0
    for day, raw, high, low, volume in bars:
        if day >= today.isoformat():
            break
        if previous is None:
            require(day == listing, "missing first session")
        require(not previous or day > previous, "session order")
        require(date.fromisoformat(day).weekday() < 5, "session date")
        previous = day
        vol = number(volume)
        if vol == 0 and count:
            continue
        # Do not silently compress a provider gap into an earlier milestone.
        if vol is None or vol <= 0 or not number(low) or not number(high) or not number(raw):
            break
        close = round(number(raw), 4)
        if not 0 < round(number(low), 4) <= close <= round(number(high), 4):
            break
        count += 1
        if count in STEPS:
            milestones[str(count)] = dict(date=day, close=close, gain=gain(close, row["price"]), sourceUrl=url)
        if count == STEPS[-1]:
            break
    require("1" in milestones, "no first close")
    first = milestones["1"]
    if row.get("firstDayGain") is not None:
        require(abs(first["gain"] - row["firstDayGain"]) <= .001, "first return conflict")
    if row.get("firstDayClose") is not None:
        require(first["close"] == row["firstDayClose"], "first close conflict")
        first["sourceUrl"] = row.get("firstDaySourceUrl") or url
    return {**{key: row[key] for key in KEYS}, "listingDate": listing,
            "listingSourceUrl": url if market == "us" else row["sourceUrl"],
            "firstDayClose": first["close"], "firstDayGain": first["gain"],
            "firstDayAsOf": listing, "firstDaySourceUrl": first["sourceUrl"],
            "milestones": milestones, "updatedAt": stamp}


def matching(row, old):
    return (old and all(old.get(key) == row.get(key) for key in KEYS)
            and (not row.get("listingDate") or row["listingDate"] == old["listingDate"])
            and (not row.get("legacyDateUnverified") or row.get("expectedDate") == old["listingDate"])
            and (row.get("currency") != "USD" or old["listingSourceUrl"].startswith(YAHOO + ticker("us", row) + "?"))
            and (row.get("firstDayClose") is None or old["firstDayClose"] == row["firstDayClose"])
            and (row.get("firstDayGain") is None or abs(old["firstDayGain"] - row["firstDayGain"]) <= .001))


def check_record(market, item):
    points = item["milestones"]
    require(item["currency"] == MARKETS[market][0] and item["price"] > 0, "currency or price")
    require(valid_url(item["listingSourceUrl"]), "listing URL")
    require(tuple(points) == tuple(str(s) for s in STEPS[:len(points)]), "milestone sequence")
    require(points["1"] == dict(date=item["firstDayAsOf"], close=item["firstDayClose"],
                                gain=item["firstDayGain"], sourceUrl=item["firstDaySourceUrl"])
            and item["firstDayAsOf"] == item["listingDate"], "first session")
    previous = None
    for point in points.values():
        day = date.fromisoformat(point["date"])
        require(day.weekday() < 5 and (not previous or day > previous), "milestone date")
        require(valid_url(point["sourceUrl"]) and point["close"] > 0, "milestone close")
        require(point["gain"] == gain(point["close"], item["price"]), "return")
        previous = day


def validate(data):
    require(data["version"] == 1 and set(data["markets"]) == set(MARKETS), "unexpected format")
    for market, group in data["markets"].items():
        for key, item in group["records"].items():
            require(item["id"] == key, "id mismatch")
            check_record(market, item)
        for pending in group.get("retry", {}).values():
            date.fromisoformat(pending["next"])
            require(isinstance(pending["attempts"], int) and pending["attempts"] >= 0, "retry attempts")
        stats = group["stats"]
        require(stats["day90"] <= stats["day30"] <= stats["day5"] <= stats["firstDay"] <= stats["listed"], "coverage")
        for step in STEPS[1:]:
            require(stats[f"day{step}"] == sum(str(step) in x["milestones"] for x in group["records"].values()), "milestone count")
        print(market, stats)


def download(url):
    headers = {"User-Agent": "Mozilla/5.0 (compatible; WiseTicks IPO data research https://www.wise-etf.com/)"}
    response = requests.get(url, headers=headers, timeout=8)
    if response.status_code == 404:
        return url, None
    response.raise_for_status()
    return url, response.json()


def next_attempt(item, today, attempts):
    # An age bound only schedules a request. It never creates an observed date.
    pause = min(30, 2 ** min(attempts, 5))
    due = today + timedelta(days=pause)
    if item:
        last = item["milestones"]
        next_step = STEPS[len(last)]
        earliest = date.fromisoformat(item["listingDate"]) + timedelta(days=next_step)
        due = max(due, earliest)
    return {"next": due.isoformat(), "attempts": attempts}


def update(market, rows, before, today, stamp, limit, acquire=download, delay=.65):
    candidates = {row["id"]: row for row in rows if eligible(market, row, today)}
    records, retry = {}, {}
    for key, row in candidates.items():
        cached = before.get("records", {}).get(key)
        if matching(row, cached):
            records[key] = cached
        if cached and key not in records:
            continue  # Changed security, do not inherit its old retry schedule.
        if key in before.get("retry", {}):
            retry[key] = before["retry"][key]

    def priority(key):
        # Newly listed records first, then the oldest outstanding retry date.
        return (retry.get(key, {}).get("next", ""), -anchor(candidates[key]).toordinal(), key)

    checked = matched = errors = streak = 0
    last_success = before.get("stats", {}).get("lastSuccessAt")
    for key in sorted(candidates, key=priority):
        if checked >= limit:
            break
        row = candidates[key]
        cached = records.get(key)
        if cached and "90" in cached["milestones"]:
            retry.pop(key, None)
            continue
        pending = retry.get(key, {})
        if pending.get("next", "") > today.isoformat() or row.get("listingDate") == today.isoformat():
            continue
        attempts = pending.get("attempts", 0)
        if checked and delay:
            time.sleep(delay)
        checked += 1
        stop = False
        try:
            url, payload = acquire(source(market, row, today, attempts))
            streak = 0
            require(payload, "no data")
            item = snapshot(market, row, today, url, payload, stamp)
            check_record(market, item)
            if cached:
                for step, point in cached["milestones"].items():
                    new = item["milestones"].get(step)
                    require(new and point["date"] == new["date"] and point["close"] == new["close"], "revised series")
            matched += 1
            last_success = stamp
            if not cached or len(item["milestones"]) > len(cached["milestones"]):
                records[key] = item
                if "90" in item["milestones"]:
                    retry.pop(key, None)
                    continue
                attempts = -1
        except requests.RequestException as exc:
            errors += 1
            streak += 1
            status = exc.response.status_code if exc.response is not None else None
            stop = streak >= 3 or status in (401, 403, 429, 501)
            print(f"[{market}/{key}] {type(exc).__name__} {status}")
        except (KeyError, IndexError, TypeError, AttributeError, ValueError, OverflowError, OSError) as exc:
            # Missing prices, incomplete windows and ambiguous identities stay unconfirmed.
            print(f"[{market}/{key}] {str(exc)[:80]}")
        retry[key] = next_attempt(records.get(key), today, attempts + 1)
        if stop:
            break

    listed = [r for r in rows if r.get("status") == "listed" or r["id"] in records]
    first = sum(r.get("firstDayGain") is not None or r["id"] in records for r in listed)
    status = "unavailable" if errors and errors == checked else (
        "partial" if errors or first < len(listed) or len(records) < len(candidates) else "ok")
    stats = {"eligible": len(candidates), "listed": len(listed), "firstDay": first,
             **{f"day{s}": sum(str(s) in v["milestones"] for v in records.values()) for s in STEPS[1:]},
             "checked": checked, "matched": matched, "errors": errors,
             "lastSuccessAt": last_success, "status": status}
    return dict(stats=stats, records=records, retry=retry)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=12, help="Maximum requests per market this run")
    parser.add_argument("--output", type=Path, default=OUT / "enrichment.json")
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    if args.limit < 0:
        parser.error("--limit must be non-negative")
    old = read_json(args.output, {})
    if old or args.validate_only:
        validate(old)
    if args.validate_only:
        return
    stamp = now()
    data = {"version": 1, "updatedAt": stamp, "markets": {}}
    for market in MARKETS:
        rows = read_json(OUT / f"{market}.json")["records"]
        require(rows, "empty market feed")
        data["markets"][market] = update(market, rows, old.get("markets", {}).get(market, {}),
                                         date.fromisoformat(market_today(market)), stamp, args.limit)
    validate(data)
    atomic_write(args.output, data)


if __name__ == "__main__":
    main()
