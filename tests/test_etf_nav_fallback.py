import json
import unittest
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import patch

import api.index as api


class EtfNavFallbackTests(unittest.TestCase):
    code = "159501"
    close = "2026-12-29"
    primary = {"FCODE":"159501","DWJZ":"1.7552","FSRQ":"2026-12-25","RZDF":"1","SYL_1N":"13"}
    quote = {"quote_as_of":"2026-12-29T15:35:00+08:00","market_price":2.066,"market_change_pct":0.2}

    def script(self, code="159501", values=(1.7505,), date="2026-12-28"):
        at = int(datetime.fromisoformat(date+"T00:00:00+08:00").timestamp()*1000)
        trend = [{"x":at,"y":v,"equityReturn":-0.3} for v in values]
        return f'var fS_code = "{code}"; var Data_netWorthTrend = {json.dumps(trend)};'

    def build(self, *, primary=None, text=None, remaining=True):
        with (
            patch.object(api,"_lkg_get",return_value=[]),
            patch.object(api,"_china_now",return_value=datetime.fromisoformat("2026-12-29T19:30:00+08:00")),
            patch.object(api,"STATIC_ETFS",[{"code":self.code}]),
            patch.object(api,"fetch_etfs_sina_batch",return_value={self.code:self.quote}),
            patch.object(api,"_fetch_tracking_error",return_value=None),
            patch.object(api,"_fetch_basic_information",return_value=primary or self.primary),
            patch.object(api,"_get",return_value=SimpleNamespace(ok=True,text=text or self.script())) as get,
            patch.object(api.time,"monotonic",side_effect=None if remaining else [0,1,23],return_value=1),
        ):
            rows, _ = api._build_etfs()
            return rows[0],get

    def test_complete_but_old_nav_uses_one_nonqueued_optional_request(self):
        row,get=self.build()
        get.assert_called_once()
        self.assertEqual(get.call_args.kwargs["retries"],0)
        self.assertEqual(get.call_args.kwargs["_queue_timeout"],0)
        self.assertFalse(get.call_args.kwargs["allow_redirects"])
        self.assertEqual((row["nav_date"],row["nav"],row["premium"]),("2026-12-28",1.7505,18.02))
        self.assertEqual(row["nav_source"],"eastmoney_pingzhongdata")
        self.assertEqual(row["premium_alignment"],"expected_lag")
        self.assertEqual(row["rolling_1y_as_of"],"2026-12-25")
        self.assertEqual(row["day_change_as_of"],"2026-12-25")

    def test_missing_field_reuses_the_existing_single_request(self):
        row,get=self.build(primary={**self.primary,"RZDF":None})
        get.assert_called_once()
        self.assertEqual(row["nav_date"],"2026-12-28")
        self.assertEqual(row["day_change_as_of"],"2026-12-28")
        self.assertEqual(row["day_change"],-0.3)

    def test_old_primary_survives_conflicting_invalid_missing_or_future_nav(self):
        for text in [self.script("513500"), self.script(values=(1.7,1.8)), self.script(values=(None,)),
                     self.script(date="2026-12-25"), self.script(date="2026-12-30"),
                     self.script(date="2026-12-24"), self.script(values=(0,)),
                     self.script().replace('var fS_code = "159501";','')]:
            row,get=self.build(text=text)
            get.assert_called_once()
            self.assertEqual((row["nav"],row["nav_date"],row["premium_status"]),(1.7552,"2026-12-25","misaligned"))

    def test_no_request_when_already_aligned_or_budget_is_exhausted(self):
        for day in ["2026-12-28","2026-12-29"]:
            row,get=self.build(primary={**self.primary,"FSRQ":day})
            get.assert_not_called()
            self.assertEqual(row["nav_date"],day)
        row,get=self.build(remaining=False)
        get.assert_not_called()
        self.assertEqual(row["nav_date"],"2026-12-25")
        with patch.object(api,"_get") as http:
            self.assertIsNone(api._fetch_pingzhong_daily(self.code,verify_etf=True,deadline=0))
            http.assert_not_called()

    def test_stored_nav_conflict_and_primary_priority(self):
        first=api._normalize_basic_information(self.code,self.primary)
        fallback=api._parse_pingzhong_daily(self.code,self.script(),verify_etf=True)
        previous={"nav_date":"2026-12-28","nav":2.0}
        for change in [{"code":"513870"},{"nav":None},{"nav_date":"2026-02-30"},{"nav":float("nan")}]:
            self.assertIs(api._etf_nav_update(self.code,first,{**fallback,**change},self.close,None),first)
        self.assertIs(api._etf_nav_update(self.code,first,fallback,self.close,previous),first)
        with patch.object(api,"_fetch_basic_information",return_value=self.primary), patch.object(api,"_fetch_pingzhong_daily") as other:
            self.assertEqual(api._fetch_daily_snapshot(self.code)["nav"],1.7552)
            other.assert_not_called()
