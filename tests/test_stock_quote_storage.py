"""Synthetic fixtures only: session correctness, bounded storage and failure recovery."""
import contextlib
import gzip
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from api.stock_quotes import instant, public_quotes
from api.stock_quote_storage import LocalStockQuoteStore
from scripts.archive_stock_quotes import main

NOW = instant('2026-11-25T03:40:00Z')


def quote(**fields):
    row = {'symbol': 'MU', 'currency': 'USD', 'regular_price': 102, 'previous_close': 100,
           'regular_return_pct': 2, 'regular_as_of': '2026-11-24T21:00:00Z',
           'fetched_at': '2026-11-24T22:05:00Z', 'market_state': 'POST', 'live_session': 'post',
           'exchange_timezone': 'America/New_York', 'data_status': 'fresh', 'source': 'synthetic_test',
           'extended_price': 103, 'extended_as_of': '2026-11-24T22:00:00Z',
           'extended_return_pct': 999, 'weight': 10, 'fund_code': 'PRIVATE_TEST'}
    return {**row, **fields}


def payload(**fields):
    return {'quotes': {'MU': quote(**fields)}, 'funds': ['PRIVATE_TEST']}


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


class SessionPriceTests(unittest.TestCase):
    def project(self, now=NOW, **fields):
        return public_quotes(['MU'], [payload(**fields)], now=now)['data']['quotes']['MU']

    def test_post_market_has_own_clock_and_regular_close_basis(self):
        q = self.project()
        self.assertEqual((q['price'], q['changePct']), (102, 2))
        self.assertEqual(q['postMarket']['price'], 103)
        self.assertAlmostEqual(q['postMarket']['changePct'], 0.980392)
        self.assertEqual(q['postMarket']['changeBasis'], 'regular_close')
        self.assertNotEqual(q['asOf'], q['postMarket']['asOf'])
        self.assertEqual(q['close']['closeStatus'], 'provider_reported')
        self.assertNotIn('PRIVATE_TEST', str(q))
        self.assertNotIn('weight', str(q))

    def test_a_late_read_of_an_intraday_observation_is_not_a_close(self):
        q = self.project(market_state='REGULAR', live_session='regular',
                         regular_as_of='2026-11-24T20:55:00Z')
        self.assertNotIn('close', q)
        self.assertNotIn('postMarket', q)
        q = self.project(fetched_at='2026-11-24T21:04:00Z', extended_as_of='2026-11-24T21:03:00Z')
        self.assertNotIn('close', q)

    def test_pre_market_uses_prior_regular_close_not_prior_prior_close(self):
        q = self.project(now=instant('2026-11-25T13:10:00Z'), market_state='PRE', live_session='pre',
                         fetched_at='2026-11-25T13:05:00Z', extended_as_of='2026-11-25T13:00:00Z', extended_price=104)
        self.assertAlmostEqual(q['preMarket']['changePct'], 1.960784)
        self.assertEqual(q['preMarket']['basisPrice'], 102)
        # A whole trading day is missing: do not manufacture a pre-market baseline.
        q = self.project(now=instant('2026-11-27T13:10:00Z'), market_state='PRE', live_session='pre',
                         fetched_at='2026-11-27T13:05:00Z', extended_as_of='2026-11-27T13:00:00Z')
        self.assertNotIn('preMarket', q)

    def test_short_day_dst_holiday_and_unknown_calendar(self):
        q = self.project(now=instant('2026-11-27T21:00:00Z'), regular_as_of='2026-11-27T18:00:00Z',
                         fetched_at='2026-11-27T20:05:00Z', extended_as_of='2026-11-27T20:00:00Z')
        self.assertEqual(q['close']['tradingDate'], '2026-11-27')
        self.assertIn('postMarket', q)
        q = self.project(now=instant('2026-07-06T23:00:00Z'), regular_as_of='2026-07-06T20:00:00Z',
                         fetched_at='2026-07-06T21:05:00Z', extended_as_of='2026-07-06T21:00:00Z')
        self.assertIn('close', q)
        for day in ('2026-11-26', '2029-01-02'):
            q = self.project(now=instant(day+'T23:00:00Z'), regular_as_of=day+'T21:00:00Z',
                             fetched_at=day+'T22:05:00Z', extended_as_of=day+'T22:00:00Z')
            self.assertNotIn('close', q)

    def test_invalid_session_inputs_are_not_relabelled(self):
        for fields in ({'extended_as_of': '2026-11-25T05:00:00Z'}, {'extended_price': float('nan')},
                       {'extended_price': -1}, {'exchange_timezone': 'Europe/London'},
                       {'regular_price': 1e-308, 'extended_price': 1e308},
                       {'data_status': 'partial'}, {'live_session': 'regular'},
                       {'extended_as_of': '2026-11-24T20:30:00Z'}):
            self.assertNotIn('postMarket', self.project(**fields), fields)
        self.assertNotIn('close', self.project(fetched_at='2026-11-25T05:00:00Z'))
        self.assertNotIn('PRIVATE_TEST', str(self.project(source={'fund': 'PRIVATE_TEST'})))


class StockStorageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name) / 'stock-pilot'
        self.store = LocalStockQuoteStore(self.root)

    def tearDown(self):
        self.temp.cleanup()

    def ingest(self, **fields):
        return self.store.ingest(payload(**fields), now=NOW)

    def daily(self):
        return read(self.root/'daily'/'2026-11-24.json.gz')['quotes']['MU']

    def test_same_snapshot_is_idempotent_and_does_not_store_private_fields(self):
        first = self.ingest()
        self.assertEqual(first['archive_files'], 1)
        second = self.ingest()
        self.assertFalse(second['latest_changed'])
        self.assertEqual(second['archive_files_changed'], 0)
        latest = read(self.root/'latest.json.gz')
        self.assertNotIn('PRIVATE_TEST', str(latest))
        self.assertNotIn('weight', str(latest))
        self.assertEqual(self.daily()['revision'], 1)

    def test_new_check_timestamp_does_not_append_daily_history(self):
        self.ingest()
        result = self.ingest(fetched_at='2026-11-24T22:15:00Z')
        self.assertTrue(result['latest_changed'])
        self.assertEqual(result['archive_files_changed'], 0)
        self.assertEqual(self.daily()['revision'], 1)

    def test_invalid_or_missing_quote_keeps_last_valid_symbol_and_session(self):
        self.ingest()
        self.assertEqual(self.ingest(regular_price=None)['status'], 'no_valid_quotes')
        self.assertEqual(self.ingest(regular_price=12, data_status='partial')['status'], 'no_valid_quotes')
        self.ingest(extended_price=None, extended_as_of=None, fetched_at='2026-11-24T22:15:00Z')
        latest = read(self.root/'latest.json.gz')['quotes']['MU']
        self.assertEqual(latest['postMarket']['price'], 103)
        self.assertEqual(self.daily()['postMarket']['price'], 103)
        self.ingest(regular_price=80, fetched_at='2026-11-24T21:10:00Z', extended_price=None)
        self.assertEqual(read(self.root/'latest.json.gz')['quotes']['MU']['price'], 102)

    def test_close_revisions_are_bounded_and_recompute_post_market_basis(self):
        self.ingest()
        for i in range(6):
            self.ingest(regular_price=104+i, regular_return_pct=4+i,
                        fetched_at=f'2026-11-24T22:{20+i:02d}:00Z')
        record = self.daily()
        self.assertEqual(record['revision'], 7)
        self.assertEqual(len(record['previousCloses']), 3)
        self.assertEqual(record['postMarket']['basisPrice'], 109)
        self.assertAlmostEqual(record['postMarket']['changePct'], (103/109-1)*100, places=5)

    def test_capacity_limit_keeps_latest_and_does_not_delete_existing_archive(self):
        self.ingest()
        original = (self.root/'daily'/'2026-11-24.json.gz').read_bytes()
        limited = LocalStockQuoteStore(self.root, archive_days=1)
        result = limited.ingest(payload(regular_as_of='2026-11-27T18:00:00Z', regular_price=110,
                                       fetched_at='2026-11-27T20:05:00Z', extended_as_of='2026-11-27T20:00:00Z'),
                                now=instant('2026-11-27T21:00:00Z'))
        self.assertEqual(result['status'], 'archive_limited')
        self.assertEqual(read(self.root/'latest.json.gz')['quotes']['MU']['price'], 110)
        self.assertEqual((self.root/'daily'/'2026-11-24.json.gz').read_bytes(), original)
        limited = LocalStockQuoteStore(Path(self.temp.name)/'bytes-limit', archive_bytes=1)
        self.assertEqual(limited.ingest(payload(), now=NOW)['status'], 'archive_limited')

    def test_symbol_limit_rejects_whole_update_without_evicting_good_data(self):
        self.ingest()
        latest = (self.root/'latest.json.gz').read_bytes()
        limited = LocalStockQuoteStore(self.root, max_symbols=1)
        with self.assertRaises(ValueError):
            limited.ingest({'quotes': {'NVDA': quote(symbol='NVDA')}}, now=NOW)
        self.assertEqual((self.root/'latest.json.gz').read_bytes(), latest)

    def test_atomic_write_failure_retains_complete_file(self):
        self.ingest()
        latest = (self.root/'latest.json.gz').read_bytes()
        with patch('api.stock_quote_storage.os.replace', side_effect=OSError('disk unavailable')):
            with self.assertRaises(OSError):
                self.ingest(regular_price=110, fetched_at='2026-11-24T22:20:00Z')
        self.assertEqual((self.root/'latest.json.gz').read_bytes(), latest)
        self.assertEqual(list(self.root.glob('.stock-write-*')), [])

    def test_corrupt_existing_file_and_foreign_directory_are_not_overwritten(self):
        self.ingest()
        path = self.root/'latest.json.gz'
        path.write_bytes(b'broken')
        with self.assertRaises(OSError):
            self.ingest()
        self.assertEqual(path.read_bytes(), b'broken')
        other = Path(self.temp.name)/'another-chat'
        other.mkdir(); (other/'keep.txt').write_text('keep')
        with self.assertRaises(ValueError):
            LocalStockQuoteStore(other).ingest(payload(), now=NOW)
        self.assertEqual((other/'keep.txt').read_text(), 'keep')

    def test_incomplete_new_trading_day_keeps_previous_close_without_inventing_today(self):
        self.ingest()
        result = self.store.ingest(payload(regular_as_of='2026-11-25T16:00:00Z', regular_price=115,
                                          fetched_at='2026-11-25T16:05:00Z', market_state='REGULAR', live_session='regular'),
                                   now=instant('2026-11-25T16:10:00Z'))
        self.assertEqual(result['archive_files'], 1)
        latest = read(self.root/'latest.json.gz')['quotes']['MU']
        self.assertEqual(latest['price'], 115)
        self.assertEqual(latest['close']['tradingDate'], '2026-11-24')

    def test_cli_consumes_existing_snapshot_without_api_process(self):
        source = Path(self.temp.name)/'input.json'
        source.write_text(json.dumps(payload()))
        before = source.read_bytes()
        with patch.dict(os.environ, {'VERCEL': '', 'VERCEL_ENV': '', 'APP_ENV': 'development'}), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(main(['--input', str(source), '--output', str(self.root)]), 0)
        self.assertEqual(source.read_bytes(), before)
        self.assertTrue((self.root/'latest.json.gz').exists())


class LocalRefreshArchiveTests(unittest.TestCase):
    def test_reuses_one_fetch_and_archive_failure_does_not_stop_estimates(self):
        from datetime import datetime, timezone
        from scripts import refresh_local_qdii as refresh_script
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'qdii.json'
            path.write_text(json.dumps({'holdings': {'updated_at': datetime.now(timezone.utc).isoformat(),
                'portfolios': {'A': {'holdings': [{'symbol': 'MU', 'market_id': '105', 'weight': 1}]}}}}))
            book = payload()['quotes']
            snapshot = {'status': 'partial', 'updated_at': NOW.isoformat(), 'market_as_of': NOW.isoformat(),
                        'fresh_quote_coverage': 1, 'fund_coverage': 1, 'funds': [{'valuation': 1}]}
            archive = Mock()
            archive.ingest.side_effect = OSError('disk full')
            with patch.object(refresh_script.api, '_yf_batch_quote_rows', return_value=book) as fetch, \
                 patch.object(refresh_script.api, '_qdii_v3_snapshot_from_quotes', return_value=snapshot), \
                 patch.object(refresh_script.api, '_qdii_verified_latest_portfolio') as holdings, \
                 contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                refresh_script.refresh(path, stock_store=archive)
            fetch.assert_called_once(); holdings.assert_not_called()
            archive.ingest.assert_called_once_with({'quotes': book})
            self.assertEqual(json.loads(path.read_text())['valuations'], snapshot)

    def test_good_prices_archive_even_when_all_fund_estimates_are_unavailable(self):
        from datetime import datetime, timezone
        from scripts import refresh_local_qdii as refresh_script
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'qdii.json'
            path.write_text(json.dumps({'holdings': {'updated_at': datetime.now(timezone.utc).isoformat(),
                'portfolios': {'A': {'holdings': [{'symbol': 'MU', 'market_id': '105'}]}}}}))
            before = path.read_bytes()
            archive = Mock()
            with patch.object(refresh_script.api, '_yf_batch_quote_rows', return_value=payload()['quotes']), \
                 patch.object(refresh_script.api, '_qdii_v3_snapshot_from_quotes', return_value={'funds': [{'valuation': None}]}):
                with self.assertRaises(RuntimeError):
                    refresh_script.refresh(path, stock_store=archive)
            archive.ingest.assert_called_once()
            self.assertEqual(path.read_bytes(), before)


if __name__ == '__main__':
    unittest.main()
