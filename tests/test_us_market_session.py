import asyncio
from datetime import date, datetime
import unittest

import httpx
from fastapi import FastAPI
from api.us_market_session import create_session_router, periods_for_day, session_snapshot, trading_day


def at(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


def active_period(snapshot, now):
    return next((period for period in snapshot['data']['periods'] if at(period['start']) <= now < at(period['end'])), None)


class MarketSessionTests(unittest.TestCase):
    def test_current_winter_after_hours_and_regular_boundaries(self):
        for timestamp, expected in [('2026-11-24T09:00:00Z','pre_market'),
                                    ('2026-11-24T14:29:59Z','pre_market'),
                                    ('2026-11-24T14:30:00Z','regular'),
                                    ('2026-11-24T21:00:00Z','post_market'),
                                    ('2026-11-25T00:59:59Z','post_market'),
                                    ('2026-11-25T01:00:00Z',None)]:
            now=at(timestamp);period=active_period(session_snapshot(now),now)
            self.assertEqual(period['phase'] if period else None,expected,timestamp)

    def test_summer_winter_and_dst_weekends_use_new_york_zone(self):
        winter=periods_for_day(date(2026,1,20));summer=periods_for_day(date(2026,7,6))
        self.assertIn('14:30:00',winter[1]['start']);self.assertIn('13:30:00',summer[1]['start'])
        self.assertIn('08:00:00',periods_for_day(date(2026,3,9))[0]['start'])
        self.assertIn('09:00:00',periods_for_day(date(2026,11,2))[0]['start'])

    def test_thanksgiving_closed_and_short_day_has_shortened_extended_hours(self):
        self.assertEqual(periods_for_day(date(2026,11,26)),[])
        periods=periods_for_day(date(2026,11,27))
        self.assertEqual(periods[1]['end'],'2026-11-27T18:00:00+00:00')
        self.assertEqual(periods[2]['end'],'2026-11-27T22:00:00+00:00')
        self.assertTrue(all(period['early_close'] for period in periods))
        self.assertIn('感恩节',session_snapshot(at('2026-11-26T17:00:00Z'))['data']['today']['note'])

    def test_weekends_and_observed_holidays_are_not_trading_days(self):
        for day in [date(2026,11,28),date(2026,7,3),date(2027,6,18),date(2027,12,24)]:
            self.assertFalse(trading_day(day))
        self.assertTrue(trading_day(date(2026,7,2)))
        self.assertTrue(trading_day(date(2027,12,31)))

    def test_overnight_launch_weekends_and_holiday_reopening(self):
        self.assertNotIn('overnight',[p['phase'] for p in periods_for_day(date(2026,12,4))])
        first=periods_for_day(date(2026,12,7))[0]
        self.assertEqual(first['phase'],'overnight');self.assertEqual(first['start'],'2026-12-07T02:00:00+00:00')
        self.assertEqual(first['end'],'2026-12-07T09:00:00+00:00')
        # Sunday night is Monday's trading date, not a false weekend closure.
        now=at('2026-12-07T03:00:00Z');self.assertEqual(active_period(session_snapshot(now),now)['trading_date'],'2026-12-07')
        self.assertEqual(periods_for_day(date(2027,1,1)),[])
        self.assertEqual(periods_for_day(date(2027,11,26))[0]['start'],'2027-11-26T02:00:00+00:00')

    def test_calendar_coverage_expires_without_inventing_a_session(self):
        result=session_snapshot(at('2029-01-02T16:00:00Z'))
        self.assertEqual(result['status'],'unavailable');self.assertEqual(result['data']['periods'],[])
        with self.assertRaises(ValueError):session_snapshot(datetime(2026,11,25))

    def test_route_is_public_uncached_and_returns_time_not_quote_freshness(self):
        async def run():
            app=FastAPI();app.include_router(create_session_router())
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
                result=await client.get('/api/market/session')
                self.assertEqual(result.status_code,200);self.assertEqual(result.headers['cache-control'],'no-store')
                self.assertIn('server_time',result.json()['data'])
                self.assertNotIn('market_as_of',result.json()['data'])
        asyncio.run(run())


if __name__=='__main__':unittest.main()
