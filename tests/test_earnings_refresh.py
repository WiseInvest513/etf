from datetime import date, datetime, timedelta, timezone
from http.client import IncompleteRead
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.earnings_calendar import create_earnings_router, parse_day
from api.earnings_results import parse_company
from api.earnings_refresh import (
    LOCK_KEY, SNAPSHOT_KEY, RECOVERY_TIMEOUT, TIMEOUT, _calendar_targets,
    _result_targets, calendar_due, read_cloud_snapshot, run_cloud_tick,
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
             patch("api.earnings_refresh.fetch_company", side_effect=TimeoutError) as fetch:
            result = run_cloud_tick(self.redis, NOW)
            fetch.assert_called_once_with(SYMBOL)
        self.assertEqual(result["status"], "degraded")
        self.assertEqual(result["calendar_attempts"], 3)
        self.assertEqual(result["provider_requests"], 4)
        stored = self.redis.snapshot()
        day = next(row for row in stored["calendar"]["coverage"] if row["date"] == DAY)
        self.assertEqual(day["status"], "stale")
        self.assertEqual(day["lastSuccessAt"], self.old_day["lastSuccessAt"])
        saved = stored["results"]["companies"][0]
        self.assertEqual(saved["reports"], self.old_results["reports"])
        self.assertEqual(saved["lastSuccessAt"], self.old_results["lastSuccessAt"])
        app = FastAPI()
        app.include_router(create_earnings_router(stored.get))
        with patch("api.earnings_calendar.datetime", wraps=datetime) as clock, \
             patch("api.earnings_calendar._local_file", return_value={"coverage": []}):
            clock.now.return_value = NOW
            response = TestClient(app).get("/api/market/earnings-calendar")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(any(row["status"] == "unavailable" and row["lastSuccessAt"] is None
                            for row in response.json()["data"]["coverage"]))

    def test_calendar_outage_does_not_starve_results_and_recovery_restores_normal_batch(self):
        with patch("api.earnings_refresh.fetch_day", side_effect=URLError(TimeoutError("timeout"))), \
             patch("api.earnings_refresh.fetch_company", return_value=results_payload(SYMBOL, [report("12/8/2026")])):
            first = run_cloud_tick(self.redis, NOW)
        self.assertEqual((first["status"], first["calendar_errors"]), ("partial", {"TimeoutError": 3}))
        self.assertEqual(first["provider_requests"], 4)
        self.assertEqual(self.redis.snapshot()["results"]["companies"][0]["reports"][0]["released"], DAY)
        with patch("api.earnings_refresh.fetch_day", side_effect=lambda key, **kw: calendar_payload(key)) as fetch, \
             patch("api.earnings_refresh.fetch_company", side_effect=IncompleteRead(b"partial")):
            second = run_cloud_tick(self.redis, NOW+timedelta(hours=1))
            self.assertTrue(second["recovery"])
            self.assertEqual(second["results_errors"], {"IncompleteRead": 1})
            self.assertEqual(second["provider_requests"], 3)
            self.assertTrue(all(call.kwargs["timeout"] == RECOVERY_TIMEOUT for call in fetch.call_args_list))
            self.assertLessEqual(2 * RECOVERY_TIMEOUT + TIMEOUT, 4 * TIMEOUT)
            third = run_cloud_tick(self.redis, NOW+timedelta(hours=2))
            self.assertFalse(third["recovery"])
            self.assertEqual(third["calendar_attempts"], 6)
            self.assertLessEqual(third["provider_requests"], 16)

    def test_sustained_outage_rotates_dates_across_the_new_year_without_immediate_retries(self):
        start = datetime(2026, 12, 27, 5, 15, tzinfo=timezone.utc)
        attempts = {}
        with patch("api.earnings_refresh.fetch_day", side_effect=TimeoutError) as fetch, \
             patch("api.earnings_refresh.fetch_company", side_effect=TimeoutError):
            for hour in range(36):
                now = start + timedelta(hours=hour)
                fetch.reset_mock()
                tick = run_cloud_tick(self.redis, now)
                self.assertLessEqual(tick["provider_requests"], 3 if hour else 4)
                self.assertEqual(tick["results_attempts"], 1)
                for call in fetch.call_args_list:
                    key = call.args[0]
                    self.assertLess(date.fromisoformat(key).weekday(), 5)
                    self.assertNotIn(key, attempts.get(hour, []))
                    attempts.setdefault(hour, []).append(key)
        visited = {day for batch in attempts.values() for day in batch}
        self.assertTrue({"2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
                         "2027-01-08", "2027-01-15", "2027-01-29"} <= visited)
        self.assertEqual(self.redis.commit_count, 36)

    def test_backoff_is_bounded_and_success_resets_the_counter(self):
        day = date.fromisoformat(DAY)
        for failures, wait in [(1, 1), (2, 2), (3, 4), (4, 6), (6, 6)]:
            failed = {"status": "stale", "checkedAt": NOW.isoformat(), "failureCount": failures}
            self.assertFalse(calendar_due(day, failed, NOW+timedelta(hours=wait, seconds=-1)))
            self.assertTrue(calendar_due(day, failed, NOW+timedelta(hours=wait)))
        self.assertFalse(calendar_due(day+timedelta(days=30), failed, NOW+timedelta(hours=23)))
        self.assertTrue(calendar_due(day+timedelta(days=30), failed, NOW+timedelta(hours=24)))
        with patch("api.earnings_refresh.fetch_day", side_effect=TimeoutError), \
             patch("api.earnings_refresh._result_targets", return_value=[]):
            run_cloud_tick(self.redis, NOW)
        with patch("api.earnings_refresh.fetch_day", side_effect=lambda key, **kw: calendar_payload(key)), \
             patch("api.earnings_refresh._result_targets", return_value=[]):
            run_cloud_tick(self.redis, NOW+timedelta(hours=1))
        saved = next(d for d in self.redis.snapshot()["calendar"]["coverage"] if d["date"] == DAY)
        self.assertEqual(saved["status"], "available")
        self.assertNotIn("failureCount", saved)

    def test_provider_denial_is_not_retried_or_used_as_a_reason_to_query_another_endpoint(self):
        for status in [401, 403, 429]:
            error = HTTPError("https://api.nasdaq.com/", status, "denied", None, None)
            with patch("api.earnings_refresh.fetch_day", side_effect=error), \
                 patch("api.earnings_refresh.fetch_company") as fetch:
                result = run_cloud_tick(FakeRedis(self.record), NOW)
            self.assertEqual(result["calendar_errors"], {f"HTTP_{status}": 3})
            self.assertEqual(result["provider_requests"], 3)
            fetch.assert_not_called()

    def test_no_new_batch_after_budget_deadline_and_no_fake_attempts(self):
        with patch("api.earnings_refresh.time") as clock, \
             patch("api.earnings_refresh.fetch_day", side_effect=calendar_payload), \
             patch("api.earnings_refresh.fetch_company") as fetch:
            clock.monotonic.side_effect = [10, 10, 39, 40]
            result = run_cloud_tick(self.redis, NOW)
        fetch.assert_not_called()
        self.assertEqual(result["provider_requests"], 3)
        self.assertEqual(len(self.redis.snapshot()["calendar"]["coverage"]), 3)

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
