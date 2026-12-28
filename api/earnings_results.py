"""Small, read-only public earnings results snapshot; no provider calls on reads."""
from datetime import date, datetime, timezone
from functools import lru_cache
import hashlib
import json
import math
import os
from pathlib import Path
import re
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request, Response

DEFAULT_PATH = Path(__file__).parent / "data" / "earnings-results.json"
MAX_BYTES = 500_000
MAX_COMPANIES = 200


def snapshot_path():
    return Path(os.environ.get("EARNINGS_RESULTS_FILE", DEFAULT_PATH))


def number(value):
    try:
        result = float(str(value).replace(",", "").replace("$", "").replace("%", ""))
        return result if math.isfinite(result) else None
    except (TypeError, ValueError):
        return None


def parse_company(symbol, payload, checked_at):
    data = payload.get("data") or {}
    table = data.get("earningsSurpriseTable") or {}
    if (payload.get("status") or {}).get("rCode") != 200 or str(data.get("symbol", "")).upper() != symbol:
        raise ValueError("invalid_provider_scope")
    if not isinstance(table.get("rows"), list) or len(table["rows"]) > 40:
        raise ValueError("unavailable_results")
    provider_today = datetime.fromisoformat(checked_at.replace("Z", "+00:00")).astimezone(ZoneInfo("America/New_York")).date().isoformat()
    rows = {}
    for row in table["rows"]:
        released = datetime.strptime(row["dateReported"], "%m/%d/%Y").date().isoformat()
        if released > provider_today:
            raise ValueError("future_result")
        period = str(row.get("fiscalQtrEnd") or "").strip()
        if not period:
            raise ValueError("missing_period")
        rows[(released, period)] = {
            "released": released, "periodEnd": period[:40],
            "eps": number(row.get("eps")), "consensus": number(row.get("consensusForecast")),
            "surprisePct": number(row.get("percentageSurprise")),
        }
    return {"symbol": symbol, "status": "available", "checkedAt": checked_at,
            "lastSuccessAt": checked_at, "source": "Nasdaq", "basis": "provider-paired",
            "url": f"https://www.nasdaq.com/market-activity/stocks/{symbol.lower()}/earnings",
            "reports": sorted(rows.values(), key=lambda r: r["released"], reverse=True)[:4]}


def merge_companies(old, updates):
    companies = {c["symbol"]: c for c in old.get("companies", [])}
    for update in updates:
        prior = companies.get(update["symbol"], {})
        if prior.get("checkedAt", "") > update.get("checkedAt", ""):
            continue
        companies[update["symbol"]] = update if update["status"] == "available" else {
            **prior, **update, "reports": prior.get("reports", []),
            "lastSuccessAt": prior.get("lastSuccessAt"),
            "status": "stale" if prior.get("lastSuccessAt") else "unavailable"}
    # Bound storage even if an operator expands the collection universe.
    retained = sorted(companies.values(), key=lambda c: c.get("lastSuccessAt") or "", reverse=True)[:MAX_COMPANIES]
    return {"schemaVersion": 1, "companies": sorted(retained, key=lambda c: c["symbol"])}


def valid_snapshot(value):
    try:
        if value.get("schemaVersion") != 1 or not isinstance(value.get("companies"), list) or len(value["companies"]) > MAX_COMPANIES:
            return False
        for company in value["companies"]:
            if not re.fullmatch(r"[A-Z0-9][A-Z0-9.^/-]{0,14}", company["symbol"]) or not isinstance(company.get("reports"), list) or len(company["reports"]) > 4:
                return False
            for report in company["reports"]:
                date.fromisoformat(report["released"])
                if not isinstance(report["periodEnd"], str):
                    return False
                for field in ("eps", "consensus", "surprisePct"):
                    item = report.get(field)
                    if item is not None and (isinstance(item, bool) or not isinstance(item, (int, float)) or not math.isfinite(item)):
                        return False
        return True
    except (ValueError, TypeError, KeyError, AttributeError):
        return False


def read_snapshot(path=None):
    try:
        path = Path(path or snapshot_path())
        if path.stat().st_size <= MAX_BYTES:
            value = json.loads(path.read_text())
            if valid_snapshot(value):
                return value
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        pass
    return {"companies": []}


def public_snapshot(value, now=None):
    now = now or datetime.now(timezone.utc)
    companies = []
    for original in value.get("companies", []):
        company = dict(original)
        try:
            age = (now - datetime.fromisoformat(company["lastSuccessAt"].replace("Z", "+00:00"))).total_seconds()
            if age < -300 or age > 48 * 3600:
                company["status"] = "stale"
        except (ValueError, TypeError, KeyError, AttributeError):
            company["status"] = "unavailable"
        companies.append(company)
    reports = [company for company in companies if company["reports"]]
    status = "available" if any(company["status"] == "available" for company in reports) else "stale" if reports else "unavailable"
    return {"status": status,
            "data": {"companies": companies, "provider": "Nasdaq"}}


@lru_cache(maxsize=2)
def _cached(path, mtime):
    return read_snapshot(path)


def create_results_router(read_cloud=None, read_standby=None):
    from api import earnings_standby
    router = APIRouter()

    @router.get("/api/market/earnings-results")
    def results(request: Request):
        value = read_cloud("results") if read_cloud else None
        if not valid_snapshot(value):
            path = snapshot_path()
            try:
                value = _cached(str(path), path.stat().st_mtime_ns)
            except OSError:
                value = {"companies": []}
        now = datetime.now(timezone.utc)
        output = public_snapshot(value, now)
        standby = earnings_standby.read("results", now, read_standby)
        earnings_standby.overlay(output, "results", standby, now)
        body = json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        etag = '"' + hashlib.sha256(body.encode()).hexdigest()[:24] + '"'
        headers = {"Cache-Control": "public, max-age=900", "ETag": etag}
        return Response(content=None if request.headers.get("if-none-match") == etag else body,
                        status_code=304 if request.headers.get("if-none-match") == etag else 200,
                        media_type="application/json", headers=headers)

    return router
