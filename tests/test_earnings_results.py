import unittest
from unittest.mock import patch
import tempfile
from pathlib import Path
from fastapi import FastAPI
from fastapi.testclient import TestClient
from datetime import datetime, timezone
from api.earnings_results import parse_company, merge_companies, public_snapshot, create_results_router, read_snapshot
from api.earnings_calendar import write_snapshot


class EarningsResultsTest(unittest.TestCase):
    def payload(self, rows):
        return {"status": {"rCode": 200}, "data": {"symbol": "avgo", "earningsSurpriseTable": {"rows": rows}}}

    def report(self, day="9/2/2026", eps=3.03, forecast="2.83"):
        return {"dateReported": day, "fiscalQtrEnd": "Jul 2026", "eps": eps,
                "consensusForecast": forecast, "percentageSurprise": "7.07"}

    def test_provider_scope_and_future_results_rejected(self):
        with self.assertRaises(ValueError):
            parse_company("MU", self.payload([]), "2026-12-06T10:00:00Z")
        with self.assertRaises(ValueError):
            parse_company("AVGO", self.payload([self.report("12/9/2026")]), "2026-12-06T10:00:00Z")

    def test_latest_four_and_missing_values(self):
        rows = [self.report(f"{month}/2/2026") for month in range(1, 7)]
        rows.append(self.report("7/2/2026", 0, "N/A"))
        company = parse_company("AVGO", self.payload(rows), "2026-12-06T10:00:00Z")
        self.assertEqual(len(company["reports"]), 4)
        self.assertEqual(company["reports"][0]["eps"], 0)
        self.assertIsNone(company["reports"][0]["consensus"])
        self.assertEqual(company["basis"], "provider-paired")

    def test_failed_refresh_retains_success_and_successful_empty_replaces(self):
        old = parse_company("AVGO", self.payload([self.report()]), "2026-12-05T10:00:00Z")
        failed = {"symbol":"AVGO", "status":"unavailable", "checkedAt":"2026-12-06T10:00:00Z"}
        merged = merge_companies({"companies":[old]}, [failed])
        self.assertEqual(merged["companies"][0]["reports"], old["reports"])
        self.assertEqual(merged["companies"][0]["status"], "stale")
        empty = parse_company("AVGO", self.payload([]), "2026-12-07T10:00:00Z")
        self.assertEqual(merge_companies(merged,[empty])["companies"][0]["reports"], [])

    def test_older_updates_ignored_and_public_staleness(self):
        old = parse_company("AVGO", self.payload([self.report()]), "2026-12-05T10:00:00Z")
        older = {"symbol":"AVGO", "status":"unavailable", "checkedAt":"2026-12-04T10:00:00Z"}
        merged = merge_companies({"companies":[old]},[older])
        self.assertEqual(merged["companies"][0], old)
        result = public_snapshot(merged, datetime(2026,12,8,tzinfo=timezone.utc))
        self.assertEqual(result["data"]["companies"][0]["status"], "stale")
        self.assertEqual(old["status"], "available")

    def test_storage_universe_is_bounded(self):
        updates = [{"symbol":f"S{i}","status":"available","reports":[],"checkedAt":"2026-12-06T10:00:00Z"} for i in range(210)]
        self.assertEqual(len(merge_companies({},updates)["companies"]),200)

    def test_unavailable_company_does_not_break_public_api_and_etag(self):
        failed = merge_companies({},[{"symbol":"BHP","status":"unavailable","checkedAt":"2026-12-06T10:00:00Z"}])
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "results.json"
            write_snapshot(path, failed)
            app = FastAPI()
            app.include_router(create_results_router())
            with patch("api.earnings_results.snapshot_path",return_value=path):
                client=TestClient(app)
                response=client.get("/api/market/earnings-results")
                self.assertEqual(response.status_code,200)
                self.assertEqual(response.json()["data"]["companies"][0]["status"],"unavailable")
                self.assertEqual(client.get("/api/market/earnings-results",headers={"If-None-Match":response.headers["etag"]}).status_code,304)

    def test_corrupt_report_is_rejected_before_rendering(self):
        company = parse_company("AVGO", self.payload([self.report()]), "2026-12-06T10:00:00Z")
        company["reports"][0]["eps"] = "not a number"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.json"
            write_snapshot(path, {"schemaVersion":1,"companies":[company]})
            self.assertEqual(read_snapshot(path), {"companies":[]})


if __name__ == "__main__":
    unittest.main()
