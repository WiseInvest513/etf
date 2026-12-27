"""The calendar must survive outages without inventing empty or confirmed days."""
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from api.earnings_calendar import (
    MissingCalendarRows, create_earnings_router, merge_days, parse_day, public_snapshot,
    read_snapshot, valid_snapshot, with_bundled_days, write_snapshot,
)
from scripts.refresh_earnings_calendar import due, refresh

AT = "2026-12-06T00:00:00+00:00"
DAY = "2026-12-08"
NOW = datetime(2026, 12, 6, tzinfo=timezone.utc)


def source(rows=None):
    return {"status": {"rCode": 200}, "data": {"asOf": "Tue, Dec 8, 2026", "rows": rows if rows is not None else [
        {"symbol": "EXAMPLE", "name": "Test fixture", "time": "time-after-hours", "marketCap": "$12,000,000,000"}]}}


class CalendarTests(unittest.TestCase):
    def test_day_is_not_an_official_confirmation(self):
        event = parse_day(DAY, source(), AT)["events"][0]
        self.assertEqual((event["session"], event["confirmation"]), ("after", "estimated"))
        self.assertEqual(event["marketCap"], 12e9)
        self.assertNotIn("releaseAt", event)

    def test_wrong_date_and_malformed_rows_cannot_erase_success(self):
        for payload in [source([None]), source([{}]), {"data": None}, source()]:
            with self.assertRaises(ValueError):
                parse_day("2026-12-09", payload, AT)
        old = {"coverage": [parse_day(DAY, source(), AT)]}
        failed = {"date": DAY, "status": "unavailable", "checkedAt": "2026-12-06T01:00:00+00:00"}
        result = merge_days(old, [failed], NOW.date())["coverage"][0]
        self.assertEqual(result["status"], "stale")
        self.assertEqual(result["lastSuccessAt"], AT)
        self.assertEqual(len(result["events"]), 1)

    def test_empty_success_replaces_old_rows_and_old_update_is_ignored(self):
        old = {"coverage": [parse_day(DAY, source(), AT)]}
        empty = parse_day(DAY, source([]), "2026-12-06T01:00:00+00:00")
        result = merge_days(old, [empty], NOW.date())
        self.assertEqual(result["coverage"][0]["events"], [])
        self.assertEqual(merge_days(result, old["coverage"], NOW.date()), result)

    def test_null_rows_message_or_invalid_scope_never_confirm_an_empty_day(self):
        day = "2027-01-01"
        at = "2026-12-27T05:27:40+00:00"
        payload = {"data": {"asOf": "Fri, Jan 1, 2027", "headers": None, "rows": None},
                   "message": None, "status": {"rCode": 200, "bCodeMessage": None, "developerMessage": None}}
        with self.assertRaises(MissingCalendarRows):
            parse_day(day, payload, at)
        missing = {"date": day, "status": "unavailable", "checkedAt": at, "errorCode": "MissingCalendarRows"}
        now = datetime.fromisoformat(at)
        view = public_snapshot(merge_days({}, [missing], now.date()), now)
        row = view["data"]["coverage"][0]
        self.assertEqual((view["status"], row["marketHoliday"]), ("unavailable", "元旦休市"))
        self.assertIsNone(row["lastSuccessAt"])
        self.assertNotIn("failureCount", row)
        for bad in [source([{}]), source([None]), source() | {"message": "unavailable"},
                    source([]) | {"status": {"rCode": 200, "bCodeMessage": ["error"]}},
                    source([]) | {"data": {"asOf": "Wed, Dec 9, 2026", "rows": []}},
                    source([{"name": "A", "symbol": "one"}, {"name": "B", "symbol": "ONE"}])]:
            with self.assertRaises(ValueError):
                parse_day(DAY, bad, AT)
        self.assertEqual(parse_day(day, {**payload, "data": {**payload["data"], "rows": []}}, at)["events"], [])

    def test_newer_bundled_observation_survives_failure_without_mutating_cloud(self):
        old = parse_day(DAY, source([]), "2026-12-05T00:00:00Z")
        fresh = parse_day(DAY, source(), AT)
        failure = {"date": DAY, "status": "unavailable", "errorCode": "TimeoutError",
                   "checkedAt": "2026-12-06T02:00:00+00:00"}
        cloud = merge_days({"coverage": [old]}, [failure], NOW.date())
        bundle = {"coverage": [fresh]}
        view = with_bundled_days(cloud, bundle, NOW)
        self.assertTrue(view["coverage"][0]["isBundled"])
        self.assertEqual(view["coverage"][0]["status"], "available")
        now = datetime.fromisoformat(failure["checkedAt"])
        [saved] = with_bundled_days(cloud, bundle, now)["coverage"]
        self.assertEqual((saved["status"], saved["lastSuccessAt"], saved["checkedAt"]),
                         ("stale", AT, failure["checkedAt"]))
        self.assertEqual(saved["events"], fresh["events"])
        self.assertEqual(cloud["coverage"][0]["events"], [])
        self.assertNotIn("isBundled", fresh)
        empty = parse_day(DAY, source([]), "2026-12-06T03:00:00+00:00")
        future = with_bundled_days({"coverage": [fresh]}, {"coverage": [empty]}, now)
        self.assertEqual(future["coverage"], [fresh])
        recovered = with_bundled_days({"coverage": [empty]}, bundle, datetime.fromisoformat(empty["checkedAt"]))
        self.assertEqual(recovered["coverage"], [empty])
        empty_relay = {**empty, "isFallback": True, "provider": "relay", "sourceUrl": "https://example.org"}
        view = public_snapshot({"coverage": [saved]}, datetime.fromisoformat(empty["checkedAt"]),
                               {"coverage": [empty_relay]})
        self.assertEqual(view["data"]["coverage"][0]["events"], fresh["events"])
        self.assertNotIn("fallbackDates", view["data"])

    def test_same_instant_offsets_and_corrupt_files_do_not_regress_observations(self):
        original = parse_day(DAY, source(), "2026-12-06T08:00:00+08:00")
        newer = parse_day(DAY, source([]), "2026-12-06T01:00:00Z")
        updated = merge_days({"coverage": [original]}, [newer], NOW.date())
        self.assertEqual(updated["coverage"][0]["events"], [])
        self.assertEqual(merge_days(updated, [original], NOW.date()), updated)
        self.assertFalse(valid_snapshot({"schemaVersion": 1, "coverage": [original, original]}))
        self.assertFalse(valid_snapshot({"schemaVersion": 1, "coverage": [{**original, "events": [None]}]}))

    def test_read_route_uses_more_recent_bundled_data_and_keeps_cloud_time_separate(self):
        today = date(2026, 12, 8)
        now = datetime(2026, 12, 8, 13, tzinfo=timezone.utc)
        old = parse_day(DAY, source([]), AT)
        new = parse_day(DAY, source(), "2026-12-08T12:00:00Z")
        cloud = merge_days({}, [old], today)
        app = FastAPI()
        app.include_router(create_earnings_router(lambda section: cloud))
        with tempfile.TemporaryDirectory() as directory, patch("urllib.request.urlopen") as upstream, \
                patch("api.earnings_calendar.datetime", wraps=datetime) as clock, \
                patch("api.earnings_calendar.snapshot_path", return_value=Path(directory)/"calendar.json"):
            clock.now.return_value = now
            write_snapshot(Path(directory)/"calendar.json", merge_days({}, [new], today))
            client = TestClient(app)
            response = client.get("/api/market/earnings-calendar")
            data = response.json()["data"]
            self.assertEqual(data["bundledDates"], [DAY])
            self.assertEqual(data["cloudUpdatedAt"], AT)
            self.assertEqual(data["updatedAt"], new["lastSuccessAt"])
            self.assertEqual(data["coverage"][0]["events"], new["events"])
            headers = {"If-None-Match": response.headers["etag"]}
            self.assertEqual(client.get("/api/market/earnings-calendar", headers=headers).status_code, 304)
            cloud["coverage"] = [parse_day(DAY, source([]), now.isoformat())]
            refreshed = client.get("/api/market/earnings-calendar", headers=headers)
            self.assertEqual(refreshed.status_code, 200)
            self.assertEqual(refreshed.json()["data"]["coverage"][0]["events"], [])
            self.assertNotIn("bundledDates", refreshed.json()["data"])
            upstream.assert_not_called()

    def test_material_revision_survives_unchanged_refreshes_and_failures(self):
        second = "2026-12-06T01:00:00+00:00"
        third = "2026-12-06T02:00:00+00:00"
        fourth = "2026-12-06T03:00:00+00:00"
        original = parse_day(DAY, source(), AT)
        first = merge_days({}, [original], NOW.date())
        self.assertEqual(first["coverage"][0]["materialUpdatedAt"], AT)

        unchanged = parse_day(DAY, source(), second)
        latest = merge_days(first, [unchanged], NOW.date())
        self.assertEqual(latest["coverage"][0]["lastSuccessAt"], second)
        self.assertEqual(latest["coverage"][0]["materialUpdatedAt"], AT)

        changed = parse_day(DAY, source([{"symbol": "EXAMPLE", "name": "Test fixture", "time": "time-pre-market"}]), third)
        latest = merge_days(latest, [changed], NOW.date())
        self.assertEqual(latest["coverage"][0]["materialUpdatedAt"], third)
        failed = {"date": DAY, "status": "unavailable", "checkedAt": fourth}
        latest = merge_days(latest, [failed], NOW.date())
        self.assertEqual(latest["coverage"][0]["materialUpdatedAt"], third)
        self.assertEqual(public_snapshot(latest, NOW)["data"]["coverage"][0]["materialUpdatedAt"], third)

    def test_legacy_revision_and_market_cap_only_changes(self):
        second = "2026-12-06T01:00:00+00:00"
        third = "2026-12-06T02:00:00+00:00"
        rows = [{"symbol": "EXAMPLE", "name": "Example", "marketCap": "$100"},
                {"symbol": "EXAMPLE2", "name": "Example 2", "marketCap": "$50"}]
        legacy = {"coverage": [parse_day(DAY, source(rows), AT)]}
        rows[0]["marketCap"] = "$110"
        unchanged = parse_day(DAY, source(list(reversed(rows))), second)
        latest = merge_days(legacy, [unchanged], NOW.date())
        self.assertNotIn("materialUpdatedAt", latest["coverage"][0])

        rows[1]["marketCap"] = "$120"
        rank_changed = parse_day(DAY, source(rows), third)
        latest = merge_days(latest, [rank_changed], NOW.date())
        self.assertEqual(latest["coverage"][0]["materialUpdatedAt"], third)

    def test_empty_success_records_material_change(self):
        old = {"coverage": [parse_day(DAY, source(), AT)]}
        empty = parse_day(DAY, source([]), "2026-12-06T01:00:00+00:00")
        latest = merge_days(old, [empty], NOW.date())
        self.assertEqual(latest["coverage"][0]["materialUpdatedAt"], empty["lastSuccessAt"])
        self.assertEqual(latest["coverage"][0]["events"], [])

    def test_retention_and_staleness(self):
        old = {"coverage": [parse_day(DAY, source(), AT)]}
        self.assertEqual(public_snapshot(old, NOW)["status"], "available")
        late = datetime(2026, 12, 8, tzinfo=timezone.utc)
        self.assertEqual(public_snapshot(old, late)["data"]["coverage"][0]["status"], "stale")
        self.assertEqual(merge_days(old, [], date(2027, 1, 1))["coverage"], [])
        self.assertEqual(public_snapshot({"coverage": [{"date": DAY, "events": []}]}, NOW)["status"], "unavailable")

    def test_temporary_backup_does_not_claim_an_original_success(self):
        observed = "2026-12-08T00:00:00+00:00"
        now = datetime(2026, 12, 8, 1, tzinfo=timezone.utc)
        original = parse_day(DAY, source(), AT)
        original.update(status="stale", checkedAt=observed, errorCode="TimeoutError")
        backup_event = {**original["events"][0], "symbol": "BACKUP", "source": "Nasdaq relay",
                        "url": "https://example.org/calendar"}
        backup = {"coverage": [{"date": DAY, "status": "available", "checkedAt": observed,
                   "lastSuccessAt": observed, "isFallback": True, "provider": "Nasdaq relay",
                   "sourceUrl": "https://example.org/calendar", "events": [backup_event]}]}
        result = public_snapshot({"coverage": [original]}, now, backup)
        day = result["data"]["coverage"][0]
        self.assertEqual(result["status"], "stale")
        self.assertEqual(result["data"]["updatedAt"], AT)
        self.assertEqual(result["data"]["fallbackDates"], [DAY])
        self.assertEqual(day["lastSuccessAt"], AT)
        self.assertEqual(day["checkedAt"], observed)
        self.assertEqual(day["fallbackAsOf"], observed)
        self.assertTrue(day["isFallback"])
        self.assertEqual(day["events"], [backup_event])
        self.assertEqual(original["events"][0]["symbol"], "EXAMPLE")

        unavailable = public_snapshot({"coverage": []}, now, backup)
        self.assertEqual(unavailable["status"], "unavailable")
        self.assertIsNone(unavailable["data"]["updatedAt"])
        self.assertIsNone(unavailable["data"]["coverage"][0]["lastSuccessAt"])
        self.assertTrue(unavailable["data"]["coverage"][0]["isFallback"])

        recovered_at = "2026-12-08T01:00:00+00:00"
        recovered = parse_day(DAY, source([]), recovered_at)
        for checked in (now, now + timedelta(days=2)):
            fresh = public_snapshot({"coverage": [recovered]}, checked, backup)
            self.assertNotIn("fallbackDates", fresh["data"])
            self.assertEqual(fresh["data"]["coverage"][0]["events"], [])
            self.assertEqual(fresh["data"]["updatedAt"], recovered_at)

    def test_backup_file_is_applied_to_cloud_calendar_without_upstream_calls(self):
        from api import earnings_calendar as calendar_module
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "backup.json"
            backup_stamp = datetime.now(timezone.utc).isoformat()
            today = datetime.now(timezone.utc).date().isoformat()
            event = {"date": today, "symbol": "BACKUP", "confirmation": "estimated",
                     "source": "Nasdaq relay", "url": "https://example.org/calendar"}
            write_snapshot(path, {"schemaVersion": 1, "coverage": [
                {"date": today, "status": "available", "lastSuccessAt": backup_stamp,
                 "isFallback": True, "provider": "Nasdaq relay", "sourceUrl": "https://example.org/calendar",
                 "events": [event]}]})
            cloud = {"schemaVersion": 1, "coverage": [{"date": today, "status": "unavailable",
                     "lastSuccessAt": None, "events": []}]}
            app = FastAPI(); app.include_router(create_earnings_router(lambda key: cloud if key == "calendar" else None))
            with patch.object(calendar_module, "BACKUP_PATH", path), patch("urllib.request.urlopen") as upstream, \
                    patch.object(calendar_module, "snapshot_path", return_value=Path(directory) / "absent.json"):
                response = TestClient(app).get("/api/market/earnings-calendar")
                self.assertEqual(response.status_code, 200)
                day = response.json()["data"]["coverage"][0]
                self.assertEqual(day["events"], [event])
                self.assertTrue(day["isFallback"])
                self.assertIsNone(day["lastSuccessAt"])
                upstream.assert_not_called()
                self.assertEqual(cloud["coverage"][0]["events"], [])

    def test_snapshot_read_is_bounded_and_api_is_read_only_with_etag(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "calendar.json"
            write_snapshot(path, {"schemaVersion": 1, "coverage": [parse_day(DAY, source(), AT)]})
            app = FastAPI(); app.include_router(create_earnings_router())
            with patch("api.earnings_calendar.snapshot_path", return_value=path), patch("urllib.request.urlopen") as upstream:
                client = TestClient(app)
                response = client.get("/api/market/earnings-calendar")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(client.get("/api/market/earnings-calendar", headers={"If-None-Match": response.headers["etag"]}).status_code, 304)
                upstream.assert_not_called()
            path.write_text(json.dumps({"schemaVersion": 1, "coverage": [None]}))
            self.assertEqual(read_snapshot(path), {"coverage": []})

    def test_ttl_and_circuit_breaker(self):
        self.assertFalse(due(date.fromisoformat(DAY), {"checkedAt": AT, "status": "unavailable"}, NOW))
        with tempfile.TemporaryDirectory() as directory, patch("scripts.refresh_earnings_calendar.fetch_day", side_effect=TimeoutError), patch("scripts.refresh_earnings_calendar.time.sleep"):
            path = Path(directory) / "calendar.json"
            success, attempts = refresh(path, NOW.date(), count=14, force=True)
            self.assertEqual((success, attempts), (0, 3))


if __name__ == '__main__':
    unittest.main()
