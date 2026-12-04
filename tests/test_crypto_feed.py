import copy
import gzip
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import time
import unittest
from unittest.mock import Mock

import requests
from starlette.requests import Request
from api.crypto_feed import CryptoFeed, FeedUnavailable, normalize_market, normalize_news, normalize_channels, PREFIX

NOW = 1795528800

def market_payload():
    return {'k':['id','s','n','p','mc','v','c24','pt'], 't':NOW*1000,
            'rows':[['bitcoin','BTC','Bitcoin',60000,1e12,2e10,-1.2,NOW],['ethereum','ETH','Ethereum',1700,2e11,1e10,2.1,NOW]]}

def response(payload=None,status=200,headers=None):
    result=Mock(status_code=status,headers=headers or {})
    result.json.return_value=payload
    if status>=400:result.raise_for_status.side_effect=requests.HTTPError(str(status))
    return result

class CryptoContracts(unittest.TestCase):
    def test_channel_summary_uses_latest_valid_publication_and_never_a_refresh_clock(self):
        payload = {'items': [
            {'channels': ['main', 'cz', 'unknown'], 'published_ts': (NOW-60)*1000},
            {'channels': ['main'], 'published_ts': (NOW-600)*1000},
            {'channels': ['elon'], 'published_ts': (NOW+3600)*1000},
            {'channels': ['binance'], 'published_ts': 'invalid'},
        ]}
        result = normalize_channels(payload, NOW)['channels']
        self.assertEqual(datetime.fromisoformat(result['main']['latest_at']).timestamp(), NOW-60)
        self.assertEqual(result['cz'], result['main'])
        self.assertIsNone(result['elon']['latest_at'])
        self.assertIsNone(result['binance']['latest_at'])
        self.assertNotIn('unknown', result)
        for invalid in [{}, {'items': None}, {'items': [{'channels': ['cz'], 'published_ts': 'invalid'}]}]:
            with self.assertRaises(ValueError): normalize_channels(invalid, NOW)

    def test_channel_summary_is_bounded_shared_and_preserves_quiet_channels(self):
        clock = [NOW]
        first = {'items': [{'channels': ['main', 'cz'], 'published_ts': (NOW-60)*1000}]}
        next_batch = {'items': [{'channels': ['main'], 'published_ts': (NOW+200)*1000}]}
        fetch = Mock(side_effect=[response(first), response(next_batch), response({'items': 'invalid'})])
        feed = CryptoFeed(fetch=fetch, clock=lambda: clock[0])
        params = {'limit': 100}
        with ThreadPoolExecutor(max_workers=6) as pool:
            initial = list(pool.map(lambda _: feed.get('channels', params), range(6)))[0]
        clock[0] += 299
        feed.get('channels', params)
        self.assertEqual(fetch.call_count, 1)
        clock[0] += 2
        updated = feed.get('channels', params)
        self.assertEqual(fetch.call_count, 2)
        self.assertEqual(updated['data']['channels']['cz'], initial['data']['channels']['cz'])
        self.assertNotEqual(updated['data']['channels']['main'], initial['data']['channels']['main'])
        self.assertEqual(fetch.call_args.kwargs['params'], {'limit': 100})
        clock[0] += 301
        failed = feed.get('channels', params)
        self.assertEqual(failed['status'], 'stale')
        self.assertEqual(failed['data'], updated['data'])

    def test_table_fields_and_safe_compressed_history(self):
        payload = market_payload()
        payload['k'] += ['r', 'cs', 'ms', 'sp', 'ic', 'bn']
        payload['rows'][0] += [1, 20116900, 21000000, '0AZaz-_', 'hash123.png', 3]
        payload['rows'][1] += [2, None, None, '<script>', '../private.svg', 0]
        first, second = normalize_market(payload)['universe']
        self.assertEqual(first['volume_24h_usd'], 2e10)
        self.assertEqual(first['circulating_supply'], 20116900)
        self.assertEqual(first['sparkline_7d'], '0AZaz-_')
        self.assertEqual(first['binance_flags'], 3)
        self.assertEqual(first['icon_url'], 'https://eqn.news/api/v1/icons/hash123.png')
        self.assertIsNone(second['circulating_supply'])
        self.assertIsNone(second['sparkline_7d'])
        self.assertIsNone(second['icon_url'])

    def test_market_uses_named_keys_and_utc_provider_time(self):
        result=normalize_market(market_payload())
        self.assertEqual([v['symbol'] for v in result['assets']],['BTC','ETH'])
        self.assertEqual(result['assets'][0]['change_24h_pct'],-1.2)
        self.assertEqual(datetime.fromisoformat(result['assets'][0]['as_of']).timestamp(),NOW)

    def test_incomplete_or_duplicate_assets_cannot_publish(self):
        for rows in [market_payload()['rows'][:1],market_payload()['rows']+[market_payload()['rows'][0]]]:
            with self.assertRaises(ValueError):normalize_market({**market_payload(),'rows':rows})
        invalid=market_payload();invalid['rows'][0][3]=True
        with self.assertRaises(ValueError):normalize_market(invalid)

    def test_news_deduplication_safe_links_and_invalid_cursor(self):
        story={'no':1,'time':'2026-11-24T13:00:00Z','zh':'中文标题\n正文','coins':['BTC'],'url':'https://eqn.news/main/1','source_url':'javascript:alert(1)'}
        result=normalize_news({'items':[story,story],'next_cursor':'not-a-cursor'})
        self.assertEqual(len(result['items']),1)
        self.assertEqual(result['items'][0]['title'],'中文标题')
        self.assertIsNone(result['items'][0]['source_url'])
        self.assertIsNone(result['next_cursor'])

    def test_dashboard_currency_units_and_provider_dates(self):
        payload = market_payload()
        payload.update(g={'mc': 2e12, 'vol': 7e10, 'mcChg': -2, 't': NOW - 300,
                          'mc7': [2100, 2000], 'mc7x': [[NOW-86400, 1200, 200, 250], [NOW, 1100, 190, 250]]},
                       fng=[[11, 'Extreme Fear', NOW-3600]],
                       liq={'t': NOW-60, 'by': {'24h': {'l': 429.4, 's': 74.9, 'rows': [['BTC', 'Bitcoin', 2.3, .98]]}},
                            'd30': [[NOW-86400, 395.6, 67.5]]})
        result = normalize_market(payload)
        self.assertEqual(result['global']['history'][0]['total'], 2.1e12)
        self.assertEqual(result['global']['history'][0]['stablecoins'], 2.5e11)
        self.assertEqual(result['liquidation']['periods']['24h']['total_usd'], 504.3e6)
        self.assertEqual(result['liquidation']['periods']['24h']['rows'][0]['short_usd'], 980000)
        self.assertEqual(result['liquidation']['history'][0]['long_usd'], 395.6e6)
        self.assertEqual(datetime.fromisoformat(result['global']['as_of']).timestamp(), NOW-300)
        self.assertEqual(datetime.fromisoformat(result['sentiment'][0]['as_of']).timestamp(), NOW-3600)

    def test_optional_market_sections_fail_independently_and_unknown_groups_stay_unknown(self):
        payload = market_payload()
        payload.update(g={'mc': None, 't': NOW}, fng=[[101, 'Greed', NOW], [None, 'Fear', NOW]],
                       liq={'t': NOW, 'by': {'24h': {'l': None, 's': 30}}})
        result = normalize_market(payload)
        self.assertEqual(len(result['assets']), 2)
        self.assertIsNone(result['global'])
        self.assertIsNone(result['liquidation'])
        self.assertEqual(result['sentiment'], [])
        self.assertIsNone(result['universe'][0]['group'])

    def test_tweets_and_ai_summaries_preserve_attribution_without_html_rendering(self):
        story = {'no': 12, 'time': '2026-11-24T13:00:00Z', 'source': 'CZ_Binance [reply]',
                 'en': 'Original post', 'zh': '原帖翻译', 'channels': ['cz', 'unknown'],
                 'url': 'https://eqn.news/monitor/12', 'source_url': 'https://x.com/cz_binance/status/12',
                 'ai': {'summary': {'points': [{'zh': '活动条件'}, {'en': 'English only'}, None, {'zh': 42}]}}}
        item = normalize_news({'items': [story]})['items'][0]
        self.assertEqual(item['channels'], ['cz'])
        self.assertEqual(item['text_en'], 'Original post')
        self.assertEqual(item['source'], 'CZ_Binance [reply]')
        self.assertEqual(item['summary_points'], ['活动条件', 'English only'])
        self.assertEqual(item['source_url'], story['source_url'])

    def test_cache_hit_does_not_call_upstream_twice(self):
        fetch=Mock(return_value=response(market_payload()));write=Mock()
        feed=CryptoFeed(fetch=fetch,write=write,clock=lambda:NOW)
        self.assertEqual(feed.get('market')['status'],'fresh');feed.get('market')
        self.assertEqual(fetch.call_count,1)
        self.assertTrue(write.call_args.args[0].startswith(PREFIX))

    def test_failed_refresh_keeps_last_good_without_writing_bad_data(self):
        clock=[NOW];fetch=Mock(side_effect=[response(market_payload()),response({'rows':[]})]);write=Mock()
        feed=CryptoFeed(fetch=fetch,write=write,clock=lambda:clock[0]);first=feed.get('market')
        clock[0]+=61
        second=feed.get('market')
        self.assertEqual(second['status'],'stale');self.assertEqual(first['data'],second['data']);self.assertEqual(write.call_count,1)

    def test_provider_time_regression_and_future_times_do_not_replace_good_snapshot(self):
        for delta in [-100,3600]:
            clock=[NOW];payload=market_payload()
            for row in payload['rows']:row[-1]+=delta
            fetch=Mock(side_effect=[response(market_payload()),response(payload)]);write=Mock()
            feed=CryptoFeed(fetch=fetch,write=write,clock=lambda:clock[0]);first=feed.get('market');clock[0]+=61
            self.assertEqual(feed.get('market')['data'],first['data']);self.assertEqual(write.call_count,1)

    def test_revalidation_preserves_old_price_time_and_marks_stale(self):
        clock=[NOW];fetch=Mock(side_effect=[response(market_payload(),headers={'ETag':'version-1'}),response(status=304)])
        feed=CryptoFeed(fetch=fetch,clock=lambda:clock[0]);first=feed.get('market');clock[0]+=400
        second=feed.get('market');self.assertEqual(second['status'],'stale');self.assertEqual(first['fetched_at'],second['fetched_at'])
        self.assertEqual(fetch.call_args.kwargs['headers']['If-None-Match'],'version-1')

    def test_retry_after_prevents_an_immediate_retry(self):
        fetch=Mock(return_value=response(status=429,headers={'Retry-After':'45'}))
        pause=Mock();feed=CryptoFeed(fetch=fetch,pause=pause,clock=lambda:NOW)
        for _ in range(2):
            with self.assertRaises(FeedUnavailable) as error:feed.get('news')
            self.assertGreaterEqual(error.exception.retry_after,45)
        self.assertEqual(fetch.call_count,1)
        pause.assert_called_once_with(45)

    def test_arbitrary_searches_have_bounded_storage_lifetime(self):
        write=Mock();feed=CryptoFeed(fetch=Mock(return_value=response({'items':[]})),write=write,clock=lambda:NOW)
        feed.get('news',{'query':'a search'})
        self.assertEqual(write.call_args.args[2],300)

    def test_concurrent_market_reads_share_one_fetch(self):
        def fetch(*_args,**_kwargs):time.sleep(.03);return response(market_payload())
        mock=Mock(side_effect=fetch);feed=CryptoFeed(fetch=mock,clock=lambda:NOW)
        with ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(lambda _:feed.get('market'),range(6)))
        self.assertTrue(all(r['status']=='fresh' for r in results));self.assertEqual(mock.call_count,1)

    def test_distributed_gate_does_not_request_provider_when_reserved(self):
        fetch=Mock();feed=CryptoFeed(fetch=fetch,reserve=lambda:False,clock=lambda:NOW)
        with self.assertRaises(FeedUnavailable):feed.get('market')
        fetch.assert_not_called()

    def test_persisted_snapshot_reuses_its_existing_timestamp(self):
        write=Mock();feed=CryptoFeed(write=write,fetch=Mock(return_value=response(market_payload())),clock=lambda:NOW);first=feed.get('market')
        record=copy.deepcopy(write.call_args.args[1]);fetch=Mock()
        replacement=CryptoFeed(read=lambda _key:record,fetch=fetch,clock=lambda:NOW+2)
        self.assertEqual(replacement.get('market')['data'],first['data']);fetch.assert_not_called()

    def test_expired_warm_instance_adopts_newer_shared_snapshot(self):
        storage = {}; clock = [NOW]
        write = lambda key, value, _ttl: storage.update({key: copy.deepcopy(value)})
        first_fetch = Mock(return_value=response(market_payload()))
        first = CryptoFeed(read=storage.get, write=write, fetch=first_fetch, clock=lambda: clock[0])
        second_fetch = Mock(return_value=response(market_payload()))
        second = CryptoFeed(read=storage.get, write=write, fetch=second_fetch, clock=lambda: clock[0])
        first.get('market'); second.get('market'); clock[0] += 61
        updated = first.get('market'); adopted = second.get('market')
        self.assertEqual(updated['checked_at'], adopted['checked_at'])
        self.assertEqual(first_fetch.call_count, 2)
        second_fetch.assert_not_called()

    def test_distributed_refresh_lease_coalesces_expired_snapshots(self):
        storage = {}; lock = threading.Lock(); leases = set(); clock = [NOW]
        def read(key):
            with lock: return copy.deepcopy(storage.get(key))
        def write(key, value, _ttl):
            with lock: storage[key] = copy.deepcopy(value)
        def acquire(key):
            with lock:
                if key in leases: return None
                leases.add(key); return 'owner'
        def release(key, _token):
            with lock: leases.discard(key)
        def fetch(*_args, **_kwargs):
            time.sleep(.03); return response(market_payload())
        fetcher = Mock(side_effect=fetch)
        feeds = [CryptoFeed(read=read, write=write, acquire=acquire, release=release, fetch=fetcher, clock=lambda: clock[0]) for _ in range(8)]
        for feed in feeds: feed.get('market')
        self.assertEqual(fetcher.call_count, 1)
        clock[0] += 61
        with ThreadPoolExecutor(max_workers=8) as pool: results = list(pool.map(lambda feed: feed.get('market'), feeds))
        self.assertTrue(all(result['data']['assets'] for result in results))
        self.assertEqual(fetcher.call_count, 2)
        for feed in feeds: feed.get('market')
        self.assertEqual(fetcher.call_count, 2)
        self.assertFalse(leases)

    def test_http_compression_etag_and_stale_cache_policy(self):
        def request(headers):
            return Request({'type': 'http', 'headers': [(key.encode(), value.encode()) for key, value in headers.items()]})
        clock = [NOW]
        fetch = Mock(side_effect=[response(market_payload()), response(status=500)])
        feed = CryptoFeed(fetch=fetch, clock=lambda: clock[0])
        first = feed.respond(request({'accept-encoding': 'gzip'}), 'market')
        self.assertEqual(first.headers['content-encoding'], 'gzip')
        self.assertEqual(json.loads(gzip.decompress(first.body))['data']['assets'][0]['symbol'], 'BTC')
        self.assertIn('s-maxage=30', first.headers['cache-control'])
        second = feed.respond(request({'if-none-match': first.headers['etag']}), 'market')
        self.assertEqual(second.status_code, 304)
        self.assertFalse(second.body)
        identity = feed.respond(request({'accept-encoding': 'gzip;q=0'}), 'market')
        self.assertNotIn('content-encoding', identity.headers)
        self.assertEqual(identity.headers['etag'], first.headers['etag'])
        clock[0] += 61
        stale = feed.respond(request({}), 'market')
        self.assertEqual(stale.headers['cache-control'], 'no-store')
        self.assertEqual(json.loads(stale.body)['status'], 'stale')
        self.assertEqual(fetch.call_count, 2)

    def test_cdn_lifetime_cannot_extend_past_provider_freshness(self):
        payload = market_payload()
        for row in payload['rows']: row[-1] -= 290
        feed = CryptoFeed(fetch=Mock(return_value=response(payload)), clock=lambda: NOW)
        request = Request({'type': 'http', 'headers': []})
        result = feed.respond(request, 'market')
        self.assertIn('s-maxage=10', result.headers['cache-control'])
        self.assertIn('max-age=10', result.headers['cache-control'])

    def test_keyword_results_are_not_edge_cached(self):
        feed = CryptoFeed(fetch=Mock(return_value=response({'items': []})), clock=lambda: NOW)
        result = feed.respond(Request({'type': 'http', 'headers': []}), 'news', {'query': 'a query'})
        self.assertEqual(result.headers['cache-control'], 'no-store')


if __name__=='__main__':unittest.main()
