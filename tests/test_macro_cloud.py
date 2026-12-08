import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import requests

from api.macro_calendar import normalize_day
from api.macro_data import CALENDARS, KEY, MacroData
from api.macro_refresh import run_cloud_tick


LOCK = "wise:job-lock:macro"
RELEASE_DAY = "2026-12-02"
RELEASE_AT = datetime(2026, 12, 2, 13, 15, tzinfo=timezone.utc).timestamp()


def timestamp(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).isoformat()


def calendar_row(at, actual="", consensus="80K"):
    payload = {"data": {"rows": [{
        "country": "United States",
        "gmt": "08:15",
        "eventName": "ADP Nonfarm Employment Change",
        "actual": actual,
        "consensus": consensus,
        "previous": "67K",
    }]}}
    rows, _ = normalize_day(payload, RELEASE_DAY, timestamp(at))
    return rows[0]


def snapshot(row, tick_day=RELEASE_DAY):
    checked = RELEASE_AT - 300
    return {
        "schema_version": 2,
        "updated_at": timestamp(checked),
        "last_checked_at": timestamp(checked),
        "series": {},
        "calendars": {},
        "calendar_days": {RELEASE_DAY: {"checked_at": timestamp(checked), "events": 1}},
        "releases": [row],
        "_scheduler": {"calendar_day": tick_day, "checked_days": {RELEASE_DAY: checked}},
    }


class InMemoryRedis:
    def __init__(self, snapshot_record):
        self.values = {KEY: json.dumps(snapshot_record)}
        self.publications = 0
        self.replace_lease_on_commit = False

    def get(self, key):
        return self.values.get(key)

    def set(self, key, value, *, nx=False, ex=None):
        if key != LOCK or not nx or ex is None or ex <= 0:
            raise AssertionError("Cloud tick must acquire an expiring exclusive lease")
        if key in self.values:
            return False
        self.values[key] = value
        return True

    def eval(self, script, *, keys, args):
        lock_key = keys[0]
        token = args[0]
        if lock_key != LOCK:
            raise AssertionError("Cloud tick used an unexpected Redis lease")
        if len(keys) == 2 and self.replace_lease_on_commit:
            self.values[LOCK] = "another invocation"
        if self.values.get(LOCK) != token:
            return 0
        if len(keys) == 2:
            if keys[1] != KEY or "set" not in script.lower():
                raise AssertionError("Cloud tick must write only the macro snapshot")
            self.values[KEY] = args[1]
            self.publications += 1
        if "del" in script.lower():
            self.values.pop(LOCK, None)
        return 1

    def record(self, key=KEY):
        value = self.get(key)
        return json.loads(value) if value is not None else None


class CloudMacroTests(unittest.TestCase):
    def setUp(self):
        self.pending = calendar_row(RELEASE_AT - 300)
        self.after = RELEASE_AT + 180
        self.released = calendar_row(self.after, actual="76K", consensus="90K")
        self.seed = snapshot(self.pending)
        self.redis = InMemoryRedis(self.seed)

    def test_cloud_tick_publishes_result_and_keeps_original_expectation(self):
        reader = MacroData(read=self.redis.record, seed=self.seed, clock=lambda: self.after)
        self.assertIsNone(reader.get()["data"]["releases"][0]["actual"])

        with patch("api.macro_refresh.collect_day", return_value=([self.released], {})) as fetch:
            result = run_cloud_tick(self.redis, self.seed, now=self.after)
            idle = run_cloud_tick(self.redis, self.seed, now=self.after + 30)

        fetch.assert_called_once_with(RELEASE_DAY, self.after)
        self.assertEqual(result["provider_requests"], 1)
        self.assertEqual(idle["status"], "idle")
        self.assertEqual(idle["provider_requests"], 0)
        self.assertEqual(self.redis.publications, 1)
        self.assertIsNone(self.redis.get(LOCK))
        self.assertEqual(self.redis.record()["_scheduler"]["checked_days"][RELEASE_DAY], self.after)

        public = reader.get()
        release = public["data"]["releases"][0]
        self.assertEqual(release["actual"]["value"], 76)
        self.assertEqual(release["consensus"]["value"], 80)
        self.assertEqual(release["consensus_timing"], "pre_release")
        self.assertEqual(release["surprise"], "below")
        self.assertEqual(release["fetched_at"], timestamp(self.after))
        self.assertNotIn("_scheduler", public)
        self.assertNotIn("_scheduler", public["data"])

    def test_provider_failure_keeps_old_release_and_does_not_mark_it_checked(self):
        # A missed publication window is eligible for catch-up for seven days.
        old = snapshot(self.released, tick_day="2026-12-05")
        self.redis = InMemoryRedis(old)
        later = datetime(2026, 12, 5, 14, tzinfo=timezone.utc).timestamp()
        with patch("api.macro_refresh.collect_day", side_effect=requests.Timeout) as fetch:
            result = run_cloud_tick(self.redis, self.seed, now=later)
            retry_too_soon = run_cloud_tick(self.redis, self.seed, now=later + 30)

        fetch.assert_called_once_with(RELEASE_DAY, later)
        self.assertIn(RELEASE_DAY, result["failed_days"])
        self.assertEqual(retry_too_soon["provider_requests"], 0)
        public = MacroData(read=self.redis.record, seed=self.seed, clock=lambda: later).get()
        self.assertEqual(public["collection_status"], "stale")
        self.assertEqual(public["last_checked_at"], old["last_checked_at"])
        self.assertEqual(public["data"]["releases"], old["releases"])
        self.assertIn(RELEASE_DAY, public["collection_issues"]["failed_days"])

    def test_overlapping_tick_does_not_contact_upstream(self):
        self.redis.values[LOCK] = "existing invocation"
        with patch("api.macro_refresh.collect_day") as fetch:
            result = run_cloud_tick(self.redis, self.seed, now=self.after)

        fetch.assert_not_called()
        self.assertEqual(result["status"], "busy")
        self.assertEqual(result["provider_requests"], 0)
        self.assertEqual(self.redis.publications, 0)
        self.assertEqual(self.redis.get(LOCK), "existing invocation")

    def test_expired_lease_cannot_clobber_another_invocation_or_publish(self):
        self.redis.replace_lease_on_commit = True
        with patch("api.macro_refresh.collect_day", return_value=([self.released], {})):
            with self.assertRaisesRegex(RuntimeError, "lease expired"):
                run_cloud_tick(self.redis, self.seed, now=self.after)

        self.assertEqual(self.redis.record(), self.seed)
        self.assertEqual(self.redis.publications, 0)
        self.assertEqual(self.redis.get(LOCK), "another invocation")

    def test_daily_backlog_survives_separate_invocations_and_finishes(self):
        seed = snapshot(self.pending)
        seed.update(releases=[], calendar_days={})
        seed.pop("_scheduler")
        self.redis.values.pop(KEY)
        morning = datetime(2026, 12, 6, 12, tzinfo=timezone.utc)
        with patch("api.macro_refresh.collect_day", return_value=([], {})) as fetch:
            with patch("api.macro_refresh._fetch_schedule", return_value=[]) as official:
                first = run_cloud_tick(self.redis, seed, now=morning.timestamp())
                self.assertEqual(fetch.call_count, 4)
                self.assertEqual(first["provider_requests"], 4 + len(CALENDARS))
                self.assertEqual(len(self.redis.record()["_scheduler"]["calendar_pending"]), 19)

                for tick in range(1, 6):
                    run_cloud_tick(self.redis, seed, now=(morning + timedelta(minutes=5*tick)).timestamp())
                idle = run_cloud_tick(self.redis, seed, now=(morning + timedelta(minutes=30)).timestamp())

        expected = {(morning + timedelta(days=day)).date().isoformat() for day in range(-1, 22)}
        self.assertEqual({call.args[0] for call in fetch.call_args_list}, expected)
        self.assertEqual(fetch.call_count, len(expected))
        self.assertEqual(official.call_count, len(CALENDARS))
        self.assertEqual(self.redis.record()["_scheduler"]["calendar_pending"], [])
        self.assertEqual(idle["status"], "idle")

    def test_bundled_official_fed_time_drives_cloud_checks_without_vendor_rows(self):
        release_day = "2026-12-09"
        release_at = datetime(2026, 12, 9, 19, tzinfo=timezone.utc).timestamp()
        cloud = snapshot(self.pending, tick_day=release_day)
        cloud["releases"] = []
        cloud["_scheduler"]["checked_days"] = {release_day: release_at - 300}
        redis = InMemoryRedis(cloud)
        seed = {**cloud, "calendars": {"fed_releases": {"events": [{
            "id": "verified-decision", "metric": "fomc", "date": release_day,
            "name": "Fed Interest Rate Decision", "at": timestamp(release_at),
            "text_event": False,
        }]}}}
        now = release_at + 180

        with patch("api.macro_refresh.collect_day", return_value=([], {})) as vendor:
            with patch("api.macro_refresh._fetch_schedule", return_value=[]) as schedule:
                with patch("api.macro_refresh._fetch_series", return_value={"observations": []}) as series:
                    tick = run_cloud_tick(redis, seed, now=now)

        vendor.assert_called_once_with(release_day, now)
        schedule.assert_called_once_with("fed_policy", now)
        self.assertEqual({call.args[0] for call in series.call_args_list}, {"DFEDTARL", "DFEDTARU"})
        self.assertEqual(tick["provider_requests"], 4)
        self.assertEqual(redis.record()["_scheduler"]["checked_days"], {release_day: now})
        self.assertEqual(redis.record()["releases"], [])


if __name__ == "__main__":
    unittest.main()
