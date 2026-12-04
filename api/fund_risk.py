"""Read-only historical risk projection with its own cache; no fund/ETF writes."""
from datetime import datetime, timedelta, timezone
import json
import re
import threading
import time

import requests
from api.refresh_control import RefreshControl
from fastapi import APIRouter, HTTPException, Response

from api.wise_etf.normalizers import normalize_nav_points

PREFIX = "wiseticks:fund-risk:v1:"
TTL = 6 * 3600
NAV_RE = re.compile(r"\bData_ACWorthTrend\s*=\s*(\[[\s\S]*?\])\s*;")
CHINA = timezone(timedelta(hours=8))


def one_year_drawdown(points, now=None):
    """Maximum peak-to-trough fall in the trailing 365-day cumulative-NAV window.

    Include the last observation on/before the window boundary, as for our
    rolling-return baseline. Do not turn a short or sparse history into a year.
    """
    now = time.time() if now is None else now
    by_date = {}
    for point in normalize_nav_points(points):
        day = datetime.fromtimestamp(point.timestamp_ms / 1000, CHINA).date()
        if day > datetime.fromtimestamp(now, CHINA).date():
            raise ValueError("future NAV date")
        if day in by_date and by_date[day] != point.cumulative_nav:
            raise ValueError("conflicting NAV observations")
        by_date[day] = point.cumulative_nav
    days = sorted(by_date)
    if not days:
        raise ValueError("empty NAV history")
    end = days[-1]
    target = end - timedelta(days=365)
    baselines = [day for day in days if day <= target]
    if not baselines or (target - baselines[-1]).days > 14:
        return {"max_drawdown_1y": None, "as_of": str(end), "reason": "short_history"}
    start = baselines[-1]
    window = [day for day in days if day >= start]
    if len(window) < 160 or any((b - a).days > 31 for a, b in zip(window, window[1:])):
        return {"max_drawdown_1y": None, "as_of": str(end), "reason": "incomplete_history"}
    peak = by_date[start]
    drawdown = 0.0
    for day in window:
        value = by_date[day]
        peak = max(peak, value)
        drawdown = min(drawdown, (value / peak - 1) * 100)
    return {"max_drawdown_1y": round(drawdown, 2), "as_of": str(end),
            "window_start": str(start), "samples": len(window), "reason": None}


class FundRisk:
    def __init__(self, codes, read=lambda key: None, write=lambda *args: None,
                 fetch=requests.get, clock=time.time, acquire=lambda key:'local', release=lambda *args:None):
        self.codes = frozenset(codes)
        self.read, self.write, self.fetch, self.clock = read, write, fetch, clock
        self.refresh = RefreshControl(read, write, acquire, release, clock)
        self.memory = {}
        self.locks = {code: threading.Lock() for code in self.codes}
        self.slots = threading.BoundedSemaphore(2)

    def _result(self, entry, stale=False):
        data = entry["data"]
        old = (datetime.fromtimestamp(self.clock(), CHINA).date() -
               datetime.fromisoformat(data["as_of"]).date()).days > 7
        return {"data": data, "status": "stale" if stale or old else "available",
                "fetched_at": entry["fetched_at"], "source": "eastmoney_cumulative_nav",
                "caliber": "累计净值 · 最近365天 · 最大峰谷跌幅"}

    def get(self, code):
        if code not in self.codes:
            raise KeyError(code)
        with self.locks[code]:
            key = PREFIX + code
            cached = self.memory.get(code) or self.read(key)
            if cached and cached.get("retry_after", 0) > self.clock():
                return self._result(cached, stale=True)
            if cached and self.clock() - cached.get("fetched_at", 0) < TTL:
                self.memory[code] = cached
                return self._result(cached)
            token = self.refresh.start(key)
            if not token:
                if cached:
                    return self._result(cached, stale=True)
                raise ValueError('NAV history refreshing or cooling down')
            try:
                shared = self.read(key)
                if shared and 0 <= self.clock()-shared.get('fetched_at',0) < TTL:
                    self.memory[code] = shared
                    return self._result(shared)
                if not self.slots.acquire(timeout=1.5):
                    raise ValueError("risk provider busy")
                try:
                    response = self.fetch(f"https://fund.eastmoney.com/pingzhongdata/{code}.js",
                                          headers={"User-Agent": "Mozilla/5.0", "Referer": "https://fund.eastmoney.com/"},
                                          timeout=(2, 5))
                    response.raise_for_status()
                    if len(response.content) > 4_000_000:
                        raise ValueError("oversized NAV history")
                    match = NAV_RE.search(response.text)
                    if not match:
                        raise ValueError("NAV schema changed")
                    data = one_year_drawdown(json.loads(match[1]), self.clock())
                finally:
                    self.slots.release()
                data["code"] = code
                if cached and (data["as_of"] < cached["data"]["as_of"] or
                               (cached["data"]["max_drawdown_1y"] is not None and data["max_drawdown_1y"] is None)):
                    raise ValueError("NAV history regression")
                entry = {"data": data, "fetched_at": self.clock()}
                self.memory[code] = entry
                self.write(key, entry, 30 * 86400)
                return self._result(entry)
            except (requests.RequestException, ValueError, TypeError, KeyError, OverflowError):
                self.refresh.failed(key)
                if cached:
                    # Back off failed refreshes without changing the published date.
                    self.memory[code] = {**cached, "retry_after": self.clock() + 300}
                    return self._result(cached, stale=True)
                raise
            finally:
                self.refresh.finish(key, token)


def create_risk_router(service):
    router = APIRouter()

    @router.get("/api/risk/drawdown/{code}")
    def drawdown(code: str, response: Response):
        response.headers["Cache-Control"] = "public, max-age=300"
        try:
            return service.get(code)
        except KeyError:
            raise HTTPException(status_code=404, detail="Unknown product")
        except (requests.RequestException, ValueError, TypeError, OverflowError):
            raise HTTPException(status_code=503, detail="Historical NAV temporarily unavailable",
                                headers={"Retry-After": "300"})

    return router
