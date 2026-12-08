import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from api.market_charts import create_chart_router, SYMBOLS, TICKER_STOCKS

class QuoteCache:
    def __init__(self):
        self.requested = []
    def get(self, symbol, period):
        self.requested.append((symbol, period))
        if symbol == 'AAPL':
            raise ValueError('unavailable')
        return {'data': {'symbol':symbol, 'price':100, 'as_of':'2026-12-08T15:00:00Z',
                         'source':'Yahoo Finance', 'candles':[{'close':100}]},
                'status':'stale' if symbol == 'NVDA' else 'available', 'fetched_at':'2026-12-08T15:01:00Z'}

class MarketTickerTests(unittest.TestCase):
    def setUp(self):
        self.service = QuoteCache()
        app = FastAPI()
        app.include_router(create_chart_router(self.service))
        self.client = TestClient(app)
    def test_home_reuses_cache_and_preserves_partial_failure_and_staleness(self):
        result = self.client.get('/api/market/ticker')
        self.assertEqual(result.status_code,200)
        quotes = result.json()['data']['quotes']
        self.assertEqual(set(quotes),set(TICKER_STOCKS)|{'GOLD','SILVER'})
        self.assertEqual(quotes['AAPL']['status'],'unavailable')
        self.assertEqual(quotes['NVDA']['status'],'stale')
        self.assertEqual(quotes['GOLD']['as_of'],'2026-12-08T15:00:00Z')
        self.assertTrue(all('candles' not in row for row in quotes.values()))
        self.assertEqual(SYMBOLS['GOLD'],'GC=F')
        self.assertEqual(SYMBOLS['SILVER'],'SI=F')
    def test_stock_scope_and_bounded_symbols(self):
        result = self.client.get('/api/market/ticker?scope=stocks').json()['data']['quotes']
        self.assertEqual(set(result),set(TICKER_STOCKS))
        self.assertEqual(self.client.get('/api/market/ticker?scope=arbitrary').status_code,400)

if __name__ == '__main__': unittest.main()
