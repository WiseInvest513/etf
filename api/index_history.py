"""Daily price-index research, isolated from quote snapshots and cron schedules."""
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
import json
import math
import threading
import time

import requests
from fastapi import APIRouter, HTTPException, Response
from api.us_market_session import periods_for_day
from api.refresh_control import RefreshControl

SYMBOLS = {'NDX': '^NDX', 'SPX': '^GSPC', 'DJI': '^DJI'}
PREFIX = 'wiseticks:index-history:v1:'
NY = ZoneInfo('America/New_York')


def closing_rows(payload, now):
    """Drop unfinished daily bars; provider timestamps are exchange-local sessions."""
    quotes = payload['indicators']['quote'][0]['close']
    stamps = payload['timestamp']
    if len(stamps) != len(quotes) or len(stamps) > 16000:
        raise ValueError('Invalid history arrays')
    today = datetime.fromtimestamp(now, NY).date()
    regular = next((p for p in periods_for_day(today) if p['phase'] == 'regular'), None)
    closed = (datetime.fromisoformat(regular['end']).timestamp() if regular else
              datetime.combine(today, datetime.min.time(), NY).replace(hour=16).timestamp())
    rows = []
    for stamp, close in zip(stamps, quotes):
        if close is None:
            continue
        if isinstance(stamp, bool) or not isinstance(stamp, (int, float)) or not math.isfinite(stamp):
            raise ValueError('Invalid session timestamp')
        day = datetime.fromtimestamp(stamp, NY).date()
        if day > today or (day == today and (not regular or now < closed)):
            continue
        rows.append([day.isoformat(), close])
    return rows


def validate_rows(rows):
    if not isinstance(rows, list) or not 8 <= len(rows) <= 16000:
        raise ValueError('Incomplete history')
    previous = None
    for row in rows:
        if not isinstance(row, list) or len(row) != 2:
            raise ValueError('Invalid daily observation')
        day, close = row
        parsed = date.fromisoformat(day)
        if isinstance(close, bool) or not isinstance(close, (int, float)) or not math.isfinite(close) or close <= 0:
            raise ValueError('Invalid daily close')
        if previous and not 0 < (parsed - previous).days <= 14:
            raise ValueError('Duplicate, unordered or discontinuous history')
        previous = parsed
    return rows


def statistics(rows):
    """O(n) ordered peak/trough episodes, including a separately censored open one."""
    peak = low = rows[0]
    growth = {'pct': 0, 'start': rows[0][0], 'end': rows[0][0]}
    episodes, current = [], None
    for day, close in rows[1:]:
        gain = (close / low[1] - 1) * 100
        if gain > growth['pct']:
            growth = {'pct': gain, 'start': low[0], 'end': day}
        if close < low[1]:
            low = [day, close]
        if close >= peak[1]:
            if current:
                current.update(recovery=day, days=(date.fromisoformat(day)-date.fromisoformat(peak[0])).days)
                episodes.append(current)
                current = None
            peak = [day, close]
        else:
            drawdown = (close / peak[1] - 1) * 100
            if current is None:
                current = {'peak': peak[0], 'peak_close': peak[1], 'trough': day,
                           'trough_close': close, 'drawdown_pct': drawdown, 'recovery': None}
            elif drawdown < current['drawdown_pct']:
                current.update(trough=day, trough_close=close, drawdown_pct=drawdown)
    if current:
        current['days'] = (date.fromisoformat(rows[-1][0])-date.fromisoformat(current['peak'])).days
        episodes.append(current)
    completed = [e for e in episodes if e['recovery']]
    biggest = min(episodes, key=lambda e: e['drawdown_pct']) if episodes else None
    longest = max(completed, key=lambda e: e['days']) if completed else None
    elapsed = (date.fromisoformat(rows[-1][0])-date.fromisoformat(rows[0][0])).days / 365.2425
    return {'cumulative_pct': (rows[-1][1]/rows[0][1]-1)*100,
            'cagr_pct': ((rows[-1][1]/rows[0][1])**(1/elapsed)-1)*100 if elapsed else 0,
            'max_growth': growth, 'max_drawdown': biggest, 'longest_recovery': longest,
            'ongoing': current, 'episodes': sorted(episodes, key=lambda e: e['drawdown_pct'])[:8]}


def research_snapshot(key, record):
    rows = validate_rows(record['rows'])
    as_of = date.fromisoformat(rows[-1][0])
    boundary = as_of.replace(year=as_of.year-40) if (as_of.month, as_of.day) != (2, 29) else as_of.replace(year=as_of.year-40, day=28)
    # Use the last actual close on/before the anniversary, never an interpolated value.
    starts = [i for i, row in enumerate(rows) if row[0] <= boundary.isoformat()]
    if not starts or (boundary-date.fromisoformat(rows[starts[-1]][0])).days > 7:
        raise ValueError('Less than forty years of daily history')
    window = rows[starts[-1]:]
    if len(window) < 9500:
        raise ValueError('Insufficient trading sessions')
    stats = statistics(window)
    important = {window[0][0], window[-1][0]}
    for event in stats['episodes']:
        important.update([event['peak'], event['trough'], event['recovery']])
    for event in (stats['longest_recovery'], stats['ongoing']):
        if event:
            important.update([event['peak'], event['trough'], event['recovery']])
    monthly = {}
    for day, close in window:
        monthly[day[:7]] = [day, close]
    chart = {row[0]:row for row in monthly.values()}
    chart.update({day:[day,close] for day,close in window if day in important})
    peak, drawdowns = window[0][1], {}
    for day, close in window:
        peak = max(peak, close)
        drawdowns[day] = (close/peak-1)*100
    return {'key':key, 'symbol':SYMBOLS[key], 'start':window[0][0], 'as_of':window[-1][0],
            'observations':len(window), 'basis':'daily_close_price_index', 'currency':'USD',
            'sources':record['sources'], 'metrics':stats,
            'chart':[{'date':day, 'close':close, 'drawdown_pct':drawdowns[day]} for day,close in sorted(chart.values())]}


def fetch_history(key, since, now):
    response = requests.get('https://query1.finance.yahoo.com/v8/finance/chart/'+SYMBOLS[key],
        params={'period1':int(datetime.combine(since,datetime.min.time(),timezone.utc).timestamp()),
                'period2':int(now), 'interval':'1d'}, headers={'User-Agent':'Mozilla/5.0'}, timeout=(3,12))
    response.raise_for_status()
    if len(response.content) > 8_000_000:
        raise ValueError('Oversized history')
    result = response.json()['chart']['result'][0]
    if result.get('meta', {}).get('dataGranularity') != '1d':
        raise ValueError('Daily history required')
    return closing_rows(result, now)


class IndexHistory:
    def __init__(self, read=lambda key:None, write=lambda *args:None, fetch=fetch_history, clock=time.time,
                 acquire=lambda key:'local', release=lambda *args:None):
        self.read, self.write, self.fetch, self.clock = read, write, fetch, clock
        self.refresh = RefreshControl(read, write, acquire, release, clock)
        self.memory, self.failures = {}, {}
        self.locks = {key:threading.Lock() for key in SYMBOLS}
        self.slots = threading.BoundedSemaphore(2)
        try:
            self.seed = json.loads(Path(__file__).with_name('index_history_snapshot.json').read_text())
        except (OSError, ValueError):
            self.seed = {}

    def envelope(self, key, record, stale=False):
        data = research_snapshot(key, record)
        age = (datetime.fromtimestamp(self.clock(), NY).date()-date.fromisoformat(data['as_of'])).days
        if age < 0 or record.get('checked_at', 0) > self.clock()+60:
            raise ValueError('Future research snapshot')
        return {'data':data, 'status':'stale' if stale or age > 5 else 'available',
                'checked_at':record.get('checked_at'), 'fetched_at':record.get('fetched_at')}

    def get(self, key):
        if key not in SYMBOLS:
            raise KeyError(key)
        with self.locks[key]:
            old = self.memory.get(key) or self.read(PREFIX+key) or self.seed.get(key)
            now = self.clock()
            if old:
                try:
                    envelope = self.envelope(key, old)
                except (ValueError, KeyError, TypeError):
                    old = self.seed.get(key)
                    envelope = self.envelope(key, old) if old else None
                if old and now-old.get('checked_at',0) < 21600:
                    return envelope
            if self.failures.get(key,0) > now:
                if old:
                    return self.envelope(key,old,True)
                raise ValueError('History unavailable')
            token = self.refresh.start(PREFIX+key)
            if not token:
                if old:
                    return self.envelope(key, old, True)
                raise ValueError('History refreshing or cooling down')
            try:
                if not old:
                    raise ValueError('Verified historical baseline required')
                shared = self.read(PREFIX+key)
                if shared and 0 <= now-shared.get('checked_at',0) < 21600:
                    result = self.envelope(key, shared)
                    self.memory[key] = shared
                    return result
                since = date.fromisoformat(old['rows'][-1][0])-timedelta(days=7)
                if not self.slots.acquire(timeout=1.5):
                    raise ValueError('History provider busy')
                try:
                    latest = self.fetch(key,since,now)
                finally:
                    self.slots.release()
                if not latest or latest[-1][0] < old['rows'][-1][0]:
                    raise ValueError('Regressed history')
                merged = dict(old['rows'])
                merged.update(dict(latest))
                sources = [{**source, 'end':latest[-1][0]} if source['name']=='Yahoo Finance' else source for source in old['sources']]
                record = {**old,'rows':[[day,close] for day,close in sorted(merged.items())], 'sources':sources,
                          'checked_at':now, 'fetched_at':datetime.fromtimestamp(now,timezone.utc).isoformat()}
                envelope = self.envelope(key,record)
                self.memory[key] = record
                self.write(PREFIX+key,record,90*86400)
                return envelope
            except (requests.RequestException, ValueError, KeyError, TypeError, OverflowError):
                self.refresh.failed(PREFIX+key)
                self.failures[key] = now+300
                if old:
                    return self.envelope(key,old,True)
                raise ValueError('History unavailable')
            finally:
                self.refresh.finish(PREFIX+key, token)


def create_history_router(service):
    router = APIRouter()

    @router.get('/api/index-history/{key}')
    def history(key:str, response:Response):
        response.headers['Cache-Control'] = 'public, max-age=900'
        try:
            return service.get(key.upper())
        except KeyError:
            raise HTTPException(404,'Unknown index')
        except ValueError:
            raise HTTPException(503,'Historical research temporarily unavailable',headers={'Retry-After':'300'})
    return router
