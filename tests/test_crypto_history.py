from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
import unittest
import gzip
import json
from unittest.mock import Mock
from starlette.requests import Request

from api.crypto_history import CryptoHistory, DAY, KEY, normalize_history, validate_rows

NOW = datetime(2026, 11, 25, tzinfo=timezone.utc).timestamp()


def history_rows():
    start, end = date(2012, 1, 1), date(2026, 11, 24)
    return [[(start + timedelta(days=i)).isoformat(), 10 + i] for i in range((end - start).days + 1)]


class HistoryContracts(unittest.TestCase):
    def test_representation_is_compressed_and_revalidated_without_an_upstream_call(self):
        fetch = Mock()
        history = CryptoHistory(fetch=fetch, seed={'rows': history_rows(), 'fetched_at': NOW}, clock=lambda: NOW)
        request = lambda headers: Request({'type': 'http', 'headers': headers})
        response = history.respond(request([(b'accept-encoding', b'gzip')]))
        self.assertEqual(response.headers['content-encoding'], 'gzip')
        self.assertEqual(json.loads(gzip.decompress(response.body))['data']['as_of'], '2026-11-24')
        cached = history.respond(request([(b'if-none-match', response.headers['etag'].encode())]))
        self.assertEqual(cached.status_code, 304)
        plain = history.respond(request([(b'accept-encoding', b'gzip;q=0')]))
        self.assertNotIn('content-encoding', plain.headers)
        fetch.assert_not_called()

    def test_daily_normalization_excludes_unfinished_day_and_rejects_missing_years(self):
        rows = history_rows()
        payload = {'status': 'ok', 'period': 'day', 'values': [
            {'x': datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp(), 'y': price} for day, price in rows]}
        payload['values'].append({'x': NOW, 'y': 500})
        self.assertEqual(normalize_history(payload, NOW), rows)
        with self.assertRaises(ValueError): normalize_history({**payload, 'period': 'week'}, NOW)
        with self.assertRaises(ValueError): validate_rows(rows[:100], NOW)
        with self.assertRaises(ValueError): validate_rows(rows[:1000] + rows[1200:], NOW)
        with self.assertRaises(ValueError): validate_rows(rows + [rows[-1]], NOW)

    def test_concurrent_readers_and_second_instance_share_one_daily_refresh(self):
        rows, storage, clock = history_rows(), {}, [NOW]
        fetch = Mock(return_value=rows)
        def service():
            return CryptoHistory(read=storage.get, write=lambda key, value, ttl: storage.update({key: value}),
                                 fetch=fetch, clock=lambda: clock[0], seed={})
        first, second = service(), service()
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(lambda _: first.get(), range(6)))
        second.get()
        self.assertEqual(fetch.call_count, 1)
        clock[0] += DAY + 1
        second.get(); first.get()
        self.assertEqual(fetch.call_count, 2)
        self.assertIn(KEY, storage)

    def test_failure_preserves_date_and_shared_backoff_prevents_retry_storm(self):
        rows, storage = history_rows(), {}
        fetch = Mock(side_effect=ValueError('offline'))
        seed = {'rows': rows, 'fetched_at': NOW - 2 * DAY}
        def service():
            return CryptoHistory(read=storage.get, write=lambda key, value, ttl: storage.update({key: value}),
                                 fetch=fetch, clock=lambda: NOW, seed=seed)
        first, second = service(), service()
        self.assertEqual(first.get()['status'], 'stale')
        self.assertEqual(first.get()['data']['as_of'], '2026-11-24')
        self.assertEqual(second.get()['status'], 'stale')
        self.assertEqual(fetch.call_count, 1)

    def test_refresh_lease_and_regression_keep_last_good_snapshot(self):
        rows = history_rows()
        fetch = Mock(return_value=rows[:-1])
        seed = {'rows': rows, 'fetched_at': NOW - 2 * DAY}
        history = CryptoHistory(fetch=fetch, seed=seed, clock=lambda: NOW, acquire=lambda key: None)
        self.assertEqual(history.get()['status'], 'stale'); fetch.assert_not_called()
        history.acquire = lambda key: 'local'
        result = history.get()
        self.assertEqual(result['data']['as_of'], rows[-1][0])
        self.assertEqual(result['status'], 'stale')


if __name__ == '__main__': unittest.main()
