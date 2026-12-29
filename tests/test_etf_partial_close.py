import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

from fastapi import Response
import api.index as api


class PartialCloseTests(unittest.TestCase):
    def setUp(self):
        self.clock = datetime.fromisoformat('2026-12-29T16:00:00+08:00')
        self.cache = {}
        self.ttls = {}
        self.good = dict(code="513300", market_price=1.70, nav=1.60,
                         quote_as_of="2026-12-29T15:00:00+08:00", nav_date="2026-12-28",
                         quote_status="fresh", nav_status="fresh", data_status="fresh")
        self.good.update(api.classify_etf_premium(1.70, 1.60, self.good["quote_as_of"], self.good["nav_date"]))
        self.bad = {**self.good, "code":"513100", "nav_date":"2026-12-25",
                    "premium_nav_as_of":"2026-12-25", "premium_alignment":"misaligned",
                    "data_status":"partial", "premium_status":"misaligned"}

        def put(key, rows, ttl):
            self.cache[key] = rows
            self.ttls[key] = ttl
            return True

        for key, func in {
            "_cache_get": self.cache.get, "_cache_set": put,
            "_china_now": lambda: self.clock, "_get_redis": lambda: None,
            "_lkg_set": lambda *args: self.fail("partial close must not write permanent storage"),
        }.items():
            mocked = patch.object(api, key, func)
            mocked.start()
            self.addCleanup(mocked.stop)

    def test_hold_valid_rows_but_allow_recovery_and_expire_by_session(self):
        self.assertFalse(api._store_snapshot("etfs", [self.good,self.bad], "partial", 3600))
        self.assertEqual(self.ttls["etfs"], 35*3600)
        self.assertEqual(self.ttls[api.RECOVERY_GATE_PREFIX+"etfs"],300)
        self.clock += timedelta(minutes=10)
        with (patch.object(api,"_recovery_gate_active",return_value=False),
              patch.object(api,"_acquire_job_lock",return_value="test"),
              patch.object(api,"_release_job_lock"),
              patch.object(api,"_build_etfs",return_value=([dict(self.bad, code="513300"),self.bad],"partial")) as retry):
            result=api.get_etfs(Response())
            retry.assert_called_once()
        self.assertEqual(self.ttls["etfs"],35*3600-600)
        self.assertEqual(result["status"],"partial")
        self.assertEqual(result["data"][0]["nav_date"],"2026-12-28")
        with patch.object(api,"_recovery_gate_active",return_value=True):
            current=api.get_etfs(Response())
            self.assertEqual(current["status"],"partial")
            self.assertEqual([r["premium_status"] for r in current["data"]],["fresh","misaligned"])
            self.clock += timedelta(days=1)
            previous=api.get_etfs(Response())
            self.assertEqual(previous["status"],"stale")
            self.assertTrue(all(r["premium_status"]=="stale" for r in previous["data"]))

    def test_invalid_rows_do_not_extend_or_promote(self):
        for change in [{"premium":7},{"nav_status":"stale"},{"nav_date":"2026-12-25"},
                       {"premium_basis":"other"},{"nav":None},{"quote_as_of":"2026-12-28"}]:
            api._retain_etf_partial([{**self.good, **change}],[])
            self.assertEqual(self.ttls["etfs"],300)
        api._store_snapshot("funds_sp500_passive", [self.good], "partial", 30000)
        self.assertEqual(self.ttls["funds_sp500_passive"],300)

    def test_later_nav_wins_and_retry_failure_keeps_complete_row(self):
        new = dict(self.good,nav_date="2026-12-29",premium_nav_as_of="2026-12-29",premium_alignment="aligned")
        first = api._retain_etf_partial([new], [self.good])
        for incoming in [[], [self.good]]:
            saved = api._retain_etf_partial(incoming,first)
            self.assertEqual(saved[0]["nav_date"],"2026-12-29")

    def test_recovery_tolerates_bad_rows_without_crossing_codes(self):
        broken = [None, 7, {}, "not a row", [], {"code": ["513300"]}]
        for field, value in [("nav_date", "2026-02-30"), ("nav_date","2026-12-28junk"),
                             ("quote_as_of", "9999-12-31T23:59:59-08:00"),
                             ("premium", float("inf")), ("nav",float("nan")),
                             ("market_price", 10**800), ("premium", True)]:
            broken.append({**self.good, field:value})
        for row in broken:
            self.assertIsNone(api._etf_close_key(row,"2026-12-29"))
        retained=api._retain_etf_partial([None, self.bad],broken+[self.good])
        self.assertEqual([(r["code"],r["nav_date"]) for r in retained],
                         [("513100","2026-12-25"),("513300","2026-12-28")])
