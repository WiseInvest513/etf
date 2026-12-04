import copy
import json
from pathlib import Path
import unittest
from unittest.mock import Mock

import requests

from api.index_reference import IndexReferences, normalize_portfolio, PREFIX as INDEX_PREFIX
from api.market_charts import MarketCharts, normalize_chart, PREFIX as CHART_PREFIX

NOW = 1795564800  # 2026-11-25 UTC


def issuer_payload(date='2026-11-23'):
    return {'effectiveDate':date,'holdings':[{'ticker':f'S{i}','issuerName':f'Stock {i}','percentageOfTotalNetAssets':10-i/2} for i in range(10)]}


def chart_payload(step=3600):
    times = [NOW-40*step+i*step for i in range(40)]
    return {'timestamp':times,'indicators':{'quote':[{'open':[100+i for i in range(40)],'high':[103+i for i in range(40)],'low':[99+i for i in range(40)],'close':[102+i for i in range(40)],'volume':[10]*40}]},'meta':{'regularMarketTime':times[-1],'regularMarketPrice':141,'regularMarketPreviousClose':140,'chartPreviousClose':50,'currency':'USD'}}


class IssuerReferenceTests(unittest.TestCase):
    def test_three_official_formats_and_original_weights(self):
        ndx=normalize_portfolio('NDX',issuer_payload())
        self.assertEqual(ndx['top_weight'],77.5)
        self.assertEqual(ndx['holdings'][0]['weight'],10)
        voo={'holdingDetails':{'asOfDate':'10/31/2026','equityHoldings':[{'ticker':f'S{i}','securityLongDescription':f'Stock {i}','marketValuePercentage':'2.5%'} for i in range(10)]}}
        self.assertEqual(normalize_portfolio('SPX',voo)['top_weight'],25)
        html='<h3>Fund Top Holdings <span>as of Nov 23 2026</span></h3><table>'+''.join(f'<tr><td>Unmapped issuer {i}</td><td>1,000</td><td>2.5%</td></tr>' for i in range(10))+'</table>'
        dia=normalize_portfolio('DJI',html)
        self.assertEqual(dia['top_weight'],25)
        self.assertEqual(dia['holdings'][0]['symbol'],'')
        self.assertEqual(dia['as_of'],'2026-11-23')

    def test_malformed_duplicate_and_incomplete_disclosures_rejected(self):
        for payload in [None,[],{'effectiveDate':'2026-11-23','holdings':[None]},issuer_payload()|{'holdings':[]}]:
            with self.assertRaises(ValueError):normalize_portfolio('NDX',payload)
        duplicate=issuer_payload();duplicate['holdings'][1]['ticker']='S0'
        with self.assertRaises(ValueError):normalize_portfolio('NDX',duplicate)
        with self.assertRaises(ValueError):normalize_portfolio('SPX',{'holdingDetails':[]})

    def test_last_good_keeps_date_on_failure_or_date_regression(self):
        cache={}; writes=[];now=[NOW]
        response=Mock();response.content=b'{}';response.json.return_value=issuer_payload()
        fetch=Mock(return_value=response)
        service=IndexReferences(read=cache.get,write=lambda k,v,t:(cache.update({k:v}),writes.append((k,t))),fetch=fetch,clock=lambda:now[0]);service.seed={}
        first=service.get('NDX');self.assertEqual(first['status'],'available')
        now[0]+=21601;response.json.return_value=issuer_payload('2026-11-01')
        failed=service.get('NDX');self.assertEqual(failed['status'],'stale');self.assertEqual(failed['data']['as_of'],first['data']['as_of'])
        self.assertEqual(sum(not row[0].endswith(':retry') for row in writes),1);self.assertTrue(writes[0][0].startswith(INDEX_PREFIX))
        now[0]+=301;fetch.side_effect=requests.Timeout()
        self.assertEqual(service.get('NDX')['data'],first['data'])

    def test_seed_contains_ten_real_disclosed_weights_per_index(self):
        seed=json.loads(Path('api/index_reference_snapshot.json').read_text())
        for key,data in seed.items():
            self.assertEqual(len(data['holdings']),10,key)
            self.assertAlmostEqual(sum(h['weight'] for h in data['holdings']),data['top_weight'],places=3)
            self.assertTrue(data['source_url'].startswith('https://'))


class MarketChartTests(unittest.TestCase):
    def test_real_ohlc_four_hour_aggregation_and_change_basis(self):
        payload=chart_payload();data=normalize_chart(payload,'BTC','4h',NOW)
        self.assertEqual(len(data['candles']),10)
        bar=data['candles'][0]
        self.assertEqual((bar['open'],bar['high'],bar['low'],bar['close'],bar['volume']),(100,106,99,105,40))
        self.assertAlmostEqual(data['change_pct'],(141/140-1)*100)
        self.assertEqual(data['as_of'],'2026-11-24T23:00:00+00:00')

    def test_invalid_prices_future_dates_and_bad_schema_cannot_be_candles(self):
        for payload in [None,{},chart_payload()|{'indicators':{'quote':[[]]}}]:
            with self.assertRaises(ValueError):normalize_chart(payload,'ETH','1d',NOW)
        invalid=chart_payload();invalid['indicators']['quote'][0]['low']=[1000]*40
        with self.assertRaises(ValueError):normalize_chart(invalid,'ETH','1d',NOW)
        future=chart_payload();future['timestamp']=[NOW+3600+i*3600 for i in range(40)]
        with self.assertRaises(ValueError):normalize_chart(future,'ETH','1h',NOW)
        duplicate=chart_payload();duplicate['timestamp'][1]=duplicate['timestamp'][0]
        with self.assertRaises(ValueError):normalize_chart(duplicate,'ETH','1h',NOW)

    def test_failure_returns_last_valid_data_and_allowlist_precedes_fetch(self):
        fetch=Mock(return_value=chart_payload());cache={};now=[NOW]
        service=MarketCharts(fetch,cache.get,lambda k,v,t:cache.update({k:copy.deepcopy(v)}),lambda:now[0])
        good=service.get('BTC','1h');self.assertEqual(fetch.call_count,1)
        with self.assertRaises(KeyError):service.get('UNKNOWN','1h')
        with self.assertRaises(KeyError):service.get('BTC','1m')
        self.assertEqual(fetch.call_count,1)
        now[0]+=301;fetch.side_effect=requests.Timeout()
        stale=service.get('BTC','1h');self.assertEqual(stale['status'],'stale');self.assertEqual(stale['data'],good['data'])
        self.assertEqual([key for key in cache if not key.endswith(':retry')],[CHART_PREFIX+'BTC:1h'])
        self.assertIn(CHART_PREFIX+'BTC:1h:retry',cache)

    def test_cold_provider_failure_is_bounded_and_retries_after_backoff(self):
        now=[NOW];fetch=Mock(side_effect=requests.Timeout())
        service=MarketCharts(fetch,clock=lambda:now[0])
        for _ in range(3):
            with self.assertRaises(ValueError):service.get('ETH','1h')
        self.assertEqual(fetch.call_count,1)
        now[0]+=121
        with self.assertRaises(ValueError):service.get('ETH','1h')
        self.assertEqual(fetch.call_count,2)


if __name__=='__main__':unittest.main()
