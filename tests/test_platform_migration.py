"""Deployment invariants for reusing the existing ETF pipeline."""
import asyncio
import json
from pathlib import Path
import unittest
from unittest.mock import Mock

import httpx
from fastapi import FastAPI
from api.crypto_feed import CryptoFeed, create_crypto_router


class MigrationContracts(unittest.TestCase):
    def test_existing_scheduled_jobs_keep_their_paths_and_utc_cadence(self):
        config=json.loads((Path(__file__).resolve().parents[1]/'vercel.json').read_text())
        expected={
            '/api/cron/funds/nasdaq_passive':['10 2 * * 1-5'],
            '/api/cron/funds/sp500_passive':['20 2 * * 1-5'],
            '/api/cron/funds/us_active':['30 2 * * 1-5'],
            '/api/cron/etfs':['30 7 * * 1-5'],
            '/api/cron/prem':['30 23 * * 1-5'],
            **{f'/api/cron/qdii/holdings/{i}':[f'{10+i*5} 0 * * *'] for i in range(4)},
            '/api/cron/qdii/quotes-asia':['*/15 1-7 * * 1-5'],
            '/api/cron/qdii/quotes':['*/5 8-23 * * 1-5'],
            '/api/cron/qdii/quotes-late':['*/5 0 * * 2-6'],
            '/api/cron/seo-rebuild':['50 7 * * 1-5','50 23 * * 1-5'],
        }
        actual={}
        for job in config['crons']:actual.setdefault(job['path'],[]).append(job['schedule'])
        self.assertEqual(actual.pop('/api/cron/macro', None), ['*/5 12-23 * * *'])
        self.assertEqual(actual.pop('/api/cron/earnings', None), ['15 * * * *'])
        self.assertEqual(actual,expected)

    def test_new_routes_reject_unsupported_queries_before_calling_eqn(self):
        async def check():
            app=FastAPI();feed=CryptoFeed(clock=lambda:1795528800)
            feed.get=Mock(return_value={'data':{'items':[]},'status':'fresh',
                                       'checked_at':'2026-11-24T14:00:00+00:00','fetched_at':'2026-11-24T14:00:00+00:00'})
            app.include_router(create_crypto_router(feed))
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
                for suffix,status in [('?coin=UNKNOWN',400),('?channel=unsupported',400),('?limit=51',422),('?before=bad-cursor',422),('?query='+'a'*81,422)]:
                    result=await client.get('/api/crypto/news'+suffix);self.assertEqual(result.status_code,status)
                feed.get.assert_not_called()
                good=await client.get('/api/crypto/news?coin=btc&channel=main&limit=20')
                self.assertEqual(good.status_code,200);self.assertEqual(feed.get.call_args.args[1]['coin'],'BTC')
                self.assertIn('s-maxage=30',good.headers['cache-control'])
                self.assertEqual(good.headers['content-encoding'],'gzip')
                for channel in ['cz', 'elon', 'earn', 'pricechange', 'oi', 'major']:
                    result=await client.get('/api/crypto/news',params={'channel':channel})
                    self.assertEqual(result.status_code,200)
                    self.assertEqual(feed.get.call_args.args[1]['channel'],channel)
        asyncio.run(check())


if __name__=='__main__':unittest.main()
