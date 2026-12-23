from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import refresh


class SnapshotTests(TestCase):
    def test_older_issuance_survives_missing_rows_and_sparse_refresh(self):
        old = dict(id="example-1", symbol="ABC", name="Example", currency="USD",
                   expectedDate="2026-12-22", status="upcoming", priceLow=12,
                   source="Calendar", sourceUrl="https://example.org/old")
        for incoming in ([], [dict(old, priceLow=None)], [dict(old, symbol=None)],
                         [dict(old, symbol="TBD")], [dict(old, sourceUrl="https://")]):
            warnings = []
            row, = refresh.merge_records([old], incoming, "2026-12-23", warnings)
            self.assertEqual(row, dict(old, status="unconfirmed"))
            self.assertEqual(bool(warnings), bool(incoming))
        confirmed = dict(old, listingDate="2026-12-24", status="listed", price=13)
        row, = refresh.merge_records([old], [confirmed], "2026-12-25")
        self.assertEqual(row["status"], "listed")
        self.assertEqual(row["price"], 13)

    def test_aged_plan_is_not_a_listing(self):
        expected = {"expectedDate": "2026-10-01", "status": "upcoming"}
        self.assertEqual(refresh.status_for(expected, "2026-12-18"), "unconfirmed")
        window = {"applyDate": "2026-12-18", "applyEndDate": "2026-12-23"}
        self.assertEqual(refresh.status_for(window, "2026-12-20"), "subscription")
        self.assertEqual(refresh.status_for(window, "2026-12-24"), "unconfirmed")
        window.update({"expectedDate": "2026-12-29", "expectedDateKind": "listing"})
        self.assertEqual(refresh.status_for(window, "2026-12-24"), "upcoming")
        self.assertEqual(refresh.status_for(window, "2026-12-30"), "unconfirmed")

    def test_cn_board_and_real_first_day_field(self):
        row = refresh.normalize_cn({
            "SECURITY_CODE": "688845", "SECURITY_NAME_ABBR": "样本",
            "TRADE_MARKET": "上海证券交易所", "LISTING_DATE": "2026-12-10 00:00:00",
            "ISSUE_PRICE": 10, "TOTAL_ISSUE_NUM": 1234.56, "LD_CLOSE_CHANGE": 12.45,
            "ONLINE_ES_MULTIPLE": 55.5, "LATELY_PRICE": 13,
        }, "2026-12-18")
        self.assertEqual(row["board"], "科创板")
        self.assertEqual(row["sharesOffered"], 12345600)
        self.assertEqual(row["firstDayGain"], 12.45)
        self.assertEqual(row["subscriptionMultiple"], 55.5)
        self.assertNotIn("latestPrice", row)

    def test_nasdaq_never_promotes_pricing_date_to_listing(self):
        source = {"id": "existing-deal", "companyName": "Example", "symbol": "EX",
                  "expectedDate": "2026-07-31", "priceLow": 10, "priceHigh": 10}
        result = refresh.normalize_nasdaq(source, "priced", "2026-12-18")
        self.assertEqual(result["status"], "priced")
        self.assertEqual(result["expectedDate"], "2026-07-31")
        self.assertTrue(result["pricingConfirmedByCategory"])
        self.assertNotIn("pricingDate", result)
        self.assertNotIn("listingDate", result)
        source["pricedDate"] = "07/30/2026"
        result = refresh.normalize_nasdaq(source, "priced", "2026-12-18")
        self.assertEqual(result["pricingDate"], "2026-07-30")
        self.assertEqual(result["expectedDate"], "2026-07-31")
        source["symbol"] = "TBD"
        result = refresh.normalize_nasdaq(source, "priced", "2026-12-18")
        self.assertEqual(result["status"], "unconfirmed")
        self.assertNotIn("symbol", result)
        self.assertNotIn("pricingDate", result)

    def test_cn_sparse_refresh_cannot_erase_issued_price_and_first_day_gain(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "cn.json"
            previous_row = refresh.normalize_cn({
                "SECURITY_CODE": "920113", "SECURITY_NAME_ABBR": "样本", "LISTING_DATE": "2026-12-01",
                "ISSUE_PRICE": 32.52, "LD_CLOSE_CHANGE": 35.5166, "TOTAL_ISSUE_NUM": 1000,
            }, "2026-12-18", "2026-12-17T00:00:00Z")
            previous = {"market": "cn", "source": "来源", "sourceUrl": refresh.CN_PAGE, "status": "ok",
                        "updatedAt": "2026-12-17T00:00:00Z", "records": [previous_row]}
            refresh.atomic_write(path, previous)
            sparse = refresh.normalize_cn({"SECURITY_CODE": "920113", "SECURITY_NAME_ABBR": "样本",
                "LISTING_DATE": "2026-12-01"}, "2026-12-18", "2026-12-18T00:00:00Z")
            with patch.object(refresh, "refresh_cn", return_value=([sparse], "东方财富", refresh.CN_PAGE, [])):
                self.assertFalse(refresh.refresh_market("cn", Path(directory)))
            result = refresh.read_json(path)
            row = result["records"][0]
            self.assertEqual(row["price"], 32.52)
            self.assertEqual(row["firstDayGain"], 35.5166)
            self.assertEqual(row["sharesOffered"], 10000000)
            self.assertEqual(row["retainedFields"]["price"], "2026-12-17T00:00:00Z")
            self.assertEqual(result["updatedAt"], previous["updatedAt"])
            self.assertEqual(result["status"], "stale")
            self.assertIn("沿用可核实旧值", result["warning"])
            refresh.validate_snapshot(result, "cn")

    def test_market_coverage_detects_duplicates_or_abnormally_small_batch(self):
        previous = [{"id": str(i)} for i in range(500)]
        incoming = [{"id": "1"}] * 500
        self.assertTrue(refresh.coverage_warnings("cn", previous, incoming, "2026-12-18"))
        self.assertFalse(refresh.coverage_warnings("cn", previous, previous, "2026-12-18"))

    def test_hk_report_matching_and_close_date_validation(self):
        content = b'''<html><pre>DATE: 16 DEC 2026 (WEDNESDAY)
        <a name = "quotations">QUOTATIONS</a>
        CODE NAME OF STOCK CUR PRV.CLO./ ASK/ HIGH/ SHARES TRADED/
                              CLOSING BID LOW TURNOVER ($)
          2649 ALSCO POOLING HKD TRADING SUSPENDED
          2650 ZHIDA TECH HKD 4.815 4.99 5.18 10,435,250
                              4.99 4.985 4.82 52,442,074
          7682 JPJ TCM HKD N/A 1.235 1.325 61,350,448
                               1.235 1.23 1.155 78,289,835
        <a name = "sales_all">SALES RECORDS FOR ALL STOCKS</a>
        </pre></html>'''
        record = {"id": "07682", "symbol": "07682", "status": "listed",
                  "listingDate": "2026-12-16", "price": 1.32}
        self.assertEqual(refresh.parse_hk_daily_closes(content, "2026-12-16"),
                         {"02650": 4.99, "07682": 1.235})
        refresh.enrich_hk_closes([record], "2026-12-16", content)
        self.assertEqual(record["firstDayClose"], 1.235)
        self.assertAlmostEqual(record["firstDayGain"], -6.439394)
        self.assertEqual(record["latestPriceAsOf"], "2026-12-16")
        with self.assertRaises(ValueError):
            refresh.parse_hk_daily_closes(content, "2026-12-17")

    def test_hk_history_rejects_wrong_quote_day_and_gain_and_survives_next_refresh(self):
        stock = {"id":"00977","name":"Test","symbol":"00977","exchange":"HKEX",
                 "sourceUrl":"https://www.hkex.com.hk/","status":"listed","currency":"HKD",
                 "listingDate":"2026-12-08","price":10}
        history = dict(stock, firstDayClose=12, firstDayGain=20, firstDayAsOf="2026-12-08",
                       firstDaySourceUrl=refresh.hk_quote_url("2026-12-08"))
        merged = refresh.merge_records([history], [stock], "2026-12-18")
        self.assertEqual(merged[0]["firstDayGain"], 20)
        data = {"market":"hk","status":"ok","records":merged}
        refresh.validate_snapshot(data, "hk")
        for bad in ({"firstDayAsOf":"2026-12-09"},{"firstDayGain":0},{"firstDaySourceUrl":""}):
            with self.assertRaises(ValueError):
                refresh.validate_snapshot(dict(data, records=[dict(history, **bad)]), "hk")

    def test_failed_source_preserves_previous_success(self):
        with TemporaryDirectory() as directory:
            output = Path(directory)
            path = output / "cn.json"
            previous = {"market": "cn", "source": "来源", "sourceUrl": "https://example.org",
                        "updatedAt": "2026-12-17T00:00:00Z", "records": [{"id": "001000", "symbol": "001000",
                        "name": "样本", "status": "listed", "listingDate": "2026-12-10", "price": 10}]}
            refresh.atomic_write(path, previous)
            with patch.object(refresh, "refresh_cn", side_effect=ValueError("temporary source error")):
                self.assertFalse(refresh.refresh_market("cn", output))
            result = refresh.read_json(path)
            self.assertEqual(result["updatedAt"], previous["updatedAt"])
            self.assertEqual(result["records"], previous["records"])
            self.assertEqual(result["status"], "stale")
            self.assertEqual(path.stat().st_mode & 0o777, 0o644)

    def test_merge_preserves_quote_history_and_subscription_terms(self):
        old = {"id": "09875", "symbol": "09875", "exchange": "HKEX", "status": "subscription",
               "source": "港交所全球发售招股章程", "sourceUrl": "https://example.org/prospectus",
               "lotSize": 100, "applyDate": "2026-12-18", "priceLow": 25}
        incoming = {"id": "09875", "symbol": "09875", "exchange": "HKEX", "status": "listed",
                    "listingDate": "2026-12-29", "price": 30, "retrievedAt": "2026-12-29T00:00:00Z"}
        row = refresh.merge_records([old], [incoming], "2026-12-29")[0]
        self.assertEqual(row["lotSize"], 100)
        self.assertEqual(row["price"], 30)
        self.assertEqual(row["prospectusSourceUrl"], "https://example.org/prospectus")
