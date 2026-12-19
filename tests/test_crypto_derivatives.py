import copy
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.crypto_derivatives import CryptoDerivatives, create_crypto_derivatives_router, fetch_snapshot, normalize_okx, normalize_bybit


NOW = 1796500000


def fixtures():
    funding = {'code': '0', 'data': [{'instId': 'BTC-USDT-SWAP', 'fundingRate': '0.0001',
        'fundingTime': str((NOW + 3600) * 1000), 'nextFundingTime': str((NOW + 18000) * 1000), 'ts': str(NOW * 1000)}]}
    oi = {'code': '0', 'data': [{'instId': 'BTC-USDT-SWAP', 'oiUsd': '1000000', 'oiCcy': '20', 'ts': str(NOW * 1000)}]}
    bybit = {'retCode': 0, 'time': NOW * 1000, 'result': {'category': 'linear', 'list': [{'symbol': 'BTCUSDT',
        'fundingRate': '-0.0002', 'nextFundingTime': str((NOW + 3600) * 1000), 'fundingIntervalHour': '1',
        'singleOpenInterestValue': '3000000', 'singleOpenInterest': '60', 'openInterestValue': '6000000'}]}}
    return funding, oi, bybit


class DerivativesTest(unittest.TestCase):
    def test_rates_units_and_variable_intervals(self):
        f, oi, b = fixtures()
        okx, bybit = normalize_okx('BTC', f, oi, NOW), normalize_bybit('BTC', b, NOW)
        self.assertEqual(okx['funding_rate'], 0.0001)
        self.assertEqual(okx['interval_hours'], 4)
        self.assertEqual(bybit['interval_hours'], 1)
        self.assertEqual(bybit['funding_rate'], -0.0002)
        self.assertEqual((okx['oi_currency'], bybit['oi_currency']), ('USD', 'USDT'))
        self.assertEqual(bybit['open_interest'], 3000000)  # Never the both-side total.
        self.assertEqual(okx['funding_at'], datetime.fromtimestamp(NOW + 3600, timezone.utc).isoformat())

    def test_missing_not_zero_and_no_double_sided_fallback(self):
        f, oi, b = fixtures()
        f['data'][0]['fundingRate'] = ''
        f['data'][0]['nextFundingTime'] = ''
        oi['data'][0]['oiUsd'] = 'NaN'
        normalized = normalize_okx('BTC', f, oi, NOW)
        self.assertIsNone(normalized['funding_rate'])
        self.assertIsNone(normalized['open_interest'])
        self.assertIsNone(normalized['interval_hours'])
        row = b['result']['list'][0]
        del row['singleOpenInterestValue']
        row['fundingRate'] = '0'
        result = normalize_bybit('BTC', b, NOW)
        self.assertIsNone(result['open_interest'])
        self.assertEqual(result['funding_rate'], 0)

    def test_future_time_and_wrong_contract_rejected(self):
        f, oi, b = fixtures()
        b['time'] = (NOW + 1000) * 1000
        with self.assertRaises(ValueError): normalize_bybit('BTC', b, NOW)
        with self.assertRaises(StopIteration): normalize_okx('ETH', f, oi, NOW)

    def service(self):
        f, oi, b = fixtures()
        self.now, self.calls, self.store = NOW, 0, {}
        self.result = {'OKX': normalize_okx('BTC', f, oi, NOW), 'Bybit': normalize_bybit('BTC', b, NOW)}
        self.requested = []
        def fetch(symbol, now, venues):
            self.calls += 1
            self.requested.append(venues)
            return {v: copy.deepcopy(self.result[v]) for v in venues}
        return CryptoDerivatives(read=self.store.get, write=lambda k,v,ttl:self.store.__setitem__(k,v),
                                 fetch=fetch, clock=lambda:self.now)

    def test_concurrent_and_shared_cache(self):
        service = self.service()
        with ThreadPoolExecutor(max_workers=5) as pool:
            list(pool.map(service.get, ['BTC'] * 5))
        self.assertEqual(self.calls, 1)
        other = CryptoDerivatives(read=self.store.get, clock=lambda:self.now,
                                  fetch=lambda *args: self.fail('Shared snapshot must be reused'))
        self.assertEqual(other.get('BTC')['status'], 'fresh')

    def test_partial_outage_preserves_time_and_backs_off(self):
        service = self.service()
        first = service.get('BTC')
        self.now += 61
        self.result['Bybit'] = None
        result = service.get('BTC')
        self.assertEqual(result['status'], 'stale')
        self.assertEqual(result['data']['rows'][1]['funding_as_of'], first['data']['rows'][1]['funding_as_of'])
        self.assertEqual(result['data']['rows'][1]['status'], 'stale')
        self.assertEqual(result['data']['rows'][0]['status'], 'fresh')
        self.now += 61
        self.result['OKX']['funding_rate'] = 0.001
        updated = service.get('BTC')['data']['rows']
        self.assertEqual(self.requested, [('OKX', 'Bybit'), ('OKX', 'Bybit'), ('OKX',)])
        self.assertEqual(updated[0]['funding_rate'], 0.001)
        self.assertEqual(updated[1], result['data']['rows'][1])
        # A second worker must inherit the failed venue's original deadline.
        other = CryptoDerivatives(read=self.store.get, write=service.write,
                                  fetch=service.fetch, clock=lambda:self.now)
        self.now = NOW + 360
        other.get('BTC')
        self.assertEqual(self.requested[-1], ('OKX',))
        self.now += 1
        self.result['Bybit'] = normalize_bybit('BTC', fixtures()[2], NOW)
        self.result['Bybit']['oi_as_of'] = self.result['Bybit']['funding_as_of'] = datetime.fromtimestamp(
            self.now, timezone.utc).isoformat()
        recovered = service.get('BTC')['data']['rows']
        self.assertEqual(self.requested[-1], ('Bybit',))
        self.assertEqual(recovered[1]['status'], 'fresh')

    def test_missing_okx_does_not_pause_bybit_or_retry_okx_early(self):
        service = self.service()
        self.result['OKX'] = None
        service.get('BTC')
        self.now += 60
        self.result['Bybit']['open_interest'] = 123
        rows = service.get('BTC')['data']['rows']
        self.assertEqual(self.requested, [('OKX', 'Bybit'), ('Bybit',)])
        self.assertEqual(rows[0]['status'], 'unavailable')
        self.assertEqual(rows[1]['open_interest'], 123)
        self.assertEqual(rows[1]['status'], 'fresh')

    def test_fetch_does_not_contact_a_venue_in_backoff(self):
        with patch('api.crypto_derivatives.requests.get') as get:
            get.return_value.content = b'{}'
            get.return_value.json.return_value = fixtures()[2]
            result = fetch_snapshot('BTC', NOW, ('Bybit',))
            self.assertEqual(get.call_count, 1)
            self.assertEqual(get.call_args.args[0], 'https://api.bybit.com/v5/market/tickers')
            self.assertEqual(list(result), ['Bybit'])
            self.assertEqual(result['Bybit']['instrument'], 'BTCUSDT')

    def test_empty_failure_does_not_invent_values(self):
        service = self.service()
        self.result = dict.fromkeys(['OKX', 'Bybit'])
        result = service.get('BTC')
        self.assertTrue(all(row['status'] == 'unavailable' and 'funding_rate' not in row for row in result['data']['rows']))
        service.get('BTC')
        self.assertEqual(self.calls, 1)

    def test_passed_settlement_does_not_look_current(self):
        service = self.service()
        self.result['OKX']['funding_at'] = datetime.fromtimestamp(NOW - 1, timezone.utc).isoformat()
        row = service.get('BTC')['data']['rows'][0]
        self.assertTrue(row['funding_stale'])
        self.assertEqual(row['status'], 'stale')

    def test_failed_refresh_recovery_replaces_stale_state(self):
        service = self.service()
        original = copy.deepcopy(self.result)
        self.result = dict.fromkeys(VENUES := ['OKX', 'Bybit'])
        service.get('BTC')
        self.now += 301
        self.result = original
        for name in VENUES:
            for field in ('funding_as_of', 'oi_as_of'):
                self.result[name][field] = datetime.fromtimestamp(self.now, timezone.utc).isoformat()
        self.assertEqual(service.get('BTC')['status'], 'fresh')

    def test_old_upstream_and_endpoint_allowlist(self):
        service = self.service()
        self.now += 500
        self.assertEqual(service.get('BTC')['status'], 'stale')
        app = FastAPI()
        app.include_router(create_crypto_derivatives_router(service))
        with TestClient(app) as client:
            self.assertEqual(client.get('/api/crypto/derivatives?symbol=SOL').status_code, 400)
            response = client.get('/api/crypto/derivatives?symbol=BTC')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers['cache-control'], 'no-store')


if __name__ == '__main__': unittest.main()
