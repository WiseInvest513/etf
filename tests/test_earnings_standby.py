from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch
from urllib.error import HTTPError

from api import earnings_calendar as calendar, earnings_results as results, earnings_standby as standby
from scripts import earnings_standby as runner

NOW = datetime(2026, 12, 28, 17, tzinfo=timezone.utc)
DAY = "2026-12-28"


def schedule(key, count=1):
    return {"status": {"rCode": 200}, "data": {"asOf": date.fromisoformat(key).strftime("%a, %b %d, %Y"),
            "rows": [{"symbol": f"K{i}", "name": "Test company"} for i in range(count)]}}


def company(symbol, when="12/17/2026"):
    return {"status": {"rCode": 200}, "data": {"symbol": symbol, "earningsSurpriseTable": {
        "rows": [{"dateReported": when, "fiscalQtrEnd": "Nov 2026", "eps": "1.3"}]}}}


class StandbyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.clock = NOW
        for path, effect in (("now", lambda: self.clock), ("job.fetch_day", lambda key, **kw: schedule(key)),
                             ("job.fetch_company", company), ("time.sleep", lambda seconds: None)):
            mock = patch("scripts.earnings_standby." + path, side_effect=effect)
            self.addCleanup(mock.stop)
            setattr(self, path.split(".")[-1], mock.start())

    def collect(self):
        return runner.collect(self.root, [DAY], ["MU"])

    def read(self, section):
        return standby.read(section, self.clock, lambda key: runner.load(self.root))

    def test_one_writer_atomic_replay_and_cooldown(self):
        self.assertEqual(self.collect()["requests"], 2)
        self.assertEqual(self.collect()["requests"], 0)
        self.assertEqual(self.fetch_day.call_count, 1)
        value = runner.load(self.root)
        self.clock += timedelta(hours=1)
        with patch("os.replace", side_effect=OSError):
            with self.assertRaises(OSError):
                self.collect()
        self.assertEqual(runner.load(self.root), value)

    def test_failed_or_empty_does_not_change_observations(self):
        self.collect()
        before = runner.load(self.root)
        self.fetch_day.side_effect = lambda key, **kw: schedule(key, 0)
        self.fetch_company.side_effect = TimeoutError
        self.clock += timedelta(hours=2)
        self.assertEqual(self.collect()["status"], "failed")
        after = runner.load(self.root)
        for field in ("calendar", "results", "generatedAt"):
            self.assertEqual(before[field], after[field])
        self.clock += timedelta(hours=47)
        self.assertEqual(self.read("calendar"), {})
        self.assertEqual(self.read("results"), {})

    def test_stale_only_and_cloud_dates_unchanged(self):
        self.collect()
        old = (NOW - timedelta(hours=45)).isoformat()
        row = calendar.parse_day(DAY, schedule(DAY, 2), old)
        output = calendar.public_snapshot({"coverage": [row]}, NOW)
        standby.overlay(output, "calendar", self.read("calendar"), NOW)
        selected = output["data"]["coverage"][0]
        self.assertEqual(selected["fallbackAsOf"], NOW.isoformat())
        self.assertEqual(selected["lastSuccessAt"], old)
        self.assertEqual(len(row["events"]), 2)
        for stamp, status in ((NOW - timedelta(minutes=5), "available"), (NOW, "stale")):
            row = calendar.parse_day(DAY, schedule(DAY, 0), stamp.isoformat())
            row["status"] = status
            output = calendar.public_snapshot({"coverage": [row]}, NOW)
            standby.overlay(output, "calendar", self.read("calendar"), NOW)
            self.assertNotIn("standbyDates", output["data"])

    def test_cannot_regress_or_drop_report(self):
        self.collect()
        for when in ("12/18/2026", "12/10/2026"):
            row = results.parse_company("MU", company("MU", when), NOW.isoformat())
            row.update(status="stale", lastSuccessAt=(NOW - timedelta(days=4)).isoformat())
            output = results.public_snapshot({"companies": [row]}, NOW)
            standby.overlay(output, "results", self.read("results"), NOW)
            self.assertEqual(output["data"]["companies"], [row])

    def test_denied_stops_both_endpoints(self):
        self.fetch_day.side_effect = HTTPError("test", 429, "wait", None, None)
        self.assertEqual(self.collect()["requests"], 1)
        self.fetch_company.assert_not_called()

    def test_separate_key_and_stale_publish_rejection(self):
        self.collect()
        client = Mock()
        client.eval.return_value = 1
        self.assertEqual(runner.publish(self.root, client)["status"], "published")
        self.assertEqual(client.eval.call_args.kwargs["keys"], [standby.KEY])
        self.assertNotEqual(standby.KEY, runner.job.SNAPSHOT_KEY)
        client.eval.return_value = 0
        self.assertEqual(runner.publish(self.root, client)["status"], "not_newer")
        self.clock += timedelta(hours=3)
        with self.assertRaises(ValueError):
            runner.publish(self.root, client)

    def test_corrupt_future_and_unavailable_standby(self):
        self.collect()
        value = runner.load(self.root)
        for record in (dict(value, provider="other"), dict(value, generatedAt=(NOW+timedelta(days=1)).isoformat()),
                       dict(value, large="x"*standby.LIMIT), None):
            self.assertEqual(standby.read("calendar", NOW, lambda key: record), {})
        self.assertEqual(standby.read("results", NOW, Mock(side_effect=TimeoutError)), {})
        value["calendar"][DAY]["payload"]["data"]["rows"] = None
        self.assertEqual(standby.read("calendar", NOW, lambda key: value), {})

    def test_rotates_failures_and_reaches_results_even_if_all_dates_empty(self):
        self.fetch_day.side_effect = lambda key, **kw: schedule(key, 0)
        for _ in range(12):
            runner.collect(self.root)
            self.clock += timedelta(hours=1)
        self.assertGreater(len({call.args[0] for call in self.fetch_day.call_args_list}), 10)
        self.assertGreaterEqual(self.fetch_company.call_count, 12)

    def test_open_and_read_logged_without_payload(self):
        for stage in ("open", "read"):
            with patch("urllib.request.urlopen") as urlopen:
                if stage == "open":
                    urlopen.side_effect = TimeoutError("secret")
                else:
                    urlopen.return_value.__enter__.return_value.read.side_effect = TimeoutError("secret")
                with self.assertLogs("api.earnings_refresh") as records, self.assertRaises(TimeoutError):
                    runner.job._fetch("api/calendar/earnings?date=hidden", 40)
                self.assertIn("phase=" + stage, records.output[0])
                self.assertNotIn("secret", records.output[0])
                self.assertNotIn("hidden", records.output[0])

    def test_capacity_rejected_without_erasing_prior(self):
        self.collect()
        before = runner.load(self.root)["calendar"]
        self.clock += timedelta(hours=1)
        def huge(key, **kw):
            value = schedule(key)
            value["data"]["rows"][0]["name"] = "A" * standby.LIMIT
            return value
        self.fetch_day.side_effect = huge
        self.assertEqual(self.collect()["status"], "partial")
        self.assertEqual(runner.load(self.root)["calendar"], before)
        self.assertLess((self.root / standby.FILE).stat().st_size, standby.LIMIT)

    def test_newer_standby_replaces_older_bundle_but_not_recent_cloud(self):
        self.collect()
        earlier = (NOW - timedelta(hours=12)).isoformat()
        row = calendar.parse_day(DAY, schedule(DAY, 2), earlier)
        published = calendar.public_snapshot({"coverage": [row]}, NOW)
        standby.overlay(published, "calendar", self.read("calendar"), NOW)
        self.assertNotIn("standbyDates", published["data"])
        row["isBundled"] = True
        published = calendar.public_snapshot({"coverage": [row]}, NOW)
        standby.overlay(published, "calendar", self.read("calendar"), NOW)
        self.assertEqual(published["data"]["standbyDates"], [DAY])
        self.assertEqual(published["data"]["bundledDates"], [])

    def test_known_day_and_company_scope_required(self):
        for dates, symbols in (([DAY]*7, []), (["2030-01-01"], []), ([], ["UNKNOWN"])):
            with self.assertRaises(ValueError):
                runner.collect(self.root, dates, symbols)
        self.fetch_day.assert_not_called()
        self.fetch_company.assert_not_called()

    def test_late_provider_response_cannot_erase_recent_local_report(self):
        self.collect()
        before = runner.load(self.root)["results"]
        self.clock += timedelta(hours=2)
        self.fetch_company.side_effect = lambda symbol: company(symbol, "09/30/2026")
        self.assertEqual(self.collect()["status"], "partial")
        self.assertEqual(runner.load(self.root)["results"], before)
