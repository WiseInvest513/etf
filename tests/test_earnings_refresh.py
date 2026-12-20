from datetime import date, datetime, timedelta, timezone
import json
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.earnings_calendar import create_earnings_router, parse_day
from api.earnings_results import parse_company
from api.earnings_refresh import (
    LOCK_KEY, SNAPSHOT_KEY, _calendar_targets, _result_targets, read_cloud_snapshot, run_cloud_tick,
)


NOW = datetime(2026, 12, 8, 22, tzinfo=timezone.utc)
DAY = "2026-12-08"
SYMBOL = "AVGO"


def calendar_payload(day):
    formatted = date.fromisoformat(day)
    return {"status": {"rCode": 200}, "data": {
        "asOf": f"{formatted:%a, %b} {formatted.day}, {formatted.year}",
        "rows": [{"symbol": SYMBOL, "name": "Broadcom", "time": "time-after-hours", "marketCap": "$100,000,000,000"}],
    }}


def results_payload(symbol, rows=None):
    return {"status": {"rCode": 200}, "data": {"symbol": symbol, "earningsSurpriseTable": {"rows": rows or []}}}


def report(day):
    return {"dateReported": day, "fiscalQtrEnd": "Oct 2026", "eps": 2.98,
            "consensusForecast": 2.73, "percentageSurprise": 9.16}


class FakeRedis:
    def __init__(self, data):
        self.storage = {SNAPSHOT_KEY: json.dumps(data)}
        self.commit_count = 0
        self.lease_expires = False

    def get(self, key):
        return self.storage.get(key)

    def set(self, key, value, *, nx, ex):
        if not nx or key != LOCK_KEY or ex < 60:
            raise AssertionError("An expiring exclusive lease must protect the job")
        if key in self.storage:
            return False
        self.storage[key] = value
        return True

    def eval(self, script, *, keys, args):
        key = keys[0]
        if len(keys) == 2 and self.lease_expires:
            self.storage[key] = "a different owner"
        if self.get(key) != args[0]:
            return 0
        if len(keys) == 2:
            self.storage[keys[1]] = args[1]
            self.commit_count += 1
        else:
            self.storage.pop(key, None)
        return 1

    def snapshot(self):
        return json.loads(self.storage[SNAPSHOT_KEY])


class EarningsRefreshTests(unittest.TestCase):
    def setUp(self):
        older = (NOW - timedelta(hours=8)).isoformat()
        self.old_day = parse_day(DAY, calendar_payload(DAY), older)
        self.old_results = parse_company(SYMBOL, results_payload(SYMBOL, [report("9/2/2026")]), older)
        self.record = {"schemaVersion": 1, "calendar": {"schemaVersion": 1, "coverage": [self.old_day]},
                       "results": {"schemaVersion": 1, "companies": [self.old_results]}}
        self.redis = FakeRedis(self.record)

    def test_event_session_prioritizes_results_and_stops_once_release_arrives(self):
        calendar, results = self.record["calendar"], self.record["results"]
        with patch("api.earnings_refresh.research_universe", return_value=[SYMBOL]):
            self.assertNotIn(SYMBOL, _result_targets(calendar, results, NOW - timedelta(hours=2)))
            self.assertIn(SYMBOL, _result_targets(calendar, results, NOW))
            results["companies"][0]["reports"][0]["released"] = DAY
            self.assertNotIn(SYMBOL, _result_targets(calendar, results, NOW))
        self.assertIn(DAY, _calendar_targets(calendar, NOW))

    def test_calendar_retry_prioritizes_missing_days_in_next_week_on_weekend(self):
        # Saturday evening in New York: the public calendar opens on Mon 12/21.
        now = datetime(2026, 12, 20, 3, 15, tzinfo=timezone.utc)
        checked = (now - timedelta(hours=2)).isoformat()
        success = (now - timedelta(hours=72)).isoformat()
        coverage = [
            {"date": day, "status": "stale", "checkedAt": checked, "lastSuccessAt": success}
            for day in ("2026-12-18", "2026-12-21", "2026-12-22")
        ] + [
            {"date": day, "status": "unavailable", "checkedAt": checked, "lastSuccessAt": None}
            for day in ("2026-12-23", "2026-12-24", "2026-12-25")
        ]
        targets = _calendar_targets({"coverage": coverage}, now)
        self.assertEqual(targets[:3], ["2026-12-23", "2026-12-24", "2026-12-25"])
        self.assertEqual(set(targets[3:]), {"2026-12-18", "2026-12-21", "2026-12-22"})

        sunday = now + timedelta(days=1)
        self.assertEqual(_calendar_targets({"coverage": coverage}, sunday)[:3],
                         ["2026-12-23", "2026-12-24", "2026-12-25"])

    def test_calendar_retry_keeps_current_week_and_urgent_dates_on_workday(self):
        now = datetime(2026, 12, 18, 19, 15, tzinfo=timezone.utc)
        checked = (now - timedelta(hours=2)).isoformat()
        success = (now - timedelta(hours=72)).isoformat()
        coverage = [
            {"date": day, "status": "stale", "checkedAt": checked, "lastSuccessAt": success}
            for day in ("2026-12-17", "2026-12-18", "2026-12-21")
        ] + [
            {"date": day, "status": "unavailable", "checkedAt": checked, "lastSuccessAt": None}
            for day in ("2026-12-14", "2026-12-15", "2026-12-16")
        ]
        targets = _calendar_targets({"coverage": coverage}, now)
        self.assertEqual(targets[0], "2026-12-18")
        self.assertEqual(targets[1:4], ["2026-12-16", "2026-12-15", "2026-12-14"])
        self.assertEqual(set(targets[4:]), {"2026-12-17", "2026-12-21"})

    def test_publish_fresh_validated_routes_and_cached_request(self):
        with patch("api.earnings_refresh.fetch_day", side_effect=calendar_payload) as dates, \
             patch("api.earnings_refresh.fetch_company", side_effect=lambda symbol: results_payload(symbol, [report("12/8/2026")])) as companies:
            result = run_cloud_tick(self.redis, NOW)
            self.assertEqual(dates.call_count, 6)
            self.assertEqual(companies.call_count, 10)
            self.assertEqual(result["status"], "updated")
            self.assertEqual(result["provider_requests"], 16)
            self.assertEqual(self.redis.commit_count, 1)
            self.assertNotIn(LOCK_KEY, self.redis.storage)
        app = FastAPI()
        app.include_router(create_earnings_router(lambda section: read_cloud_snapshot(
            lambda key: json.loads(self.redis.get(key)), section,
        )))
        client = TestClient(app)
        with patch("api.earnings_refresh.fetch_company") as fetch:
            response = client.get("/api/market/earnings-results")
            self.assertEqual(response.status_code, 200)
            latest = next(row for row in response.json()["data"]["companies"] if row["symbol"] == SYMBOL)
            self.assertEqual(latest["reports"][0]["released"], DAY)
            self.assertEqual(client.get("/api/market/earnings-results", headers={"If-None-Match": response.headers["etag"]}).status_code, 304)
            fetch.assert_not_called()

    def test_outage_keeps_verified_calendar_and_new_missing_days_work_on_read(self):
        with patch("api.earnings_refresh.fetch_day", side_effect=TimeoutError), \
             patch("api.earnings_refresh.fetch_company") as fetch:
            result = run_cloud_tick(self.redis, NOW)
            fetch.assert_not_called()
        self.assertEqual(result["status"], "degraded")
        self.assertEqual(result["calendar_attempts"], 4)
        stored = self.redis.snapshot()
        day = next(row for row in stored["calendar"]["coverage"] if row["date"] == DAY)
        self.assertEqual(day["status"], "stale")
        self.assertEqual(day["lastSuccessAt"], self.old_day["lastSuccessAt"])
        self.assertEqual(stored["results"], self.record["results"])
        app = FastAPI()
        app.include_router(create_earnings_router(stored.get))
        response = TestClient(app).get("/api/market/earnings-calendar")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(any(row["status"] == "unavailable" and row["lastSuccessAt"] is None
                            for row in response.json()["data"]["coverage"]))

    def test_empty_reply_cannot_erase_last_report(self):
        with patch("api.earnings_refresh._calendar_targets", return_value=[]), \
             patch("api.earnings_refresh._result_targets", return_value=[SYMBOL]), \
             patch("api.earnings_refresh.fetch_company", return_value=results_payload(SYMBOL)):
            result = run_cloud_tick(self.redis, NOW)
        self.assertEqual(result["status"], "degraded")
        saved = self.redis.snapshot()["results"]["companies"][0]
        self.assertEqual(saved["reports"], self.old_results["reports"])
        self.assertEqual(saved["lastSuccessAt"], self.old_results["lastSuccessAt"])

    def test_expired_lease_cannot_commit_or_release_another_worker(self):
        self.redis.lease_expires = True
        with patch("api.earnings_refresh.fetch_day", side_effect=calendar_payload), \
             patch("api.earnings_refresh._result_targets", return_value=[]):
            with self.assertRaisesRegex(RuntimeError, "lease expired"):
                run_cloud_tick(self.redis, NOW)
        self.assertEqual(self.redis.snapshot(), self.record)
        self.assertEqual(self.redis.get(LOCK_KEY), "a different owner")
        with patch("api.earnings_refresh.fetch_day") as fetch:
            self.assertEqual(run_cloud_tick(self.redis, NOW)["status"], "busy")
            fetch.assert_not_called()


if __name__ == "__main__":
    unittest.main()
