"""Isolated EquationNews adapter; never writes fund, ETF or QDII snapshots."""
from __future__ import annotations

from collections import OrderedDict
from datetime import datetime, timezone
import hashlib
import gzip
import json
import math
import re
import threading
import time
from urllib.parse import urlsplit

import requests
from fastapi import APIRouter, HTTPException, Query, Request, Response

NEWS_URL = "https://api.eqn.news/public/v1/news"
MARKET_URL = "https://eqn.news/api/v1/market"
CHANNELS_URL = "https://eqn.news/api/v1/news"
PREFIX = "wiseticks:crypto:v1:"
CHANNELS = {"main", "all", "binance", "korea", "cz", "elon", "earn", "pricechange", "oi", "major"}
CACHE_VERSION = 3
REFRESH_SECONDS = 60
CHANNEL_REFRESH_SECONDS = 300


def number(value):
    if isinstance(value, bool):
        return None
    try:
        value = float(value)
        return value if math.isfinite(value) else None
    except (TypeError, ValueError):
        return None


def iso_time(value):
    try:
        if isinstance(value, str):
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if result.tzinfo is None:
                return None
        else:
            value = number(value)
            if value is None or value <= 0:
                return None
            result = datetime.fromtimestamp(value / 1000 if value > 1e11 else value, timezone.utc)
        return result.astimezone(timezone.utc).isoformat()
    except (ValueError, OverflowError, OSError):
        return None


def safe_url(value):
    if not isinstance(value, str) or len(value) > 2000:
        return None
    try:
        parts = urlsplit(value)
        if parts.scheme not in {"https", "http"} or not parts.hostname or parts.username or parts.password:
            return None
        return value
    except ValueError:
        return None


def nonnegative(value, scale=1):
    value = number(value)
    return number(value * scale) if value is not None and value >= 0 else None


def normalize_dashboard(payload, universe):
    """Decode public market fields. History cap = billions; liquidation = millions USD.

    Optional sections fail independently; their provider dates are never replaced
    by the time at which our server fetched the combined snapshot.
    """
    raw = payload.get("g") if isinstance(payload.get("g"), dict) else {}
    global_data = None
    if nonnegative(raw.get("mc")) and iso_time(raw.get("t")):
        totals = raw.get("mc7") if isinstance(raw.get("mc7"), list) else []
        components = raw.get("mc7x") if isinstance(raw.get("mc7x"), list) else []
        history = []
        if len(totals) == len(components):
            for total, row in zip(totals[-200:], components[-200:]):
                if not isinstance(row, list) or len(row) < 4:
                    continue
                values = [nonnegative(v, 1e9) for v in [total, *row[1:4]]]
                date = iso_time(row[0])
                if date and all(v is not None for v in values) and sum(values[1:]) <= values[0]:
                    history.append(dict(zip(["total", "btc", "eth", "stablecoins"], values), as_of=date))
        global_data = {"market_cap_usd": nonnegative(raw.get("mc")),
                       "volume_24h_usd": nonnegative(raw.get("vol")),
                       "change_24h_pct": number(raw.get("mcChg")),
                       "btc_dominance_pct": number(raw.get("btcD")),
                       "eth_dominance_pct": number(raw.get("ethD")),
                       "stablecoin_dominance_pct": number(raw.get("stD")),
                       "as_of": iso_time(raw.get("t")), "source": str(raw.get("src") or "EquationNews")[:80],
                       "history": sorted({r["as_of"]: r for r in history}.values(), key=lambda r: r["as_of"])}
    sentiment = []
    for row in payload.get("fng", []) if isinstance(payload.get("fng"), list) else []:
        if not isinstance(row, list) or len(row) < 3:
            continue
        value, date = number(row[0]), iso_time(row[2])
        if value is not None and 0 <= value <= 100 and date:
            sentiment.append({"value": value, "classification": str(row[1])[:40], "as_of": date})
    sentiment = sorted({r["as_of"]: r for r in sentiment}.values(), key=lambda r: r["as_of"])[-31:]
    raw = payload.get("liq") if isinstance(payload.get("liq"), dict) else {}
    periods = {}
    for period in ("1h", "4h", "24h"):
        entry = raw.get("by", {}).get(period) if isinstance(raw.get("by"), dict) else None
        if not isinstance(entry, dict):
            continue
        long, short = nonnegative(entry.get("l"), 1e6), nonnegative(entry.get("s"), 1e6)
        if long is None or short is None:
            continue
        rows = []
        for row in entry.get("rows", []) if isinstance(entry.get("rows"), list) else []:
            if not isinstance(row, list) or len(row) < 4:
                continue
            left, right = nonnegative(row[2], 1e6), nonnegative(row[3], 1e6)
            if left is not None and right is not None:
                rows.append({"symbol": str(row[0])[:24], "name": str(row[1])[:100], "long_usd": left, "short_usd": right})
        periods[period] = {"long_usd": long, "short_usd": short, "total_usd": long + short, "rows": rows[:20]}
    history = []
    for row in raw.get("d30", []) if isinstance(raw.get("d30"), list) else []:
        if not isinstance(row, list) or len(row) < 3:
            continue
        date, long, short = iso_time(row[0]), nonnegative(row[1], 1e6), nonnegative(row[2], 1e6)
        if date and long is not None and short is not None:
            history.append({"as_of": date, "long_usd": long, "short_usd": short})
    liquidation = {"as_of": iso_time(raw.get("t")), "change_24h_pct": number(raw.get("chg")),
                   "periods": periods, "history": sorted(history, key=lambda r: r["as_of"])[-30:]} if periods and iso_time(raw.get("t")) else None
    return {"global": global_data, "sentiment": sentiment, "liquidation": liquidation, "universe": universe}


def normalize_market(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("k"), list) or not isinstance(payload.get("rows"), list):
        raise ValueError("market schema changed")
    keys = payload["k"]
    if not all(isinstance(key, str) for key in keys) or len(set(keys)) != len(keys) or not {"s", "p", "c24", "mc", "v"}.issubset(keys):
        raise ValueError("market fields missing")
    result, universe = [], []
    for row in payload["rows"]:
        if not isinstance(row, list):
            continue
        asset = dict(zip(keys, row))
        cap = nonnegative(asset.get("mc"))
        if cap and isinstance(asset.get("id"), str) and isinstance(asset.get("s"), str):
            spark = asset.get("sp")
            icon = asset.get("ic")
            universe.append({"id": asset["id"][:100], "symbol": asset["s"][:24], "name": str(asset.get("n") or asset["s"])[:100],
                             "price_usd": nonnegative(asset.get("p")), "market_cap_usd": cap,
                             "rank": nonnegative(asset.get("r")), "volume_24h_usd": nonnegative(asset.get("v")),
                             "circulating_supply": nonnegative(asset.get("cs")), "max_supply": nonnegative(asset.get("ms")),
                             "binance_flags": int(number(asset.get("bn")) or 0) & 3,
                             "sparkline_7d": spark if isinstance(spark, str) and re.fullmatch(r"[0-9A-Za-z_-]{2,200}", spark) else None,
                             "icon_url": f"https://eqn.news/api/v1/icons/{icon}" if isinstance(icon, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,100}\.(png|webp|svg)", icon) else None,
                             "change_1h_pct": number(asset.get("c1")), "change_24h_pct": number(asset.get("c24")),
                             "change_7d_pct": number(asset.get("c7")), "group": number(asset.get("grp")),
                             "as_of": iso_time(asset.get("pt"))})
        if asset.get("s") not in {"BTC", "ETH"}:
            continue
        price = number(asset.get("p"))
        if price is None or price <= 0:
            continue
        result.append({
            "id": asset.get("id"), "symbol": asset["s"], "name": asset.get("n"),
            "price_usd": price, "change_24h_pct": number(asset.get("c24")),
            "change_7d_pct": number(asset.get("c7")),
            "market_cap_usd": number(asset.get("mc")), "volume_24h_usd": number(asset.get("v")),
            "as_of": iso_time(asset.get("pt")) or iso_time(payload.get("t")),
        })
    # Partial provider responses must not replace a healthy two-asset snapshot.
    if len(result) != 2 or {row["symbol"] for row in result} != {"BTC", "ETH"} or any(not row["as_of"] for row in result):
        raise ValueError("incomplete BTC/ETH snapshot")
    result.sort(key=lambda row: row["symbol"] != "BTC")
    universe = sorted({row["id"]: row for row in universe}.values(), key=lambda r: -r["market_cap_usd"])[:1000]
    return {"assets": result, "as_of": iso_time(payload.get("t")), **normalize_dashboard(payload, universe)}


def normalize_news(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("items"), list):
        raise ValueError("news schema changed")
    items, seen = [], set()
    for story in payload["items"]:
        if not isinstance(story, dict):
            continue
        no = str(story.get("no", ""))
        text = story.get("zh") or story.get("en")
        published = iso_time(story.get("time"))
        url = safe_url(story.get("url"))
        if not no.isdigit() or no in seen or not isinstance(text, str) or not text.strip() or not published or not url:
            continue
        seen.add(no)
        text = text.strip()[:12000]
        coins = story.get("coins") if isinstance(story.get("coins"), list) else []
        ai = story.get("ai") if isinstance(story.get("ai"), dict) else {}
        summary = ai.get("summary") if isinstance(ai.get("summary"), dict) else {}
        points = summary.get("points") if isinstance(summary.get("points"), list) else []
        summaries = [p.get("zh") or p.get("en") for p in points if isinstance(p, dict)]
        items.append({"id": no, "title": text.splitlines()[0][:400], "text": text,
                      "text_en": story.get("en", "")[:12000] if isinstance(story.get("en"), str) else "",
                      "channels": [c for c in story.get("channels", []) if isinstance(c, str) and c in CHANNELS] if isinstance(story.get("channels"), list) else [],
                      "summary_points": [p.strip()[:2000] for p in summaries if isinstance(p, str) and p.strip()][:8],
                      "published_at": published, "coins": [str(c)[:16] for c in coins[:15]],
                      "source": str(story.get("source") or "EquationNews")[:100],
                      "url": url, "source_url": safe_url(story.get("source_url"))})
    if payload["items"] and not items:
        raise ValueError("news entries invalid")
    cursor = payload.get("next_cursor")
    return {"items": items, "next_cursor": cursor if isinstance(cursor, str) and len(cursor) <= 100 and re.fullmatch(r"[0-9]+-[0-9]+", cursor) else None}


def normalize_channels(payload, now):
    """One bounded public batch supplies channel activity; missing is not 'now'."""
    if not isinstance(payload, dict) or not isinstance(payload.get("items"), list):
        raise ValueError("channel activity schema changed")
    channels = {key: {"latest_at": None} for key in sorted(CHANNELS - {"all"})}
    valid = 0
    for item in payload["items"][:100]:
        if not isinstance(item, dict) or not isinstance(item.get("channels"), list):
            continue
        published = iso_time(item.get("published_ts"))
        if not published or datetime.fromisoformat(published).timestamp() > now + 60:
            continue
        valid += 1
        for key in item["channels"]:
            if isinstance(key, str) and key in channels:
                previous = channels[key]["latest_at"]
                if previous is None or published > previous:
                    channels[key]["latest_at"] = published
    if payload["items"] and not valid:
        raise ValueError("channel activity entries invalid")
    return {"channels": channels, "sample_size": valid}


class FeedUnavailable(Exception):
    def __init__(self, retry_after=10):
        self.retry_after = max(1, min(int(retry_after), 300))


class CryptoFeed:
    def __init__(self, read=lambda _key: None, write=lambda *_args: None, reserve=None, pause=lambda _seconds: None, fetch=requests.get, clock=time.time,
                 acquire=None, release=lambda *_args: None):
        self.read, self.write, self.reserve, self.pause, self.fetch, self.clock = read, write, reserve, pause, fetch, clock
        self.acquire, self.release = acquire, release
        self.memory = OrderedDict()
        self.lock = threading.Lock()
        self.response_lock = threading.Lock()
        self.representations = OrderedDict()
        self.next_request = 0

    def _key(self, kind, params):
        digest = hashlib.sha256(repr((CACHE_VERSION, sorted(params.items()))).encode()).hexdigest()[:24]
        return f"{PREFIX}{kind}:{digest}"

    def _shared(self, key, cached):
        shared = self.read(key)
        if shared and (not cached or shared.get("checked_at", 0) > cached.get("checked_at", 0)):
            self._remember(key, shared)
            return shared
        return cached

    def _fresh(self, record):
        ttl = CHANNEL_REFRESH_SECONDS if record and record.get("kind") == "channels" else REFRESH_SECONDS
        return record and 0 <= self.clock() - record.get("checked_at", 0) < ttl

    def _remember(self, key, value):
        self.memory[key] = value
        self.memory.move_to_end(key)
        while len(self.memory) > 64:
            self.memory.popitem(last=False)

    def get(self, kind, params=None):
        params = params or {}
        key = self._key(kind, params)
        lease = None
        # One bounded lock deduplicates concurrent misses and caps provider traffic.
        if not self.lock.acquire(timeout=1.5):
            cached = self.memory.get(key) or self.read(key)
            if cached:
                return self._envelope(cached, stale=True)
            raise FeedUnavailable(2)
        try:
            cached = self.memory.get(key)
            if self._fresh(cached):
                return self._envelope(cached)
            # A warm instance must consult shared storage when its own copy expires.
            cached = self._shared(key, cached)
            now = self.clock()
            if self._fresh(cached):
                return self._envelope(cached)
            if now < self.next_request:
                if cached:
                    return self._envelope(cached, stale=True)
                raise FeedUnavailable(math.ceil(self.next_request - now))
            if self.acquire:
                lease = self.acquire(key)
                if lease is None:
                    cached = self._shared(key, cached)
                    if cached:
                        return self._envelope(cached, stale=not self._fresh(cached))
                    raise FeedUnavailable(3)
                # Close the race between the first shared read and lease acquisition.
                cached = self._shared(key, cached)
                if self._fresh(cached):
                    return self._envelope(cached)
            if self.reserve and not self.reserve():
                if cached:
                    return self._envelope(cached, stale=True)
                raise FeedUnavailable(2)
            self.next_request = now + 1
            headers = {"Accept": "application/json", "User-Agent": "WiseTicks/1.0 (+https://wiseticks.com)"}
            if cached and cached.get("etag"):
                headers["If-None-Match"] = cached["etag"]
            try:
                response = self.fetch({"market": MARKET_URL, "news": NEWS_URL, "channels": CHANNELS_URL}[kind],
                                      params=params, headers=headers, timeout=(3, 7))
                if response.status_code == 429:
                    retry = number(response.headers.get("Retry-After")) or 10
                    self.next_request = now + max(1, min(retry, 300))
                    self.pause(max(1, min(math.ceil(retry), 300)))
                    raise FeedUnavailable(retry)
                if response.status_code == 304 and cached:
                    record = {**cached, "checked_at": now}
                else:
                    response.raise_for_status()
                    payload = response.json()
                    data = normalize_market(payload) if kind == "market" else normalize_channels(payload, now) if kind == "channels" else normalize_news(payload)
                    if kind == "channels" and cached:
                        # Quiet channels may fall out of the latest 100 items. Keep
                        # their last observed publication time, never a refresh time.
                        for channel, entry in data["channels"].items():
                            previous = cached["data"].get("channels", {}).get(channel, {}).get("latest_at")
                            if previous and (not entry["latest_at"] or previous > entry["latest_at"]):
                                entry["latest_at"] = previous
                    if kind == "market":
                        times = [datetime.fromisoformat(row["as_of"]).timestamp() for row in data["assets"]]
                        previous_times = {row["symbol"]: row["as_of"] for row in cached["data"]["assets"]} if cached else {}
                        if any(value > self.clock() + 60 for value in times):
                            raise ValueError("future market timestamp")
                        if any(row["as_of"] < previous_times.get(row["symbol"], "") for row in data["assets"]):
                            raise ValueError("regressed market snapshot")
                    record = {"data": data, "kind": kind, "checked_at": now,
                              "fetched_at": datetime.fromtimestamp(now, timezone.utc).isoformat(),
                              "etag": response.headers.get("ETag")}
                self._remember(key, record)
                # Keep curated snapshots for failures; arbitrary searches/pages
                # get a short TTL so public queries cannot grow storage forever.
                persistent = kind == "market" or not (params.get("query") or params.get("before"))
                self.write(key, record, 7 * 86400 if persistent else 300)
                return self._envelope(record)
            except (requests.RequestException, ValueError, FeedUnavailable) as error:
                self.next_request = max(self.next_request, self.clock() + 30)
                if not isinstance(error, FeedUnavailable):
                    self.pause(30)
                if cached:
                    return self._envelope(cached, stale=True)
                raise FeedUnavailable(max(30, math.ceil(self.next_request - self.clock()))) from None
        finally:
            try:
                if lease is not None:
                    self.release(key, lease)
            finally:
                self.lock.release()

    def respond(self, request, kind, params=None):
        """Only public crypto snapshots use short CDN caching and gzip/ETag.

        Cache encoded representations too: frequent readers should not recompress
        the same thousand-asset snapshot on every request.
        """
        result = self.get(kind, params)
        key = self._key(kind, params or {})
        with self.response_lock:
            item = self.representations.get(key)
            marker = (result["checked_at"], result["status"])
            if not item or item["data"] is not result["data"] or item["marker"] != marker:
                body = json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
                item = {"data": result["data"], "marker": marker, "body": body,
                        "gzip": gzip.compress(body, compresslevel=5, mtime=0),
                        "etag": 'W/"' + hashlib.sha256(body).hexdigest()[:32] + '"'}
                self.representations[key] = item
            self.representations.move_to_end(key)
            while len(self.representations) > 64:
                self.representations.popitem(last=False)
        refresh_seconds = CHANNEL_REFRESH_SECONDS if kind == "channels" else REFRESH_SECONDS
        ttl = max(0, min(60 if kind == "channels" else 30, int(refresh_seconds - (self.clock() - datetime.fromisoformat(result["checked_at"]).timestamp()))))
        if kind == "market":
            ttl = min(ttl, *(max(0, int(300 - (self.clock() - datetime.fromisoformat(row["as_of"]).timestamp()))) for row in result["data"]["assets"]))
        cacheable = result["status"] == "fresh" and ttl > 0 and not (params or {}).get("query") and not (params or {}).get("before")
        headers = {"ETag": item["etag"], "Vary": "Accept-Encoding",
                   "Cache-Control": f"public, max-age={min(15, ttl)}, s-maxage={ttl}, must-revalidate" if cacheable else "no-store"}
        if result["status"] == "stale":
            headers["Retry-After"] = "60"
        tags = request.headers.get("if-none-match", "").split(",")
        if any(tag.strip().removeprefix("W/") == item["etag"].removeprefix("W/") for tag in tags):
            return Response(status_code=304, headers=headers)
        gzip_ok = False
        for encoding in request.headers.get("accept-encoding", "").lower().split(","):
            name, *options = encoding.strip().split(";")
            if name == "gzip":
                quality = next((number(option.strip()[2:]) for option in options if option.strip().startswith("q=")), 1)
                gzip_ok = quality is not None and quality > 0
        if gzip_ok:
            headers["Content-Encoding"] = "gzip"
        return Response(content=item["gzip"] if gzip_ok else item["body"], headers=headers, media_type="application/json")

    def _envelope(self, record, stale=False):
        data = record["data"]
        if record["kind"] == "market":
            # Revalidation cannot make an old provider price current.
            times = [datetime.fromisoformat(row["as_of"]).timestamp() for row in data["assets"]]
            stale = stale or any(self.clock() - value > 300 or value - self.clock() > 60 for value in times)
        return {"data": data, "status": "stale" if stale else "fresh",
                "source": "EquationNews", "source_url": "https://eqn.news/markets" if record["kind"] == "market" else "https://eqn.news/",
                "fetched_at": record["fetched_at"], "checked_at": datetime.fromtimestamp(record["checked_at"], timezone.utc).isoformat()}


def create_crypto_router(feed):
    router = APIRouter(prefix="/api/crypto", tags=["crypto"])

    def serve(request, kind, params=None):
        try:
            return feed.respond(request, kind, params)
        except FeedUnavailable as error:
            raise HTTPException(status_code=503, detail="加密数据暂时无法更新，请稍后重试",
                                headers={"Retry-After": str(error.retry_after), "Cache-Control": "no-store"}) from None

    @router.get("/market")
    def market(request: Request):
        return serve(request, "market")

    @router.get("/channels")
    def channels(request: Request):
        return serve(request, "channels", {"limit": 100})

    @router.get("/news")
    def news(request: Request, channel: str = "main", coin: str = "", query: str = Query(default="", max_length=80),
             before: str = Query(default="", max_length=100, pattern=r"^[0-9-]*$"), limit: int = Query(default=20, ge=1, le=50)):
        coin = coin.upper()
        if channel not in CHANNELS or coin not in {"", "BTC", "ETH"}:
            raise HTTPException(status_code=400, detail="Unsupported crypto filter")
        params = {"channel": channel, "limit": limit}
        params.update({key: value for key, value in {"coin": coin, "query": query.strip(), "before": before}.items() if value})
        return serve(request, "news", params)

    return router
