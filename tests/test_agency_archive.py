"""Offline tests of the per-fund archive and the guarded recovery path."""

import json
import unittest
from datetime import datetime
from unittest.mock import Mock, patch

from fastapi import Response

import api.index as api
from api.job_monitor import outcome


class AgencyArchiveTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime.fromisoformat("2026-12-25T15:26:11+08:00")
        self.store = Mock()
        self.pipe = self.store.pipeline.return_value
        self.store.mget.return_value = [None, None]
        self.pipe.exec.return_value = [1]
        self.enterContext(patch.object(api, "_get_redis", return_value=self.store))
        self.enterContext(patch.object(api, "_china_now", return_value=self.now))
        self.row = {
            "code": "012920", "daily_limit": "10000元", "daily_limit_cny": 10000,
            "source": "eastmoney_basic", "subscription_status": "limited",
            "subscription_status_status": "fresh", "subscription_as_of": "2026-12-25",
            "data_status": "partial",
        }

    def recover(self):
        with (
            patch.object(api, "_mem_get", return_value=None),
            patch.object(api, "_cache_recovery_snapshot") as publish,
            patch.object(api, "_build_funds", return_value=([self.row], "partial")) as build,
        ):
            payload = api.get_funds("us_active", Response())
            build.assert_called_once_with("us_active")
            publish.assert_called_once_with("funds_us_active", [self.row])
            self.assertEqual(payload["data"][0]["daily_limit"], "10000元")
            self.assertEqual(payload["source"], "partial")

    def test_recovery_archives_only_on_existing_refresh(self):
        self.recover()
        self.pipe.exec.assert_called_once()
        command = self.pipe.eval.call_args.kwargs
        key = api._storage_key("sub_hist_012920")
        self.assertEqual(command["keys"], [key, api._storage_key("lkg:sub_hist_012920")])
        self.assertEqual(json.loads(command["args"][2])[0]["date"], "2026-12-25")
        self.assertEqual(int(command["args"][3]), api.CACHE_TTL["subscription_history"])
        with (
            patch.object(api, "_mem_get", return_value=[self.row]),
            patch.object(api, "_recovery_gate_active", return_value=True),
            patch.object(api, "_build_funds", side_effect=AssertionError("cache hit")),
        ):
            api.get_funds("us_active", Response())
        self.pipe.exec.assert_called_once()

    def test_read_failure_or_corrupt_history_cannot_truncate_archive(self):
        self.store.mget.side_effect = TimeoutError()
        self.recover()
        self.store.mget.side_effect = None
        for corrupt in ("bad json", "{}", "[{}]"):
            self.store.mget.return_value = [None, corrupt]
            stats = api._persist_subscription_history([self.row])
            self.assertEqual(stats["failed"], 1)
            self.assertEqual(outcome({"subscription_history": stats}), "degraded")
        self.pipe.eval.assert_not_called()

    def test_recovery_cannot_overwrite_concurrent_scheduled_point(self):
        other = api.observation_from_agency_row(dict(self.row, daily_limit="500元", daily_limit_cny=500))
        value = json.dumps([other])
        self.store.mget.side_effect = [[None, None], [value, value]]
        self.pipe.exec.return_value = [0]
        stats = api._persist_subscription_history([self.row], recovery=True)
        self.assertEqual((stats["written"], stats["unchanged"], stats["failed"]), (0, 1, 0))
        self.pipe.exec.assert_called_once()
        self.store.mget.side_effect = None
        self.store.mget.return_value = [value, value]
        self.pipe.exec.return_value = [1]
        stats = api._persist_subscription_history([self.row])
        self.assertEqual(stats["written"], 1)
        saved = json.loads(self.pipe.eval.call_args.kwargs["args"][2])
        self.assertEqual([x["daily_limit_cny"] for x in saved], [10000])

    def test_skips_prior_dates_lkg_wrong_channel_and_nav_fallback(self):
        for fields in (
            {"subscription_as_of": "2026-12-24"}, {"subscription_status_status": "stale"},
            {"source": "eastmoney_pingzhongdata"}, {"subscription_snapshot_source": "lkg"},
            {"daily_limit_cny": None}, {"subscription_caliber": "direct"},
            {"subscription_snapshot_status": "stale"}, {"subscription_status": "unknown"},
        ):
            stats = api._persist_subscription_history([{**self.row, **fields}], recovery=True)
            self.assertEqual(stats["skipped"], 1)
        self.store.mget.assert_not_called()

    def test_failed_archive_does_not_interrupt_live_publication(self):
        self.pipe.exec.side_effect = TimeoutError()
        with (
            patch.object(api, "_build_funds", return_value=([self.row], "live")),
            patch.object(api, "_store_snapshot", return_value=True),
            patch.object(api, "_publish_live_projection", return_value={}) as publish,
        ):
            result = api._refresh_fund_category("us_active")
        publish.assert_called_once()
        self.assertTrue(result["published"])
        self.assertEqual(result["subscription_history"]["failed"], 1)
        self.assertEqual(outcome(result), "degraded")

    def test_all_suspended_guard_precedes_archive(self):
        codes = ["100001", "100002", "100003"]
        rows = [{"code": code} for code in codes]
        def fetch(code, category):
            return dict(self.row, code=code, subscription_status="suspended",
                        daily_limit="暂停申购", daily_limit_cny=None)
        with (
            patch.object(api, "STATIC_FUNDS", {"us_active": rows}),
            patch.object(api, "_lkg_get", return_value=[]),
            patch.object(api, "fetch_one_fund", side_effect=fetch),
        ):
            batch, source = api._build_funds("us_active")
        self.assertEqual(source, "partial")
        self.assertEqual(api._persist_subscription_history(batch, recovery=True)["skipped"], 3)
        self.store.mget.assert_not_called()

    def test_batches_bound_read_size_and_report_conflicts(self):
        rows = [dict(self.row, code=str(100000+i)) for i in range(17)]
        self.store.mget.side_effect = [[None]*32, [None]*2, [None]*2]
        self.pipe.exec.side_effect = [[1]*16, [0], [0]]
        stats = api._persist_subscription_history(rows)
        self.assertEqual((stats["written"], stats["failed"]), (16, 1))
        self.assertFalse(stats["ok"])
        self.assertEqual([len(c.args) for c in self.store.mget.call_args_list], [32, 2, 2])

    def test_divergent_legacy_copies_preserve_previous_days(self):
        point = api.observation_from_agency_row(self.row)
        hot = json.dumps([dict(point,date="2026-12-23")])
        saved = json.dumps([dict(point,date="2026-12-24")])
        self.store.mget.return_value = [hot, saved]
        api._persist_subscription_history([self.row])
        args = self.pipe.eval.call_args.kwargs["args"]
        self.assertEqual(args[:2], [hot,saved])
        self.assertEqual([p["date"] for p in json.loads(args[2])],
                         ["2026-12-23","2026-12-24","2026-12-25"])
