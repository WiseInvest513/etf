from datetime import date, datetime, timedelta
from unittest import TestCase
from zoneinfo import ZoneInfo

import requests

import enrich as e


TODAY = date(2026, 12, 18)
STAMP = "2026-12-18T01:00:00+00:00"
US = dict(id="sec-42", symbol="KACQU", name="Kartoon Studios Acquisition Corp", currency="USD",
          status="priced", exchange="New York Stock Exchange", securityType="SPAC unit",
          price=10, filingDate="2026-12-15")
HK = dict(id="01234", symbol="01234", name="Example", currency="HKD", status="listed",
          exchange="HKEX", listingDate="2026-12-10", price=10, sourceUrl="https://www2.hkexnews.hk/report")
CN = dict(HK, id="920113", symbol="920113", exchange="北京证券交易所", currency="CNY",
          firstDayGain=20, sourceUrl="https://data.eastmoney.com/xg/xg/default.html")


def epoch(day):
    return int(datetime(2026, 12, day, 9, 30, tzinfo=ZoneInfo("America/New_York")).timestamp())


def yahoo(**options):
    meta = dict(symbol="KACQ-UN", instrumentType="EQUITY", longName=US["name"], exchangeName="NYQ",
                firstTradeDate=epoch(16), exchangeTimezoneName="America/New_York", currency="USD")
    meta.update(options)
    quote = dict(close=[10.0100002], volume=[5420741], low=[10], high=[10.05])
    return {"chart": {"result": [{"meta": meta, "timestamp": [epoch(16)], "indicators": {"quote": [quote]}}]}}


def candles():
    return [[f"2026-12-{day}", 10, 12, 13, 9, 100] for day in (10, 11, 14, 15, 16, 17, 18)]


def tencent(bars=None):
    return {"code": 0, "data": {"hk01234": {
        "qt": {"hk01234": [100, "Example", "01234"]},
        "day": bars if bars is not None else candles()}}}


def parse(market, row, payload, today=TODAY):
    return e.snapshot(market, row, today, e.source(market, row, today, 0), payload, STAMP)


class EnrichmentTests(TestCase):
    def test_confirmed_trade_date_not_filing_or_pricing_date(self):
        result = parse("us", US, yahoo())
        self.assertEqual(result["listingDate"], "2026-12-16")
        self.assertIn("/KACQ-UN?", result["listingSourceUrl"])
        self.assertEqual((result["firstDayClose"], result["firstDayGain"]), (10.01, .1))
        self.assertEqual(list(result["milestones"]), ["1"])
        e.check_record("us", result)
        self.assertNotIn("listingDate", US)

    def test_reject_symbol_reuse_other_venue_or_unmatched_first_bar(self):
        for mismatch in (dict(longName="Kartoon Studios Acquisition Corp II"), dict(symbol="KACQ"),
                         dict(firstTradeDate=epoch(15)), dict(currency="CAD"), dict(exchangeName="NMS")):
            with self.subTest(mismatch=mismatch), self.assertRaises(ValueError):
                parse("us", US, yahoo(**mismatch))
        with self.assertRaises(ValueError):
            parse("us", dict(US, filingDate="2024-12-15"), yahoo())
        with self.assertRaises(ValueError):
            parse("us", US, yahoo(), date(2026, 12, 16))
        data = yahoo()
        data["chart"]["result"][0]["events"] = {"splits": {"1": {"splitRatio": "10:1"}}}
        with self.assertRaises(ValueError):
            parse("us", US, data)

    def test_session_count_excludes_weekend_zero_volume_and_today(self):
        bars = candles()
        bars[2][-1] = 0
        result = parse("hk", HK, tencent(bars))
        self.assertEqual(result["milestones"]["5"]["date"], "2026-12-17")
        bars[1][-1] = 0
        self.assertEqual(list(parse("hk", HK, tencent(bars))["milestones"]), ["1"])
        bars[1][-1] = None
        self.assertEqual(list(parse("hk", HK, tencent(bars))["milestones"]), ["1"])

    def test_all_four_milestones_in_order(self):
        days = [date(2026, 1, 5) + timedelta(days=n) for n in range(160)]
        bars = [[d.isoformat(), 10, 10, 11, 9, 200] for d in days if d.weekday() < 5]
        item = parse("hk", dict(HK, listingDate=bars[0][0]), tencent(bars))
        self.assertEqual(list(item["milestones"]), ["1", "5", "30", "90"])
        self.assertEqual(item["milestones"]["90"]["date"], bars[89][0])
        item["milestones"]["30"]["gain"] = 30
        with self.assertRaises(ValueError):
            e.check_record("hk", item)

    def test_hk_official_close_has_priority_and_conflicts_fail_closed(self):
        official = dict(HK, firstDayGain=20, firstDayClose=12,
                        firstDaySourceUrl="https://www.hkex.com.hk/report")
        self.assertEqual(parse("hk", official, tencent())["firstDaySourceUrl"], official["firstDaySourceUrl"])
        with self.assertRaises(ValueError):
            parse("hk", dict(official, firstDayClose=11), tencent())
        with self.assertRaises(ValueError):
            parse("hk", HK, tencent(candles()[1:]))

    def test_cn_uses_independent_issuance_return_and_rejects_other_ticker(self):
        values = [dict(day=b[0], close=b[2], high=b[3], low=b[4], volume=b[5]) for b in candles()]
        self.assertEqual(parse("cn", CN, values)["firstDayGain"], 20)
        with self.assertRaises(ValueError):
            parse("cn", dict(CN, firstDayGain=0), values)
        with self.assertRaises(ValueError):
            e.snapshot("cn", CN, TODAY, e.SINA + "bj920119&scale=240", values, STAMP)

    def test_rotation_quota_backoff_and_request_failure(self):
        rows = [HK, dict(HK, symbol="00001", id="00001", listingDate="2026-12-09")]
        calls = []

        def offline(url):
            calls.append(url)
            raise requests.Timeout()

        state = e.update("hk", rows, {}, TODAY, STAMP, 1, offline, 0)
        self.assertEqual(state["stats"]["status"], "unavailable")
        self.assertEqual(len(calls), 1)
        self.assertIn("01234", calls[0])
        e.update("hk", rows, state, TODAY, STAMP, 1, offline, 0)
        self.assertEqual(len(calls), 2)
        self.assertIn("00001", calls[1])

    def test_failure_and_incomplete_refresh_do_not_erase_prices(self):
        original = parse("hk", HK, tencent())

        def offline(url):
            raise requests.Timeout()

        for acquire in (offline, lambda url: (url, tencent(candles()[:1]))):
            result = e.update("hk", [HK], {"records": {HK["id"]: original}}, TODAY, STAMP, 1, acquire, 0)
            self.assertEqual(result["records"][HK["id"]], original)
        changed = e.update("hk", [dict(HK, name="Different")], result, TODAY, STAMP, 0, offline, 0)
        self.assertFalse(changed["records"])

    def test_plans_and_unpriced_records_never_qualified(self):
        self.assertFalse(e.eligible("us", dict(US, status="unconfirmed"), TODAY))
        self.assertFalse(e.eligible("us", dict(US, price=None), TODAY))
        self.assertFalse(e.eligible("us", dict(US, symbol="INC?"), TODAY))
        self.assertFalse(e.eligible("hk", dict(HK, listingDate=None), TODAY))

    def test_unverified_legacy_calendar_is_never_used_instead_of_confirmed_trading_day(self):
        legacy = dict(US, legacyDateUnverified=True, expectedDate="2026-12-15")
        legacy.pop("filingDate")
        with self.assertRaises(ValueError):
            parse("us", legacy, yahoo())
        self.assertFalse(e.matching(legacy, parse("us", US, yahoo())))
        matching = dict(legacy, expectedDate="2026-12-16")
        self.assertEqual(parse("us", matching, yahoo())["listingDate"], "2026-12-16")

    def test_joint_offering_price_not_applied_to_distributed_security(self):
        distribution = dict(US, id="1299328-117295", symbol="PS", name="PERSHING SQUARE INC.", price=50)
        self.assertFalse(e.eligible("us", distribution, TODAY))

    def test_retry_source_rotation_and_bounded_requests(self):
        self.assertTrue(e.source("hk", HK, TODAY, 0).startswith(e.TENCENT))
        self.assertTrue(e.source("hk", HK, TODAY, 1).startswith(e.YAHOO))
        self.assertTrue(e.source("hk", HK, TODAY, 2).startswith(e.TENCENT))
        calls = []

        def limited(url):
            calls.append(url)
            response = requests.Response()
            response.status_code = 429
            raise requests.HTTPError(response=response)

        rows = [HK, dict(HK, id="00001", symbol="00001")]
        stats = e.update("hk", rows, {}, TODAY, STAMP, 12, limited, 0)["stats"]
        self.assertEqual(len(calls), 1)
        self.assertEqual(stats["errors"], 1)

    def test_completed_series_skipped(self):
        row = dict(HK, listingDate="2026-01-05")
        days = [date(2026, 1, 5) + timedelta(days=n) for n in range(160)]
        bars = [[d.isoformat(), 10, 10, 11, 9, 200] for d in days if d.weekday() < 5]
        item = parse("hk", row, tencent(bars))
        state = e.update("hk", [row], {"records": {row["id"]: item}}, TODAY, STAMP, 5,
                         lambda url: self.fail("unexpected network call"), 0)
        self.assertEqual(state["stats"]["day90"], 1)
        self.assertEqual(state["stats"]["checked"], 0)
