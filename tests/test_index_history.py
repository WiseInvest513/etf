import copy
import json
from datetime import datetime, timezone
from pathlib import Path
from unittest import TestCase
from unittest.mock import Mock

from api.index_history import IndexHistory, PREFIX, closing_rows, research_snapshot, statistics, validate_rows


class IndexHistoryTests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seed = json.loads(Path('api/index_history_snapshot.json').read_text())

    def test_ordered_growth_drawdown_equal_recovery_and_open_episode(self):
        values = [100,80,160,40,120,180,90,180,170]
        rows = [[f'2020-01-{i+1:02}',value] for i,value in enumerate(values)]
        data = statistics(rows)
        self.assertEqual(data['max_growth'],{'pct':350.0,'start':'2020-01-04','end':'2020-01-06'})
        self.assertEqual(data['max_drawdown']['peak'],'2020-01-03')
        self.assertEqual(data['max_drawdown']['trough'],'2020-01-04')
        self.assertEqual(data['max_drawdown']['drawdown_pct'],-75)
        self.assertEqual(data['longest_recovery']['recovery'],'2020-01-06')
        self.assertEqual(data['longest_recovery']['days'],3)
        self.assertIsNone(data['ongoing']['recovery'])
        self.assertEqual(data['ongoing']['peak'],'2020-01-08')

    def test_growth_never_sells_before_buying(self):
        data=statistics([['2020-01-01',200],['2020-01-02',100],['2020-01-03',50],['2020-01-04',75]])
        self.assertEqual(data['max_growth']['pct'],50)
        self.assertIsNone(data['longest_recovery'])
        self.assertEqual(data['ongoing']['days'],3)

    def test_three_real_histories_cover_forty_years_and_known_crisis_dates(self):
        for key,record in self.seed.items():
            snapshot=research_snapshot(key,record)
            self.assertGreaterEqual(snapshot['observations'],10000)
            self.assertEqual(snapshot['basis'],'daily_close_price_index')
            self.assertGreaterEqual(int(snapshot['as_of'][:4])-int(snapshot['start'][:4]),40)
            dates={row['date'] for row in snapshot['chart']}
            for event in snapshot['metrics']['episodes']:
                self.assertIn(event['peak'],dates)
                self.assertIn(event['trough'],dates)
                if event['recovery']:self.assertIn(event['recovery'],dates)
        ndx=research_snapshot('NDX',self.seed['NDX'])['metrics']
        self.assertEqual(ndx['max_drawdown']['peak'],'2000-03-27')
        self.assertEqual(ndx['max_drawdown']['trough'],'2002-10-07')
        self.assertEqual(ndx['longest_recovery']['recovery'],'2015-11-03')
        self.assertAlmostEqual(ndx['max_drawdown']['drawdown_pct'],-82.8972,places=3)
        self.assertEqual(len(self.seed['DJI']['sources']),2)

    def test_invalid_or_short_history_is_never_silently_filled(self):
        good=[[f'2020-01-{i+1:02}',100+i] for i in range(8)]
        for mutate in ('duplicate','negative','nan','boolean','gap'):
            rows=copy.deepcopy(good)
            if mutate=='duplicate':rows[1][0]=rows[0][0]
            if mutate=='negative':rows[2][1]=-1
            if mutate=='nan':rows[2][1]=float('nan')
            if mutate=='boolean':rows[2][1]=True
            if mutate=='gap':rows[-1][0]='2020-02-28'
            with self.assertRaises(ValueError):validate_rows(rows)
        with self.assertRaises(ValueError):research_snapshot('DJI',{'rows':good,'sources':[]})

    def test_daily_bar_is_excluded_before_regular_close_including_early_close(self):
        stamp=lambda text:datetime.fromisoformat(text).timestamp()
        payload={'timestamp':[stamp('2026-11-25T14:30:00+00:00'),stamp('2026-11-27T14:30:00+00:00')],
                 'indicators':{'quote':[{'close':[100,110]}]}}
        self.assertEqual(len(closing_rows(payload,stamp('2026-11-27T17:59:00+00:00'))),1)
        self.assertEqual(len(closing_rows(payload,stamp('2026-11-27T18:01:00+00:00'))),2)
        self.assertEqual(closing_rows(payload,stamp('2026-11-25T20:59:00+00:00')),[])

    def test_seed_cache_allowlist_and_failure_preserve_market_date(self):
        now=[self.seed['NDX']['checked_at']+10]
        fetch=Mock(side_effect=ValueError('unavailable'));writes=[]
        service=IndexHistory(fetch=fetch,clock=lambda:now[0],write=lambda *args:writes.append(args))
        first=service.get('NDX');fetch.assert_not_called()
        with self.assertRaises(KeyError):service.get('UNKNOWN')
        now[0]+=21601
        failed=service.get('NDX')
        self.assertEqual(failed['status'],'stale')
        self.assertEqual(failed['data']['as_of'],first['data']['as_of'])
        service.get('NDX');self.assertEqual(fetch.call_count,1)
        self.assertEqual([row for row in writes if not row[0].endswith(':retry')],[])
        self.assertEqual(writes[-1][2],300)

    def test_incremental_publish_is_atomic_and_uses_own_cache_prefix(self):
        now=self.seed['SPX']['checked_at']+21601
        latest=copy.deepcopy(self.seed['SPX']['rows'][-7:])
        writes=[]
        service=IndexHistory(fetch=lambda *args:latest,clock=lambda:now,write=lambda *args:writes.append(args))
        snapshot=service.get('SPX')
        self.assertEqual(snapshot['data']['as_of'],latest[-1][0])
        self.assertEqual(len(writes),1)
        self.assertEqual(writes[0][0],PREFIX+'SPX')

    def test_future_data_cannot_publish(self):
        now=self.seed['SPX']['checked_at']+21601
        latest=[['2099-01-01',9999]];writes=[]
        service=IndexHistory(fetch=lambda *args:latest,clock=lambda:now,write=lambda *args:writes.append(args))
        before=service.seed['SPX']['rows'][-1][0]
        self.assertEqual(service.get('SPX')['data']['as_of'],before)
        self.assertEqual([row for row in writes if not row[0].endswith(':retry')],[])
        self.assertEqual(writes[-1][2],300)
