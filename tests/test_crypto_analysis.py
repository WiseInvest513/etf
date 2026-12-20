import copy
import json
import unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from fastapi import FastAPI
from fastapi.testclient import TestClient
from api.crypto_analysis import CryptoAnalysis, normalize_candles, create_crypto_analysis_router, SYMBOLS as ANALYSIS_SYMBOLS
from api.crypto_derivatives import SYMBOLS as DERIVATIVES_SYMBOLS

START = 1796400000 // 3600 * 3600
NOW = START + 249 * 3600 + 120
def bars():
    return [[(START+i*3600)*1000,'100','102','99','101','50',(START+(i+1)*3600)*1000-1] for i in range(250)]

class AnalysisTest(unittest.TestCase):
    def test_supported_assets_have_public_research_entries(self):
        registry = Path(__file__).resolve().parents[1] / 'catalog' / 'crypto-research.v1.json'
        assets = json.loads(registry.read_text(encoding='utf-8'))['assets']
        symbols = {asset['symbol'] for asset in assets}
        self.assertEqual(len(assets), len(symbols))
        self.assertEqual(symbols, set(ANALYSIS_SYMBOLS))
        self.assertEqual(symbols, set(DERIVATIVES_SYMBOLS))
        for asset in assets:
            self.assertEqual(asset['path'], '/crypto/' + asset['symbol'].lower())
            self.assertTrue(all(asset[field] for field in ('heading', 'title', 'description', 'context')))

    def test_provider_validation_and_forming_state(self):
        data=normalize_candles(bars(),'BTC','1h',NOW)
        self.assertEqual(data[-1]['state'],'forming')
        self.assertTrue(all(row['state']=='closed' for row in data[:-1]))
        self.assertEqual(data[-1]['quoteCurrency'],'USDT')
        for column,value in [(1,'NaN'),(2,'90'),(5,'-1'),(6,0)]:
            invalid=bars();invalid[1][column]=value
            with self.assertRaises(ValueError): normalize_candles(invalid,'BTC','1h',NOW)
        with self.assertRaises(ValueError): normalize_candles(bars()[1:30]+bars()[31:],'BTC','1h',NOW)
        with self.assertRaises(ValueError): normalize_candles(bars(),'BTC','1h',START)

    def service(self):
        self.now=NOW;self.calls=0;self.store={};self.fetch_failed=False
        def fetch(*args):
            self.calls+=1
            if self.fetch_failed: raise ValueError('offline')
            return normalize_candles(bars(),'BTC','1h',self.now)
        return CryptoAnalysis(read=self.store.get,write=lambda k,v,ttl:self.store.__setitem__(k,copy.deepcopy(v)),clock=lambda:self.now,fetch=fetch)

    def test_shared_cache_and_concurrent_requests(self):
        service=self.service()
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda _:service.get('BTC','1h'),range(4)))
        self.assertEqual(self.calls,1)
        other=CryptoAnalysis(read=self.store.get,clock=lambda:self.now,fetch=lambda *args:self.fail('cache bypass'))
        self.assertEqual(other.get('BTC','1h')['status'],'fresh')

    def test_outage_preserves_observation_and_forming_tail_then_backs_off(self):
        service=self.service();first=service.get('BTC','1h');self.now+=4000;self.fetch_failed=True
        second=service.get('BTC','1h')
        self.assertEqual(second['status'],'stale');self.assertEqual(second['checked_at'],first['checked_at'])
        self.assertEqual(second['data']['candles'][-1]['state'],'forming')
        service.get('BTC','1h');self.assertEqual(self.calls,2)

    def test_bad_scope_and_empty_outage_are_bounded(self):
        service=self.service();self.fetch_failed=True
        app=FastAPI();app.include_router(create_crypto_analysis_router(service));client=TestClient(app)
        self.assertEqual(client.get('/api/crypto/analysis?symbol=NOTAREALCOIN').status_code,400)
        self.assertEqual(client.get('/api/crypto/analysis?interval=bogus').status_code,400)
        for _ in range(2):
            response=client.get('/api/crypto/analysis?interval=1h')
            self.assertEqual(response.status_code,503);self.assertEqual(response.headers['cache-control'],'no-store')
        self.assertEqual(self.calls,1)
