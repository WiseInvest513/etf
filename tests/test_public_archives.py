import unittest
from datetime import datetime
from unittest.mock import patch
import api.index as api
from api.wise_etf.normalizers import observation_from_agency_row, append_subscription_history


class ArchiveTest(unittest.TestCase):
    def test_etf_archive_only_reads_stored_catalog(self):
        row = dict(full_date="2026-01-12", market_price=2.1, nav=2, premium=5,
                   basis="same_day_close_vs_same_day_nav", source="eastmoney_nav+sina_close")
        with patch.object(api.etf_history, "bundled", return_value=[]), \
                patch.object(api, "STATIC_ETFS", [{"code":"513300"}]), \
                patch.object(api, "_cache_mget", return_value={}) as read, \
                patch.object(api, "fetch_premium_history", side_effect=AssertionError), \
                patch.object(api, "_publish_cache", side_effect=AssertionError):
            self.assertEqual(api.get_etf_close_archive(api.Response())["data"], {})
            read.assert_called_once_with(["prem_hist_513300","lkg:prem_hist_513300","prem_hist_513300:tail"])
            read.return_value = {"prem_hist_513300":[None, {**row, "code":"513500"}, {**row, "nav":float("nan")}],
                                 "lkg:prem_hist_513300":[{**row, "extra":1}]}
            self.assertEqual(api.get_etf_close_archive(api.Response())["data"], {"513300":[row]})

    def test_keep_first_seen_only_for_same_observation(self):
        at = "2026-12-28T10:10:31+08:00"
        with patch.object(api, "_china_now", return_value=datetime.fromisoformat(at)):
            row = api._normalize_basic_information("002891", {"FCODE":"002891", "SGZT":"暂停申购"})
        point = observation_from_agency_row(row)
        self.assertEqual(point["first_observed_at"], at)
        later = {**point, "first_observed_at":"2026-12-28T11:01:30+08:00"}
        self.assertEqual(append_subscription_history([point],[later]),[point])
        changed = {**later, "status":"limited", "daily_limit":"100元", "daily_limit_cny":100}
        self.assertEqual(append_subscription_history([point],[changed]), [changed])
        legacy = {k:v for k,v in point.items() if k != "first_observed_at"}
        self.assertEqual(append_subscription_history([legacy],[later]),[legacy])
        for invalid in ("2026-12-27T12:30:01+08:00", "2026-12-28", "2026-12-28T29:00:00+08:00"):
            self.assertEqual(append_subscription_history([], [{**point,"first_observed_at":invalid}]),[legacy])
