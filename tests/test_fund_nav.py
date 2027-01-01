"""Offline coverage of share identity, quote isolation and safe recovery."""
import json
import unittest
from copy import deepcopy
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import patch

import api.index as api


NOW = datetime.fromisoformat("2027-01-01T16:31:22+08:00")
CATEGORY = "nasdaq_passive"
CODES = ("000001", "000002", "000003", "000004")
OLD = "2026-12-29"
DAY = "2026-12-30"
TODAY = NOW.date().isoformat()


def quote(code, nav=1.23, date=OLD):
    return dict(code=code, nav=nav, nav_date=date, day_change=-0.6, day_change_as_of=date,
                rolling_1y=3.7, rolling_1y_as_of=date, return_ytd=2.5,
                annual_return_2025=18, ytd_return=18, track_error=0.8, track_error_as_of=OLD,
                daily_limit="50元", daily_limit_cny=50, buy_status="open",
                subscription_status="limited", subscription_status_status="fresh",
                subscription_as_of=TODAY, subscription_source="eastmoney_basic",
                source="eastmoney_basic", daily_status="fresh", data_status="fresh",
                daily_source_status="full")


def milliseconds(day):
    return int(datetime.fromisoformat(day+"T00:00:00+08:00").timestamp()*1000)


def script(code=CODES[0], day=DAY, nav=2.4, annual="7.21", ac_end=DAY, extra=None):
    series = [{"x": milliseconds(day), "y": nav, "equityReturn": -0.5}]
    if extra:
        series.append(extra)
    cumulative = [[milliseconds("2025-12-29"), 2], [milliseconds(ac_end), 2.4]]
    return (f'var fS_code = "{code}"; var syl_1n="{annual}";'
            f'var Data_netWorthTrend = {json.dumps(series)};'
            f'var Data_ACWorthTrend = {json.dumps(cumulative)};')


class OfflineTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(api, "_china_now", return_value=NOW))
        self.enterContext(patch.object(api, "_get", side_effect=AssertionError("no HTTP")))
        self.enterContext(patch.object(api, "_get_redis", side_effect=AssertionError("no Redis")))
        self.enterContext(patch.object(api, "STATIC_FUNDS", {CATEGORY: [{"code": c} for c in CODES]}))
        self.enterContext(patch.object(api, "_ALL_CODES", CODES))
        self.enterContext(patch.object(api, "_fetch_tracking_error", return_value=None))
        self.enterContext(patch.object(api, "_publish_cache", side_effect=AssertionError("no promotion")))
        self.polluted = [quote(c) for c in CODES]
        self.good = [quote(c, 2+i/10, DAY) for i, c in enumerate(CODES)]

    def assert_hidden(self, row):
        for key in ("nav", "nav_date", "nav_as_of", "nav_source", "day_change", "day_change_as_of",
                    "rolling_1y", "rolling_1y_as_of", "return_ytd"):
            self.assertIsNone(row.get(key), (row.get("code"), key))
        self.assertNotEqual(row.get("daily_status"), "fresh")


class IdentityTests(OfflineTest):
    def test_success_envelope_with_unknown_or_other_share_never_supplies_a_quote_or_quota(self):
        code = CODES[0]
        basic = dict(DWJZ="5.1", FSRQ=DAY, SYL_JN="51", RZDF="9", SYL_1N="12",
                     SGZT="限大额", MAXSG="100")
        for identity in ({}, {"FCODE": CODES[1]}, {"FCODE": 1}, {"FCODE": None}):
            with self.subTest(identity=identity), patch.object(api, "_get", side_effect=[
                SimpleNamespace(ok=True, json=lambda: {"ErrCode": 0, "Datas": {**basic, **identity}}),
                SimpleNamespace(ok=True, text=script())]) as http:
                result = api._fetch_daily_snapshot(code)
                self.assertEqual(http.call_count, 2)
                self.assertEqual((result["nav"], result["source"]), (2.4, "eastmoney_pingzhongdata"))
                for field in ("return_ytd", "daily_limit_cny", "subscription_status", "subscription_as_of"):
                    self.assertNotIn(field, result)
            with patch.object(api, "_fetch_basic_information", return_value={**basic, **identity}):
                self.assertEqual(api._fetch_live_one(code), (code, {}))
        with patch.object(api, "_fetch_basic_information", return_value=dict(basic, FCODE=code)), \
             patch.object(api, "_fetch_pingzhong_daily") as other:
            result = api._fetch_daily_snapshot(code)
            self.assertEqual((result["nav"], result["return_ytd"], result["daily_limit_cny"]), (5.1, 51, 100))
            other.assert_not_called()

    def test_invalid_dates_do_not_follow_nav_into_the_fallback(self):
        code = CODES[0]
        for day in ("2026-02-30", "2027-01-04", "2026-12-27", "20261231", None):
            raw = dict(FCODE=code, DWJZ="8", RZDF="6", SYL_JN="55", SYL_1N="15",
                       FSRQ=day, SGZT="限大额", MAXSG="50")
            with self.subTest(day=day), patch.object(api, "_fetch_basic_information", return_value=raw), \
                 patch.object(api, "_get", return_value=SimpleNamespace(ok=True, text=script())):
                result = api._fetch_daily_snapshot(code)
                self.assertEqual((result["nav"], result["day_change"], result["rolling_1y"]), (2.4, -0.5, 7.21))
                self.assertIsNone(result["return_ytd"])
                self.assertEqual((result["subscription_as_of"], result["daily_limit_cny"]), (TODAY, 50))

    def test_missing_duplicate_foreign_and_invalid_endpoint_are_rejected(self):
        endpoint = milliseconds(DAY)
        for text in (
            script().split(";", 1)[1], script(CODES[1]), script() + 'var fS_code="000001";',
            script() + 'var fS_code="000002";', script(day="2027-01-05"), script(day="2026-12-27"),
            script(nav=-1), script(nav=None), script(nav=float("nan")),
            script(extra={"x":endpoint, "y":None}), script(extra={"x":endpoint, "y":2.6}),
            script(extra={"x":endpoint, "y":2.4, "equityReturn":0.8}),
            script(extra={"x":milliseconds(OLD), "y":2.5}),
        ):
            with self.subTest(script=text[:80]):
                self.assertIsNone(api._parse_pingzhong_daily(CODES[0], text))

    def test_published_one_year_return_needs_matching_endpoint_and_leaves_etfs_unchanged(self):
        for text, etf, expected in (
            (script(), False, (7.21, DAY)), (script(), True, (20.0, DAY)),
            (script(annual="--"), False, (20.0, DAY)),
            (script(ac_end=OLD), False, (20.0, OLD)),
            (script(ac_end="2027-01-04"), False, (None, None)),
            (script().replace("2.4]]", "null]]"), False, (None, None)),
        ):
            with self.subTest(expected=expected):
                result = api._parse_pingzhong_daily(CODES[0], text, verify_etf=etf)
                self.assertEqual((result["rolling_1y"], result["rolling_1y_as_of"]), expected)
                self.assertEqual(result["nav_date"], DAY)

    def test_missing_published_return_with_distributions_keeps_prior_dated_return(self):
        text = script(nav=2.1).replace('var syl_1n="7.21";', '')
        row = api._parse_pingzhong_daily(CODES[0], text)
        self.assertEqual((row["nav"], row["nav_date"]), (2.1, DAY))
        self.assertIsNone(row["rolling_1y"])
        self.assertIsNone(row["rolling_1y_as_of"])
        previous = quote(CODES[0])
        merged = previous.copy()
        api.fund_nav.merge_quotes(merged, row, previous)
        self.assertEqual((merged["nav_date"], merged["rolling_1y"], merged["rolling_1y_as_of"]), (DAY, 3.7, OLD))
        self.assertEqual(api._parse_pingzhong_daily(CODES[0], text, verify_etf=True)["rolling_1y"], 20.0)

    def test_wrong_or_conflicting_fallback_does_not_fill_missing_returns(self):
        code = CODES[0]
        raw = dict(FCODE=code, FSRQ=DAY, DWJZ=2.4, SGZT="限大额", MAXSG="20")
        for other in (quote(CODES[1], 2.4, DAY), quote(code, 2.7, DAY)):
            with patch.object(api, "_fetch_basic_information", return_value=raw), \
                 patch.object(api, "_fetch_pingzhong_daily", return_value=other):
                result = api._fetch_daily_snapshot(code)
                self.assertIsNone(result["rolling_1y"])
                self.assertIsNone(result["day_change"])
                self.assertEqual(result["daily_limit_cny"], 20)


class SnapshotTests(OfflineTest):
    def test_only_the_repeated_full_quote_is_removed_and_the_input_is_unchanged(self):
        rows = [*self.polluted[:3], self.good[-1]]
        original = deepcopy(rows)
        checked = api._checked_fund_rows(rows)
        self.assertEqual(rows, original)
        for row in checked[:3]:
            self.assert_hidden(row)
            self.assertEqual((row["daily_limit_cny"], row["track_error"], row["ytd_return"]), (50, 0.8, 18))
            self.assertIsNone(row["source"])
        self.assertEqual(checked[-1], rows[-1])
        self.assertEqual(api._checked_fund_rows(self.good), self.good)
        shares = [dict(r, master_code="001000" if i < 2 else "002000")
                  for i, r in enumerate(self.polluted)]
        with patch.object(api, "STATIC_FUNDS", {CATEGORY:shares}):
            self.assertEqual(api._checked_fund_rows(shares), shares)
        self.assertEqual(api._checked_fund_rows(self.polluted[:2]), self.polluted[:2])

    def test_regression_conflict_and_bad_batch_preserve_prior_quotes_and_new_quotas(self):
        for bad in (self.polluted,
                    [quote(c, 6+i, DAY) for i,c in enumerate(CODES)],
                    [quote(c, 6+i, OLD) for i,c in enumerate(CODES)],
                    [quote(c, 6+i, "2028-05-03") for i,c in enumerate(CODES)]):
            new = {r["code"]: dict(r, daily_limit="70元", daily_limit_cny=70) for r in bad}
            with patch.object(api, "_lkg_get", return_value=self.good), \
                 patch.object(api, "fetch_one_fund", side_effect=lambda c, cat:new[c]):
                rows, source = api._build_funds(CATEGORY)
                self.assertEqual(source, "partial")
                for r in rows:
                    self.assertEqual(r["nav"], self.good[CODES.index(r["code"])]["nav"])
                    self.assertEqual((r["nav_date"], r["daily_limit_cny"], r["track_error"]), (DAY, 70, 0.8))
                    self.assertNotEqual(r["daily_status"], "fresh")

    def test_corrected_older_point_recovers_over_polluted_lkg_without_cross_dating_ytd(self):
        def live(code, category):
            return dict(quote(code, 3+CODES.index(code), "2026-12-28"), return_ytd=None)
        with patch.object(api, "_lkg_get", return_value=self.polluted), patch.object(api, "fetch_one_fund", side_effect=live):
            rows, source = api._build_funds(CATEGORY)
        self.assertEqual(source,"live")
        self.assertTrue(all(r["nav_date"]=="2026-12-28" and r["return_ytd"] is None for r in rows))

    def test_futures_cannot_reassign_another_share(self):
        def swapped(code, category):
            return quote(CODES[CODES.index(code)-1])
        with patch.object(api,"_lkg_get",return_value=[]), patch.object(api,"fetch_one_fund",side_effect=swapped):
            rows, source = api._build_funds(CATEGORY)
            self.assertEqual(source,"none")
            self.assertTrue(all(r.get("nav") is None for r in rows))
        with patch.object(api,"_fetch_live_one",side_effect=lambda c:(c,swapped(c,CATEGORY))):
            self.assertEqual(api._build_live_data(),{})

    def test_new_nav_never_inherits_old_ytd_or_stale_limit(self):
        fallback = {c:api._parse_pingzhong_daily(c,script(c,nav=2+CODES.index(c))) for c in CODES}
        old = [dict(quote(c, 1+i), subscription_as_of=OLD, subscription_observed_at=OLD+"T10:00:00+08:00")
               for i,c in enumerate(CODES)]
        old[0]["subscription_as_of"] = TODAY
        old[0]["subscription_observed_at"] = TODAY+"T10:00:00+08:00"
        with patch.object(api,"_lkg_get",return_value=old), patch.object(api,"fetch_one_fund",side_effect=lambda c,cat:fallback[c]):
            rows, source = api._build_funds(CATEGORY)
        self.assertEqual(source,"partial")
        for r in rows:
            self.assertIsNone(r.get("return_ytd"))
            self.assertEqual(r["nav_source"], "eastmoney_pingzhongdata")
            if r["code"] == CODES[0]:
                self.assertEqual((r["daily_limit_cny"], r["subscription_status_status"]), (50,"stale"))
            else:
                self.assertIsNone(r.get("daily_limit_cny"))
                self.assertIsNone(r.get("subscription_observed_at"))

    def test_warm_gate_out_of_window_and_concurrent_lkg_never_expose_bad_values(self):
        for window, hot, lock, gate in ((True, True, True, False), (True, True, True, True),
                                        (False, False, True, False), (True, False, False, False)):
            rows = [dict(r, data_status="partial") if gate else r for r in self.polluted]
            with patch.object(api,"_is_fund_subscription_window",return_value=window), \
                 patch.object(api,"_mem_get",return_value=rows if hot else None), \
                 patch.object(api,"_file_load",return_value=rows), \
                 patch.object(api,"_recovery_gate_active",return_value=gate), \
                 patch.object(api,"_try_recovery_refresh",return_value=lock or None), \
                 patch.object(api,"_build_funds",side_effect=AssertionError("no extra fetch")):
                result = api.get_funds(CATEGORY,api.Response())
                self.assertNotEqual(result["status"],"fresh")
                for r in result["data"]:
                    self.assert_hidden(r)
                    self.assertEqual(r["subscription_channels"]["agency"]["daily_limit_cny"], 50)

    def test_both_sources_fail_keep_verified_hot_values_not_polluted_old_snapshot(self):
        hot = [dict(r, data_status="partial", daily_status="partial") for r in self.good]
        for previous in (self.polluted, [*self.polluted[:3], self.good[-1]]):
            with patch.object(api,"_mem_get",return_value=hot), \
                 patch.object(api,"_recovery_gate_active",return_value=False), \
                 patch.object(api,"_lkg_get",return_value=previous), \
                 patch.object(api,"_fetch_basic_information",return_value={"FCODE":"999999"}), \
                 patch.object(api,"_fetch_pingzhong_daily",return_value=None) as other, \
                 patch.object(api,"_cache_recovery_snapshot") as save:
                result = api.get_funds(CATEGORY,api.Response())
                self.assertEqual(other.call_count,len(CODES))
                self.assertEqual(result["status"],"stale")
                for batch in (result["data"],save.call_args.args[1]):
                    self.assertEqual({r["code"]:r["nav"] for r in batch}, {r["code"]:r["nav"] for r in hot})
                    self.assertTrue(all(r["nav_date"]==DAY and r["daily_limit_cny"]==50 for r in batch))

    def test_daily_board_and_qdii_snapshot_filter_before_membership_slice(self):
        board,_ = api._daily_board_fund_rows(CATEGORY,TODAY,self.polluted,"cache")
        for r in board:
            self.assert_hidden(r)
            self.assertEqual(r["subscription_snapshot_status"],"fresh")
        with patch.object(api,"_qdii_request_membership",return_value=("free",False)), \
             patch.object(api,"QDII_FREE_FUND_LIMIT",1):
            rows=api._qdii_snapshot_for_membership({"funds":self.polluted},None)["funds"]
            self.assertEqual(len(rows),1)
            self.assert_hidden(rows[0])


def legacy(rows):
    return {row["code"]: {k:v for k,v in row.items() if k not in ("code","day_change_as_of","rolling_1y_as_of")}
            for row in rows}


class LegacyTests(OfflineTest):
    def test_hot_partial_and_permanent_reads_include_no_cloned_quotes(self):
        polluted = legacy(self.polluted)
        metadata = dict(status="fresh", fresh_count=len(CODES), fresh_codes=list(CODES), as_of=OLD)
        for branch in ("warm","gate","weekend","follower","failed"):
            hot = polluted if branch in ("warm","gate") else None
            meta = dict(metadata, status="partial") if branch=="gate" else metadata
            with self.subTest(branch=branch), \
                 patch.object(api,"_is_fund_subscription_window",return_value=branch!="weekend"), \
                 patch.object(api,"_mem_get",return_value=hot), \
                 patch.object(api,"_cache_get",return_value=meta), \
                 patch.object(api,"_lkg_get",side_effect=lambda k:polluted if k=="live_data" else meta), \
                 patch.object(api,"_try_recovery_refresh",return_value=None if branch=="follower" else unittest.mock.Mock()), \
                 patch.object(api,"_recovery_gate_active",return_value=branch=="gate"), \
                 patch.object(api,"_cache_recovery_snapshot") as save, patch.object(api,"_cache_set"), \
                 patch.object(api,"_build_live_data",return_value={}) as builder:
                result = api.get_live_data(api.Response())
                self.assertEqual(builder.call_count, int(branch=="failed"))
                self.assertNotEqual(result["status"],"fresh")
                self.assertEqual(result["fresh_count"],0)
                self.assertEqual(len(result["data"]),len(CODES))
                for r in result["data"].values():
                    self.assert_hidden(r)
                    self.assertEqual(r["daily_limit_cny"],50)
                if save.called:
                    self.assertTrue(all(not r.get("nav") for r in save.call_args.args[1].values()))

    def test_bad_incoming_cannot_replace_good_data_or_be_promoted(self):
        old=legacy(self.good)
        with patch.object(api,"_mem_get",return_value=None), \
             patch.object(api,"_lkg_get",return_value=old), \
             patch.object(api,"_cache_recovery_snapshot"), patch.object(api,"_cache_set"), \
             patch.object(api,"_build_live_data",return_value=legacy(self.polluted)):
            result = api.get_live_data(api.Response())
        self.assertEqual(result["status"],"partial")
        self.assertEqual(result["fresh_count"],0)
        self.assertEqual({c:r["nav"] for c,r in result["data"].items()}, {c:r["nav"] for c,r in old.items()})

    def test_mixed_partial_refresh_sanitizes_unrefreshed_rows(self):
        cold = legacy(self.polluted)
        update = legacy(self.good[:1])
        with patch.object(api,"_mem_get",return_value=None), patch.object(api,"_lkg_get",return_value=cold), \
             patch.object(api,"_cache_recovery_snapshot"), patch.object(api,"_cache_set"), \
             patch.object(api,"_build_live_data",return_value=update):
            result = api.get_live_data(api.Response())
        self.assertEqual(result["fresh_count"],1)
        self.assertEqual(result["data"][CODES[0]]["nav"],self.good[0]["nav"])
        for code in CODES[1:]:
            self.assert_hidden(result["data"][code])

    def test_live_projection_keeps_individual_dates_and_excludes_poison_from_fresh_codes(self):
        old=legacy(self.polluted)
        meta=dict(status="fresh",fresh_codes=list(CODES),cycle_date=datetime.now(api._CHINA_TZ).date().isoformat())
        current=dict(self.good[0],day_change_as_of=OLD)
        with patch.object(api,"_cache_get",side_effect=lambda key:old if key=="live_data" else meta), \
             patch.object(api,"_cache_recovery_snapshot") as save, patch.object(api,"_cache_set"):
            result = api._publish_live_projection([current])
        self.assertEqual((result["status"],result["fresh_codes"]),("partial",[CODES[0]]))
        rows=save.call_args.args[1]
        self.assertEqual((rows[CODES[0]]["nav_date"],rows[CODES[0]]["day_change_as_of"]),(DAY,OLD))
        for code in CODES[1:]:
            self.assert_hidden(rows[code])

    def test_failed_legacy_refresh_keeps_good_hot_groups_over_contaminated_lkg(self):
        with patch.object(api,"_mem_get",return_value=legacy(self.good)), \
             patch.object(api,"_lkg_get",side_effect=lambda key:legacy(self.polluted) if key=="live_data" else {}), \
             patch.object(api,"_cache_get",return_value={"status":"partial"}), \
             patch.object(api,"_recovery_gate_active",return_value=False), \
             patch.object(api,"_cache_recovery_snapshot"), patch.object(api,"_cache_set"), \
             patch.object(api,"_build_live_data",return_value={}):
            result=api.get_live_data(api.Response())
        self.assertEqual((result["status"],result["fresh_count"]),("stale",0))
        self.assertEqual([result["data"][c]["nav"] for c in CODES],[r["nav"] for r in self.good])
