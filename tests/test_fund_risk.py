import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock

import requests

from api.fund_risk import FundRisk, PREFIX, TTL, one_year_drawdown

NOW = datetime(2026, 11, 25, tzinfo=timezone.utc).timestamp()


def points():
    end = datetime(2026, 11, 24, tzinfo=timezone.utc)
    return [[int((end - timedelta(days=400-i)).timestamp()*1000), 1.0] for i in range(401)]


def response(values):
    text = 'var Data_ACWorthTrend = ' + json.dumps(values) + ';'
    return Mock(text=text, content=text.encode(), raise_for_status=Mock())


class DrawdownContracts(unittest.TestCase):
    def test_peak_to_later_trough_is_not_rolling_return(self):
        values=points();values[100][1]=2;values[200][1]=1.5;values[-1][1]=2.5
        # Baseline/end return is positive, but the intervening fall is -50%.
        self.assertEqual(one_year_drawdown(values, NOW)['max_drawdown_1y'], -50)

    def test_old_peak_outside_window_is_excluded(self):
        values=points();values[0][1]=10
        result=one_year_drawdown(values, NOW)
        self.assertEqual(result['max_drawdown_1y'],0)
        self.assertEqual(result['samples'],366)
        self.assertEqual(result['as_of'],'2026-11-24')

    def test_short_sparse_and_conflicting_histories_are_not_filled_with_zero(self):
        values=points()
        self.assertIsNone(one_year_drawdown(values[-200:], NOW)['max_drawdown_1y'])
        self.assertIsNone(one_year_drawdown(values[::10], NOW)['max_drawdown_1y'])
        with self.assertRaises(ValueError):one_year_drawdown(values+[[values[-1][0],2]], NOW)
        self.assertEqual(one_year_drawdown(values+[values[-1]], NOW)['samples'],366)

    def test_future_history_rejected(self):
        values=points();values[-1][0]=int((NOW+3*86400)*1000)
        with self.assertRaises(ValueError):one_year_drawdown(values,NOW)

    def test_cache_is_isolated_and_warm_reads_skip_provider(self):
        fetch=Mock(return_value=response(points()));write=Mock()
        service=FundRisk(['017641'],fetch=fetch,write=write,clock=lambda:NOW)
        first=service.get('017641');second=service.get('017641')
        self.assertEqual(first,second);self.assertEqual(fetch.call_count,1)
        self.assertEqual(write.call_args.args[0],PREFIX+'017641')
        with self.assertRaises(KeyError):service.get('999999')
        self.assertEqual(fetch.call_count,1)

    def test_bad_refresh_keeps_dated_good_data_and_backs_off(self):
        clock=[NOW];fetch=Mock(side_effect=[response(points()),requests.Timeout()]);write=Mock()
        service=FundRisk(['017641'],fetch=fetch,write=write,clock=lambda:clock[0])
        first=service.get('017641');clock[0]+=TTL+1
        second=service.get('017641');third=service.get('017641')
        self.assertEqual(second['data'],first['data']);self.assertEqual(second['status'],'stale')
        self.assertEqual(third['status'],'stale');self.assertEqual(fetch.call_count,2)
        self.assertEqual(sum(not call.args[0].endswith(':retry') for call in write.call_args_list),1)

    def test_provider_date_regression_cannot_overwrite_good_cache(self):
        values=points();old=[[timestamp-86400000,value] for timestamp,value in values]
        clock=[NOW];fetch=Mock(side_effect=[response(values),response(old)]);write=Mock()
        service=FundRisk(['017641'],fetch=fetch,write=write,clock=lambda:clock[0])
        first=service.get('017641');clock[0]+=TTL+1
        second=service.get('017641')
        self.assertEqual(second['data'],first['data']);self.assertEqual(sum(not call.args[0].endswith(':retry') for call in write.call_args_list),1)


if __name__=='__main__':unittest.main()
