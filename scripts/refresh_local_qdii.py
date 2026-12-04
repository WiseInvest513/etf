#!/usr/bin/env python3
"""Refresh an isolated local QDII file without invoking cron or writing Redis.

Run with --watch to keep the 5555 preview current. Only disclosed portfolios
and provider-dated quotes are used; incomplete estimates remain partial.
"""
import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["WISEETF_SKIP_LEGACY_DB_INIT"]="1"
import api.index as api
from api.stock_quote_storage import LocalStockQuoteStore


def refresh(output, stock_store=None):
    previous = {}
    try:
        previous = json.loads(output.read_text()).get("holdings") or {}
    except (OSError, ValueError):
        pass
    portfolios = dict(previous.get("portfolios") or {})
    today = datetime.now(timezone.utc).date().isoformat()
    if not str(previous.get("updated_at") or "").startswith(today):
        with ThreadPoolExecutor(max_workers=6) as executor:
            results = list(executor.map(api._qdii_verified_latest_portfolio, api.QDII_V3_MASTER_CODES))
        for code, portfolio in zip(api.QDII_V3_MASTER_CODES, results):
            if portfolio and portfolio["report_date"] >= portfolios.get(code, {}).get("report_date", ""):
                portfolios[code] = portfolio
    if not portfolios:
        raise RuntimeError("No verified local holdings; existing snapshot retained")
    holdings = {"schema_version":"3", "status":"fresh" if len(portfolios)==len(api.QDII_V3_MASTER_CODES) else "partial", "updated_at":datetime.now(timezone.utc).isoformat(timespec="seconds"), "portfolios":portfolios}
    symbols = {api.canonicalize_symbol(row.get("symbol"),row.get("market_id")) for portfolio in portfolios.values() for row in portfolio.get("holdings", [])}
    symbols.discard("")
    fx_pairs = {api.fx_pair_for_currency(api.currency_for_symbol(symbol)) for symbol in symbols}
    requested = sorted(symbols | (fx_pairs - {None}))
    quotes = api._yf_batch_quote_rows(requested,deadline=time.monotonic()+40)
    archive_result = None
    if stock_store is not None:
        # Reuse this exact response before valuation quality gates. A missing
        # fund/FX input must not erase an otherwise usable stock observation.
        try:
            archive_result = stock_store.ingest({"quotes":quotes})
        except Exception as exc:
            archive_result = {"status":"failed", "error":type(exc).__name__}
            print(f"Local stock archive failed; QDII refresh continues: {exc}",file=sys.stderr,flush=True)
    snapshot = api._qdii_v3_snapshot_from_quotes(quotes,holdings,"local-"+uuid4().hex)
    if not any(row.get("valuation") is not None for row in snapshot["funds"]):
        raise RuntimeError("No usable provider-dated estimates; existing snapshot retained")
    output.parent.mkdir(parents=True,exist_ok=True)
    temporary = output.with_suffix(".tmp")
    # Persist the original normalized prices once. Stock pages and valuations
    # share this collection; no extra provider calls or separate watch loop.
    quote_payload = {"schema_version":"3", "updated_at":snapshot["updated_at"], "quotes":quotes}
    temporary.write_text(json.dumps({"holdings":holdings,"valuations":snapshot,"quotes":quote_payload},ensure_ascii=False))
    os.replace(temporary,output)
    print(json.dumps({"status":snapshot["status"],"updated_at":snapshot["updated_at"],"market_as_of":snapshot["market_as_of"],"quote_coverage":snapshot["fresh_quote_coverage"],"fund_coverage":snapshot["fund_coverage"],"portfolio_count":len(portfolios),"output":str(output),"stock_archive":archive_result},ensure_ascii=False),flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output",type=Path,default=ROOT/"_work"/"local-qdii-snapshot.json")
    parser.add_argument("--watch",action="store_true")
    parser.add_argument("--archive-dir",type=Path,help="Opt-in isolated stock archive; reuses fetched quotes without extra requests")
    args=parser.parse_args()
    if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or api.is_production():
        parser.error("Local refresh is disabled in deployed environments")
    if args.archive_dir and (args.archive_dir.resolve()==args.output.resolve() or args.archive_dir.resolve() in args.output.resolve().parents):
        parser.error("Stock archive must be separate from the QDII snapshot")
    stock_store = LocalStockQuoteStore(args.archive_dir) if args.archive_dir else None
    # Crumb helpers may attempt cache writes on a miss; block every writer for
    # this process, including those helpers. Read-only caches may be reused.
    with patch.object(api,"_cache_set",return_value=False), patch.object(api,"_lkg_set",return_value=False), patch.object(api,"_cache_delete",return_value=False), patch.object(api,"_publish_cache",return_value=False):
        while True:
            try:
                refresh(args.output, stock_store=stock_store)
            except Exception as exc:
                print(f"Local QDII refresh failed; previous dated data retained: {exc}",file=sys.stderr,flush=True)
                if not args.watch:
                    return 1
            if not args.watch:
                return 0
            time.sleep(300)


if __name__=="__main__":
    raise SystemExit(main())
