import unittest
from datetime import datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

from fastapi import HTTPException, Response

import api.index as api


class QDIIHoldingParserTests(unittest.TestCase):
    def test_weight_comes_from_header_not_low_stock_price(self):
        html = """
        <table>
          <tr><th>序号</th><th>股票代码</th><th>股票名称</th><th>最新价</th>
              <th>涨跌幅</th><th>相关资讯</th><th>占净值比例</th></tr>
          <tr><td>1</td><td><a href='/unify/r/105.TEST'>TEST</a></td><td>Test</td>
              <td>12.00</td><td>1.2%</td><td>行情</td><td>3.54%</td></tr>
        </table>
        """
        rows = api._parse_em_holdings_table(html)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["symbol"], "TEST")
        self.assertEqual(rows[0]["weight"], 3.54)


class QDIISnapshotTests(unittest.TestCase):
    def test_snapshot_carries_disclosed_dates_and_daily_metadata_without_a_second_fetch(self):
        day="2026-11-25"
        products=[{"code":"A","name":"Fund A","master_code":"A","scale":47.15,"scale_as_of":"2026-09-30"}]
        daily=[{"code":"A","rolling_1y":22.15,"rolling_1y_as_of":day,"nav":1.5,"nav_date":day,"subscription_status":"limited","subscription_status_status":"fresh","subscription_as_of":day,"daily_limit":"100元"}]
        holdings={"portfolios":{"A":{"report_date":"2026-09-30","holdings":[{"symbol":"NVDA","weight":20}]}}}
        with patch.object(api,"QDII_V3_PRODUCTS",products),patch.object(api,"QDII_V3_CODES",["A"]),patch.object(api,"_cache_get",return_value=daily),patch.object(api,"_qdii_session_from_quotes",return_value="a_share"),patch.object(api,"_expected_fund_subscription_date",return_value=day):
            row=api._qdii_v3_snapshot_from_quotes(self._quotes(),holdings,"local-test")["funds"][0]
        self.assertEqual(row["scale_as_of"],"2026-09-30")
        self.assertEqual(row["rolling_1y"],22.15)
        self.assertEqual(row["rolling_1y_as_of"],day)
        self.assertEqual(row["subscription_status_status"],"fresh")
        self.assertEqual(row["subscription_as_of"],day)

    def _quotes(self, status="fresh"):
        now = datetime.now(ZoneInfo("America/New_York"))
        market_date = now.date().isoformat()
        as_of = now.isoformat(timespec="seconds")
        base = {
            "regular_return_pct": 10.0,
            "live_return_pct": 10.0,
            "regular_price": 110.0,
            "live_price": 111.5,
            "currency": "USD",
            "data_status": status,
            "market_state": "CLOSED",
            "regular_market_date": market_date,
            "regular_as_of": as_of,
            "live_as_of": as_of,
            "exchange_timezone": "America/New_York",
        }
        fx = {
            "regular_return_pct": 1.0,
            "live_return_pct": 1.0,
            "data_status": status,
            "market_state": "REGULAR",
            "regular_price": 7.0,
            "regular_market_date": market_date,
            "regular_as_of": as_of,
            "live_as_of": as_of,
            "exchange_timezone": "America/New_York",
        }
        return {"NVDA": base, "USDCNY=X": fx}

    def test_snapshot_compounds_fx_and_shares_master_portfolio(self):
        products = [
            {"code": "A", "name": "Fund A", "master_code": "A", "scale": 1, "annual_return_2025": 2},
            {"code": "C", "name": "Fund C", "master_code": "A", "scale": 1, "annual_return_2025": 2},
        ]
        holdings = {
            "status": "fresh",
            "updated_at": "2026-08-22T00:00:00+00:00",
            "portfolios": {
                "A": {
                    "report_date": "2026-06-30",
                    "source": "test",
                    "holdings": [{"symbol": "NVDA", "weight": 20}],
                }
            },
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A", "C"]), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]), \
             patch.object(api, "_qdii_session_from_quotes", return_value="a_share"):
            snapshot = api._qdii_v3_snapshot_from_quotes(self._quotes(), holdings, "run-1")
        self.assertEqual(snapshot["status"], "fresh")
        self.assertEqual(len(snapshot["funds"]), 2)
        self.assertAlmostEqual(snapshot["funds"][0]["close_valuation"], 2.22)
        self.assertIsNone(snapshot["funds"][0]["live_valuation"])
        self.assertEqual(snapshot["funds"][0]["valuation_label"], "收盘估值")
        self.assertEqual(snapshot["funds"][1]["holdings_date"], "2026-06-30")

    def test_us_open_exposes_only_intraday_valuation_and_previous_close_changes(self):
        products = [{"code": "A", "name": "Fund A", "master_code": "A"}]
        holdings = {
            "portfolios": {
                "A": {
                    "report_date": "2026-06-30",
                    "source": "test",
                    "holdings": [{"symbol": "NVDA", "name": "Nvidia", "weight": 20}],
                }
            }
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A"]), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]), \
             patch.object(api, "_qdii_session_from_quotes", return_value="us_open"):
            snapshot = api._qdii_v3_snapshot_from_quotes(self._quotes(), holdings, "run-open")

        fund = snapshot["funds"][0]
        self.assertEqual(snapshot["valuation_kind"], "intraday")
        self.assertIsNotNone(snapshot["market_as_of"])
        self.assertAlmostEqual(fund["valuation"], 2.22)
        self.assertIsNone(fund["close_valuation"])
        self.assertAlmostEqual(fund["live_valuation"], 2.22)
        self.assertIsNone(fund["holdings"][0]["close_change"])
        self.assertEqual(fund["holdings"][0]["change"], 10.0)
        self.assertEqual(fund["holdings"][0]["live_price"], 111.5)
        self.assertEqual(fund["holdings"][0]["price_currency"], "USD")
        self.assertEqual(fund["holdings"][0]["change_basis"], "previous_close")

    def test_dataset_market_time_uses_us_quote_not_newer_asian_quote(self):
        products = [{"code": "A", "name": "Fund A", "master_code": "A"}]
        holdings = {
            "portfolios": {"A": {"holdings": [{"symbol": "NVDA", "weight": 20}]}}
        }
        quotes = self._quotes()
        quotes["NVDA"]["regular_as_of"] = "2026-08-24T20:00:00+00:00"
        quotes["285A.T"] = {
            **quotes["NVDA"],
            "currency": "JPY",
            "regular_as_of": "2026-08-25T04:15:00+00:00",
            "live_as_of": "2026-08-25T04:15:00+00:00",
            "exchange_timezone": "Asia/Tokyo",
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A"]), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]), \
             patch.object(api, "quote_observation_is_recent", return_value=True), \
             patch.object(api, "_qdii_session_from_quotes", return_value="a_share"):
            snapshot = api._qdii_v3_snapshot_from_quotes(quotes, holdings, "run-as-of")
        self.assertEqual(snapshot["market_as_of"], "2026-08-24T20:00:00+00:00")

    def test_post_market_exposes_close_and_post_market_reference(self):
        products = [{"code": "A", "name": "Fund A", "master_code": "A"}]
        holdings = {
            "portfolios": {
                "A": {"holdings": [{"symbol": "NVDA", "weight": 20}]}
            }
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A"]), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]), \
             patch.object(api, "_qdii_session_from_quotes", return_value="post_market"):
            snapshot = api._qdii_v3_snapshot_from_quotes(self._quotes(), holdings, "run-post")

        fund = snapshot["funds"][0]
        self.assertAlmostEqual(fund["close_valuation"], 2.22)
        self.assertAlmostEqual(fund["live_valuation"], 2.22)
        self.assertEqual(fund["holdings"][0]["close_change"], 10.0)
        self.assertEqual(fund["holdings"][0]["change"], 10.0)
        self.assertEqual(fund["holdings"][0]["close_price"], 110.0)
        self.assertEqual(fund["holdings"][0]["live_price"], 111.5)

    def test_undated_fallback_quote_cannot_make_snapshot_fresh(self):
        products = [{"code": "A", "name": "Fund A", "master_code": "A"}]
        holdings = {
            "portfolios": {"A": {"holdings": [{"symbol": "NVDA", "weight": 20}]}}
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A"]), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]):
            snapshot = api._qdii_v3_snapshot_from_quotes(self._quotes(status="partial"), holdings, "run-2")
        self.assertEqual(snapshot["status"], "partial")
        self.assertEqual(snapshot["fresh_quote_coverage"], 0)

    def test_missing_catalog_fund_keeps_dataset_partial(self):
        products = [
            {"code": "A", "name": "Fund A", "master_code": "A"},
            {"code": "B", "name": "Fund B", "master_code": "B"},
        ]
        holdings = {
            "portfolios": {"A": {"holdings": [{"symbol": "NVDA", "weight": 20}]}}
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A", "B"]), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]):
            snapshot = api._qdii_v3_snapshot_from_quotes(self._quotes(), holdings, "run-3")
        self.assertEqual(snapshot["fund_coverage"], 0.5)
        self.assertEqual(snapshot["status"], "partial")

    def test_declared_fof_is_visible_but_does_not_block_estimable_snapshot(self):
        products = [
            {"code": "A", "name": "Fund A", "master_code": "A"},
            {"code": "FOF", "name": "Fund of Funds", "master_code": "FOF"},
        ]
        holdings = {
            "portfolios": {"A": {"holdings": [{"symbol": "NVDA", "weight": 20}]}}
        }
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", ["A", "FOF"]), \
             patch.object(api, "QDII_V3_UNSUPPORTED_MASTER_CODES", {"FOF": "fund_of_funds"}), \
             patch.object(api, "_cache_get", return_value=[]), \
             patch.object(api, "_lkg_get", return_value=[]):
            snapshot = api._qdii_v3_snapshot_from_quotes(self._quotes(), holdings, "run-4")
        self.assertEqual(snapshot["status"], "fresh")
        self.assertEqual(snapshot["fund_coverage"], 1.0)
        fof = next(row for row in snapshot["funds"] if row["code"] == "FOF")
        self.assertEqual(fof["estimation_status"], "unsupported_fund_of_funds")
        self.assertIsNone(fof["close_valuation"])


class QDIISessionContractTests(unittest.TestCase):
    def test_prepre_at_china_noon_cannot_become_premarket(self):
        now = datetime(2026, 8, 25, 4, 15, tzinfo=ZoneInfo("UTC"))
        quotes = {
            "NVDA": {
                "market_state": "PREPRE",
                "live_session": "pre",
                "extended_as_of": "2026-08-25T04:15:00+00:00",
            }
        }
        self.assertEqual(api._qdii_session_from_quotes(quotes, now=now), "a_share")

    def test_premarket_requires_a_current_official_window_observation(self):
        now = datetime(2026, 8, 25, 8, 15, tzinfo=ZoneInfo("UTC"))
        stale = {
            "NVDA": {
                "market_state": "PRE",
                "live_session": "pre",
                "extended_as_of": "2026-08-24T08:15:00+00:00",
            }
        }
        current = {
            "NVDA": {
                "market_state": "PRE",
                "live_session": "pre",
                "extended_as_of": "2026-08-25T08:15:00+00:00",
            }
        }
        self.assertEqual(api._qdii_session_from_quotes(stale, now=now), "closed")
        self.assertEqual(api._qdii_session_from_quotes(current, now=now), "pre_market")


class QDIIPublicRouteTests(unittest.TestCase):
    def test_public_valuation_route_only_reads_snapshot(self):
        snapshot = {"schema_version": "3", "status": "fresh", "funds": [{"code": "A"}]}
        response = Response()
        with patch.object(api, "_cache_get", return_value=snapshot), \
             patch.object(api, "_yf_batch_quote_rows") as upstream:
            result = api.api_qdii_valuations(response)
        self.assertEqual(result["funds"], snapshot["funds"])
        self.assertEqual(result["access"]["membership_tier"], "MEMBER")
        self.assertFalse(result["access"]["is_vip"])
        self.assertEqual(response.headers["cache-control"], "private, no-store")
        self.assertEqual(response.headers["vary"], "Cookie")
        upstream.assert_not_called()

    def test_member_valuation_response_is_limited_to_first_twelve(self):
        snapshot = {
            "schema_version": "3",
            "status": "fresh",
            "funds": [{"code": f"F{i:02d}"} for i in range(20)],
        }
        with patch.object(api, "_cache_get", return_value=snapshot):
            result = api.api_qdii_valuations(Response())
        self.assertEqual(len(result["funds"]), api.QDII_FREE_FUND_LIMIT)
        self.assertEqual(result["access"]["total_count"], 20)
        self.assertEqual(result["access"]["locked_count"], 8)
        self.assertEqual(result["access"]["visible_codes"], [f"F{i:02d}" for i in range(12)])

    def test_vip_valuation_response_keeps_complete_snapshot(self):
        snapshot = {
            "schema_version": "3",
            "status": "fresh",
            "funds": [{"code": f"F{i:02d}"} for i in range(20)],
        }
        request = object()
        with patch.object(api, "_cache_get", return_value=snapshot), \
             patch.object(api.wise_auth, "optional_user", return_value={"membership_tier": "VIP"}):
            result = api.api_qdii_valuations(Response(), request)
        self.assertEqual(len(result["funds"]), 20)
        self.assertTrue(result["access"]["is_vip"])
        self.assertEqual(result["access"]["locked_count"], 0)

    def test_public_route_does_not_rebuild_when_no_snapshot_exists(self):
        with patch.object(api, "_cache_get", return_value=None), \
             patch.object(api, "_lkg_get", return_value=None), \
             patch.object(api, "_yf_batch_quote_rows") as upstream:
            result = api.api_qdii_valuations(Response())
        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["funds"], [])
        upstream.assert_not_called()

    def test_complete_lkg_is_preferred_over_newer_partial_diagnostic(self):
        lkg = {"schema_version": "3", "status": "fresh", "funds": [{"code": "A"}]}
        partial = {"schema_version": "3", "status": "partial", "funds": [{"code": "B"}]}

        def cache_get(key):
            if key == api.QDII_V3_PARTIAL_VALUATIONS_KEY:
                return partial
            return None

        with patch.object(api, "_cache_get", side_effect=cache_get), \
             patch.object(api, "_lkg_get", return_value=lkg):
            result = api.api_qdii_valuations(Response())
        self.assertEqual(result["status"], "stale")
        self.assertEqual(result["funds"], [{"code": "A"}])

    def test_public_holdings_force_parameter_never_calls_provider(self):
        products = [{"code": "A", "name": "Fund A", "master_code": "A"}]
        payload = {
            "status": "fresh",
            "portfolios": {
                "A": {
                    "report_date": "2026-06-30",
                    "source": "test",
                    "holdings": [{"symbol": "NVDA", "weight": 10}],
                }
            },
        }
        with patch.object(api, "QDII_V3_CODES", ["A"]), \
             patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "_qdii_v3_holdings_payload", return_value=payload), \
             patch.object(api, "_qdii_verified_latest_portfolio") as upstream:
            result = api.api_qdii_holdings("A", Response(), force=True)
        self.assertEqual(result["status"], "fresh")
        upstream.assert_not_called()

    def test_locked_holdings_require_vip_membership(self):
        products = [
            {"code": f"F{i:02d}", "name": f"Fund {i}", "master_code": f"F{i:02d}"}
            for i in range(13)
        ]
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", {row["code"] for row in products}):
            with self.assertRaises(HTTPException) as raised:
                api.api_qdii_holdings("F12", Response())
        self.assertEqual(raised.exception.status_code, 403)

    def test_vip_can_read_holdings_after_the_free_limit(self):
        products = [
            {"code": f"F{i:02d}", "name": f"Fund {i}", "master_code": f"F{i:02d}"}
            for i in range(13)
        ]
        payload = {
            "status": "fresh",
            "updated_at": "2026-10-10T00:00:00+00:00",
            "portfolios": {
                "F12": {"report_date": "2026-09-30", "source": "test", "holdings": [{"symbol": "NVDA", "weight": 10}]},
            },
        }
        request = object()
        with patch.object(api, "QDII_V3_PRODUCTS", products), \
             patch.object(api, "QDII_V3_CODES", {row["code"] for row in products}), \
             patch.object(api, "_qdii_v3_holdings_payload", return_value=payload), \
             patch.object(api.wise_auth, "optional_user", return_value={"membership_tier": "VIP"}):
            result = api.api_qdii_holdings("F12", Response(), request)
        self.assertEqual(result["holdings"][0]["symbol"], "NVDA")


class QDIIHoldingCronTests(unittest.TestCase):
    def test_holdings_cron_refreshes_only_its_bounded_batch(self):
        portfolio = {
            "master_code": "A",
            "report_date": "2026-06-30",
            "source": "test",
            "holdings": [{"symbol": "NVDA", "weight": 10}],
        }
        with patch.object(api, "QDII_V3_MASTER_CODES", ["A", "B", "C", "D"]), \
             patch.object(api, "_require_job_secret"), \
             patch.object(api, "_acquire_job_lock", return_value="token"), \
             patch.object(api, "_release_job_lock"), \
             patch.object(api, "_qdii_v3_holdings_payload", return_value={}), \
             patch.object(api, "_qdii_verified_latest_portfolio", return_value=portfolio) as fetcher, \
             patch.object(api, "_publish_cache", return_value=True):
            result = api.cron_qdii_holdings(0, authorization="Bearer test")
        self.assertTrue(result["ok"])
        self.assertEqual(result["selected"], ["A"])
        fetcher.assert_called_once_with("A")


class QDIIQuoteCronTests(unittest.TestCase):
    def _holdings(self):
        return {
            "status": "fresh",
            "portfolios": {
                "A": {
                    "report_date": "2026-06-30",
                    "holdings": [{"symbol": "NVDA", "weight": 10}],
                }
            },
        }

    def test_partial_snapshot_never_overwrites_permanent_lkg(self):
        partial = {
            "status": "partial",
            "session": "weekend",
            "quote_count": 1,
            "required_quote_count": 1,
            "fresh_quote_coverage": 0.0,
            "fund_coverage": 1.0,
        }
        with patch.object(api, "_require_job_secret"), \
             patch.object(api, "_acquire_job_lock", return_value="token"), \
             patch.object(api, "_release_job_lock"), \
             patch.object(api, "_qdii_v3_holdings_payload", return_value=self._holdings()), \
             patch.object(api, "_yf_batch_quote_rows", return_value={"NVDA": {}}), \
             patch.object(api, "_qdii_fill_missing_quotes", side_effect=lambda symbols, quotes, deadline=None: quotes), \
             patch.object(api, "_qdii_v3_snapshot_from_quotes", return_value=partial), \
             patch.object(api, "_cache_set", return_value=True) as cache_set, \
             patch.object(api, "_publish_cache", return_value=True) as publish, \
             patch.object(api, "_lkg_set", return_value=True) as lkg_set:
            with self.assertRaises(HTTPException) as raised:
                api.cron_qdii_quotes(authorization="Bearer test")
        self.assertEqual(raised.exception.status_code, 503)
        publications=[call for call in cache_set.call_args_list if not call.args[0].startswith('wiseticks:jobs:')]
        self.assertEqual(len(publications), 2)
        self.assertEqual(publications[1].args[0], api.QDII_V3_PARTIAL_VALUATIONS_KEY)
        publish.assert_not_called()
        lkg_set.assert_not_called()

    def test_redis_publish_failure_is_visible_to_scheduler(self):
        fresh = {
            "status": "fresh",
            "session": "weekend",
            "quote_count": 1,
            "required_quote_count": 1,
            "fresh_quote_coverage": 1.0,
            "fund_coverage": 1.0,
        }
        with patch.object(api, "_require_job_secret"), \
             patch.object(api, "_acquire_job_lock", return_value="token"), \
             patch.object(api, "_release_job_lock"), \
             patch.object(api, "_qdii_v3_holdings_payload", return_value=self._holdings()), \
             patch.object(api, "_yf_batch_quote_rows", return_value={"NVDA": {}}), \
             patch.object(api, "_qdii_fill_missing_quotes", side_effect=lambda symbols, quotes, deadline=None: quotes), \
             patch.object(api, "_qdii_v3_snapshot_from_quotes", return_value=fresh), \
             patch.object(api, "_cache_set", return_value=False), \
             patch.object(api, "_publish_cache", return_value=True), \
             patch.object(api, "_lkg_set", return_value=True), \
             patch.object(api, "_cache_delete"):
            with self.assertRaises(HTTPException) as raised:
                api.cron_qdii_quotes(authorization="Bearer test")
        self.assertEqual(raised.exception.status_code, 503)

    def test_expired_global_deadline_does_not_start_provider_calls(self):
        with patch.object(api.time, "monotonic", return_value=100.0), \
             patch.object(api, "_get") as get:
            result = api._yf_batch_quote_rows(["NVDA"], deadline=99.0)
        self.assertEqual(result, {})
        get.assert_not_called()


if __name__ == "__main__":
    unittest.main()
