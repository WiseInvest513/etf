import json
from datetime import datetime, timedelta
import unittest
from unittest.mock import patch

import api.index as api
from api.wise_etf import etf_history as history


class Archive:
    def __init__(self):
        self.store = {}
        self.writes = 0
        self.conflict = None

    def mget(self, *keys):
        return [self.store.get(k) for k in keys]

    def eval(self, script, *, keys, args):
        assert script == api._PREMIUM_CAS
        if self.conflict:
            self.store[keys[1]] = self.conflict
            self.conflict = None
        if any((self.store.get(k) or "") != args[i] for i, k in enumerate(keys)):
            return 0
        assert int(args[4]) == 12 * 3600
        self.store[keys[0]] = args[3]
        if args[5] == "complete":
            self.store[keys[1]] = args[3]
            self.store.pop(keys[2], None)
        else:
            self.store[keys[2]] = args[3]
        self.writes += 1
        return 1


class RollingTest(unittest.TestCase):
    code = '513300'
    def setUp(self):
        self.cache = Archive()
        for name, value in [('_get_redis',self.cache),('_china_now',datetime(2028,1,1))]:
            mock = patch.object(api,name,return_value=value)
            mock.start()
            self.addCleanup(mock.stop)
        self.hot, self.saved, self.tail = [api._storage_key(k) for k in api._premium_keys(self.code)]
        self.seed = history.bundled(self.code, '2028-01-01')
        self.assertEqual(len(self.seed), 90)
        self.rows = list(self.seed)
        day = datetime.fromisoformat(self.rows[-1]["full_date"])
        while len(self.rows) < 240:
            day += timedelta(days=1)
            if day.weekday()<5:
                self.rows.append(dict(self.seed[-1], full_date=day.date().isoformat()))

    def test_sliding_20_persists_across_30_misses_and_duplicate_retries(self):
        with patch.object(api, 'fetch_premium_history') as request:
            for end in range(91,121):
                self.cache.store.pop(self.hot,None)
                request.return_value = self.rows[end-20:end]
                data=api.get_premium_history(self.code, api.Response())
                self.assertEqual(data['data'], history.with_labels(self.rows[end-90:end]))
                self.assertEqual(data['summary']['windows']['90']['count'],90)
                self.assertEqual(api.get_premium_history(self.code,api.Response())['source'],'cache')
            self.assertEqual(request.call_count,30)
            rows, ok=api._persist_premium(self.code,self.rows[100:120])
            self.assertTrue(ok)
            self.assertEqual(rows,self.rows[30:120])
            self.assertNotIn(self.tail, self.cache.store)
            self.assertEqual(api.get_etf_close_archive(api.Response())['data'][self.code],rows)
            self.assertEqual(request.call_count,30)

    def test_disjoint_history_preserves_long_lkg_and_rebuilds_its_own_window(self):
        baseline=json.dumps(self.seed)
        self.cache.store[self.saved]=baseline
        for end in range(125,196):
            self.cache.store.pop(self.hot,None)
            got,ok=api._persist_premium(self.code,self.rows[end-20:end])
            self.assertTrue(ok)
            self.assertEqual(got,self.rows[105:end])
            if end<195:
                self.assertEqual(self.cache.store[self.saved],baseline)
                self.assertIn(self.tail,self.cache.store)
        self.assertNotIn(self.tail,self.cache.store)
        self.assertEqual(json.loads(self.cache.store[self.saved]),history.with_labels(self.rows[105:195]))

    def test_revision_and_skipped_overlap_do_not_splice(self):
        batch=self.rows[71:91]
        revised=[dict(batch[0],nav=2.0,market_price=2.1,premium=5),*batch[1:]]
        for candidate in [revised,batch[:3]+batch[4:],[dict(r,source=history.SOURCES[1]) for r in batch]]:
            self.assertEqual(history.rolling(self.seed,candidate),candidate)
        self.cache.store[self.saved]=json.dumps(self.seed)
        self.assertEqual(api._persist_premium(self.code,revised),(revised,True))
        self.assertEqual(json.loads(self.cache.store[self.saved]),self.seed)
        self.assertEqual(api.get_etf_close_archive(api.Response())['data'][self.code],revised)

    def test_stale_race_and_bad_archive_do_not_overwrite_saved_rows(self):
        newer=self.rows[4:94]
        self.cache.conflict=json.dumps(newer)
        self.assertEqual(api._persist_premium(self.code,self.rows[71:91]),(newer,False))
        self.assertEqual(self.cache.writes,0)
        self.cache.store[self.saved]='{'
        self.assertFalse(api._persist_premium(self.code,self.rows[72:92])[1])
        self.assertEqual(self.cache.writes,0)

    def test_malformed_or_wrong_instrument_do_not_write(self):
        row=self.rows[90]
        for changes in [{'code':'513500'}, {'nav':None}, {'premium':42}, {'market_price':float('inf')},
                        {'basis':'iopv'}, {'full_date':'2029-03-01'}, {'nav_date':'2026-12-24'}]:
            self.assertEqual(api._persist_premium(self.code,[{**row, **changes}]),([],False))
        self.assertEqual(api._persist_premium(self.code,[row,row]),([],False))
        self.assertEqual(self.cache.writes,0)

    def test_sparse_same_end_subset_preserves_full_series_but_never_hides_revision(self):
        subset=self.seed[-20:-12]+self.seed[-11:]
        self.assertEqual(len(subset),19)
        self.assertEqual(history.rolling(self.seed,subset),self.seed)
        self.assertEqual(api._persist_premium(self.code,subset),(self.seed,True))
        self.assertNotIn(self.tail,self.cache.store)
        changed=[dict(subset[0],nav=2.0,market_price=2.1,premium=5),*subset[1:]]
        self.assertEqual(history.rolling(self.seed,changed),changed)
        self.assertEqual(history.rolling(self.seed,subset+[self.rows[90]]),subset+[self.rows[90]])

    def test_invalid_permanent_archive_is_diagnosed_and_never_deleted(self):
        for raw in ('{',json.dumps([None]),json.dumps([dict(self.seed[-1],code='513500')])):
            self.cache.store[self.saved]=raw
            with self.assertLogs(api.logger,level='WARNING') as log:
                self.assertFalse(api._persist_premium(self.code,self.rows[71:91])[1])
            self.assertIn('invalid lkg archive',log.output[0])
            self.assertEqual(self.cache.store,{self.saved:raw})
            self.assertEqual(self.cache.writes,0)
