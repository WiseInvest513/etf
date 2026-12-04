"""Scheduled US equity sessions; independent of quote freshness and QDII jobs."""
from datetime import date, datetime, time as day_time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Response

NEW_YORK = ZoneInfo('America/New_York')
CALENDAR_START, CALENDAR_END = date(2026, 1, 1), date(2028, 12, 31)
CALENDAR_SOURCE = 'https://www.nyse.com/trade/hours-calendars'
HOURS_SOURCE = 'https://www.nasdaq.com/market-activity/stock-market-holiday-schedule'
NIGHT_SOURCE = 'https://www.nasdaq.com/newsroom/nasdaq-explains-what-is-23-5-trading'
NIGHT_LAUNCH = datetime(2026, 12, 6, 21, tzinfo=NEW_YORK)

# Explicit, issuer-verified equity dates. Federal/bond holidays are not a substitute.
# NYSE's published 2028 schedule explicitly leaves 2027-12-31 open.
HOLIDAYS = {
    2026: {'01-01':'元旦', '01-19':'马丁路德金纪念日', '02-16':'总统日',
           '04-03':'耶稣受难日', '05-25':'阵亡将士纪念日', '06-19':'六月节',
           '07-03':'独立日补休', '09-07':'劳动节', '11-26':'感恩节', '12-25':'圣诞节'},
    2027: {'01-01':'元旦', '01-18':'马丁路德金纪念日', '02-15':'总统日',
           '03-26':'耶稣受难日', '05-31':'阵亡将士纪念日', '06-18':'六月节补休',
           '07-05':'独立日补休', '09-06':'劳动节', '11-25':'感恩节', '12-24':'圣诞节补休'},
    2028: {'01-17':'马丁路德金纪念日', '02-21':'总统日', '04-14':'耶稣受难日',
           '05-29':'阵亡将士纪念日', '06-19':'六月节', '07-04':'独立日',
           '09-04':'劳动节', '11-23':'感恩节', '12-25':'圣诞节补休'},
}
EARLY_CLOSES = {'2026-11-27', '2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24'}


def day_note(day):
    if not CALENDAR_START <= day <= CALENDAR_END:
        return '交易日历待更新'
    holiday = HOLIDAYS[day.year].get(day.strftime('%m-%d'))
    if holiday:
        return holiday + '休市'
    if day.weekday() >= 5:
        return '周末休市'
    return '提前收市日' if day.isoformat() in EARLY_CLOSES else ''


def trading_day(day):
    return CALENDAR_START <= day <= CALENDAR_END and day.weekday() < 5 and day.strftime('%m-%d') not in HOLIDAYS[day.year]


def utc_text(value):
    return value.astimezone(timezone.utc).isoformat()


def periods_for_day(day):
    if not trading_day(day):
        return []
    def at(hour, minute=0, on=day):
        return datetime.combine(on, day_time(hour, minute), tzinfo=NEW_YORK)
    early = day.isoformat() in EARLY_CLOSES
    points = [('pre_market', at(4), at(9, 30)),
              ('regular', at(9, 30), at(13 if early else 16)),
              ('post_market', at(13 if early else 16), at(17 if early else 20))]
    night_start = at(21, on=day-timedelta(days=1))
    if night_start >= NIGHT_LAUNCH:
        points.insert(0, ('overnight', night_start, at(4)))
    return [{'phase':phase, 'start':utc_text(start), 'end':utc_text(end),
             'trading_date':day.isoformat(), 'early_close':early} for phase, start, end in points]


def session_snapshot(now=None):
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError('An aware UTC observation is required')
    today = now.astimezone(NEW_YORK).date()
    known = CALENDAR_START <= today <= CALENDAR_END
    days = [today + timedelta(days=offset) for offset in range(15)] if known else []
    periods = [period for day in days for period in periods_for_day(day)]
    periods.sort(key=lambda period:period['start'])
    end = min(today+timedelta(days=15), CALENDAR_END+timedelta(days=1)) if known else today
    return {'status':'available' if known else 'unavailable', 'data':{
        'server_time':utc_text(now), 'timezone':'America/New_York',
        'valid_from':utc_text(datetime.combine(today, day_time(), tzinfo=NEW_YORK)),
        'valid_until':utc_text(datetime.combine(end, day_time(), tzinfo=NEW_YORK)),
        'periods':periods, 'today':{'date':today.isoformat(), 'note':day_note(today)},
        'calendar':{'name':'美股交易日历', 'source_url':CALENDAR_SOURCE,
                    'hours_source_url':HOURS_SOURCE, 'night_source_url':NIGHT_SOURCE,
                    'verified_on':'2026-11-25', 'coverage_start':CALENDAR_START.isoformat(),
                    'coverage_end':CALENDAR_END.isoformat(), 'basis':'scheduled_equity_sessions'},
    }}


def create_session_router():
    router = APIRouter()

    @router.get('/api/market/session')
    def market_session(response:Response):
        response.headers['Cache-Control'] = 'no-store'
        return session_snapshot()

    return router
