"""Bounded public OHLC snapshots. Never synthesize candles from a price line."""
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
import math
import threading
import time
import requests

from fastapi import APIRouter, HTTPException, Query, Response
from api.refresh_control import RefreshControl

PREFIX = 'wiseticks:market-charts:v2:'
SYMBOLS = {'NDX':'^NDX', 'SPX':'^GSPC', 'QQQ':'QQQ', 'DJI':'^DJI', 'BTC':'BTC-USD', 'ETH':'ETH-USD',
           'AAPL':'AAPL', 'MSFT':'MSFT', 'NVDA':'NVDA', 'GOLD':'GC=F', 'SILVER':'SI=F'}
TICKER_STOCKS = ('NDX', 'SPX', 'QQQ', 'DJI', 'NVDA', 'AAPL', 'MSFT')
PERIODS = {'1h':('1h','5d'), '4h':('1h','1mo'), '1d':('1d','3mo'), '1w':('1wk','1y')}


def finite(value):
    return not isinstance(value, bool) and isinstance(value, (int, float)) and math.isfinite(value)


def normalize_chart(payload, symbol, period, now):
    if not isinstance(payload, dict):
        raise ValueError('Missing chart')
    indicators = payload.get('indicators')
    timestamps = payload.get('timestamp')
    if not isinstance(indicators, dict) or not isinstance(timestamps, list):
        raise ValueError('Invalid OHLC payload')
    quote_rows = indicators.get('quote')
    if not isinstance(quote_rows, list) or not quote_rows or not isinstance(quote_rows[0], dict):
        raise ValueError('Missing OHLC arrays')
    quotes = quote_rows[0]
    if not all(isinstance(quotes.get(name), list) for name in ('open','high','low','close')):
        raise ValueError('Invalid OHLC arrays')
    if quotes.get('volume') is not None and not isinstance(quotes['volume'], list):
        raise ValueError('Invalid volume array')
    arrays = [quotes.get(name) or [] for name in ('open','high','low','close','volume')]
    rows, seen = [], set()
    for index, timestamp in enumerate(timestamps):
        values = [a[index] if index < len(a) else None for a in arrays]
        opening, high, low, close, volume = values
        if not finite(timestamp) or timestamp <= 0 or timestamp > now + 60:
            continue
        if not all(finite(v) and v > 0 for v in values[:4]) or low > min(opening,close) or high < max(opening,close) or low > high:
            continue
        if timestamp in seen:
            raise ValueError('Duplicate OHLC timestamp')
        seen.add(timestamp)
        rows.append({'time':int(timestamp),'open':opening,'high':high,'low':low,'close':close,'volume':volume if finite(volume) and volume >= 0 else None})
    rows.sort(key=lambda row:row['time'])
    if period == '4h':
        buckets = {}
        for row in rows:
            key = row['time'] // 14400 * 14400
            if key not in buckets:
                buckets[key] = {**row, 'time':key}
            else:
                bar = buckets[key]
                bar.update(high=max(bar['high'],row['high']),low=min(bar['low'],row['low']),close=row['close'],volume=(bar['volume']+row['volume']) if bar['volume'] is not None and row['volume'] is not None else None)
        rows = list(buckets.values())
    if len(rows) < 8:
        raise ValueError('Insufficient real OHLC history')
    meta = payload.get('meta') or {}
    if not isinstance(meta, dict):
        raise ValueError('Invalid chart metadata')
    observed = meta.get('regularMarketTime')
    if not finite(observed) or not rows[-1]['time'] <= observed <= now+60:
        observed = rows[-1]['time']
    price = meta.get('regularMarketPrice')
    if not finite(price) or price <= 0:
        price = rows[-1]['close']
    previous = meta.get('regularMarketPreviousClose') or meta.get('previousClose')
    if not finite(previous) or previous <= 0:
        previous = rows[-2]['close'] if period == '1d' else None
    change = (price/previous-1)*100 if previous else None
    return {'symbol':symbol, 'provider_symbol':SYMBOLS[symbol], 'period':period,
            'candles':rows[-45:], 'price':price, 'change_pct':change,
            'currency':meta.get('currency') or 'USD',
            'as_of':datetime.fromtimestamp(observed, timezone.utc).isoformat(),
            'source':'Yahoo Finance', 'source_url':f'https://finance.yahoo.com/quote/{SYMBOLS[symbol]}/',
            'timezone':'UTC', 'change_basis':'previous_close' if change is not None else None}


class MarketCharts:
    def __init__(self, fetch_chart, read=lambda key:None, write=lambda *args:None, clock=time.time,
                 acquire=lambda key:'local', release=lambda *args:None):
        self.fetch_chart, self.read, self.write, self.clock = fetch_chart, read, write, clock
        self.refresh = RefreshControl(read, write, acquire, release, clock)
        self.memory = {}
        self.failures = {}
        self.locks = {(symbol, period):threading.Lock() for symbol in SYMBOLS for period in PERIODS}
        self.slots = threading.BoundedSemaphore(2)

    def envelope(self, record, stale=False):
        age = self.clock()-datetime.fromisoformat(record['data']['as_of']).timestamp()
        max_age = 86400 if record['data']['symbol'] in {'BTC','ETH'} else 7*86400
        return {'data':record['data'], 'status':'stale' if stale or age > max_age else 'available', 'fetched_at':record['fetched_at']}

    def get(self, symbol, period):
        if symbol not in SYMBOLS or period not in PERIODS:
            raise KeyError('Unsupported chart')
        with self.locks[symbol,period]:
            key = f'{PREFIX}{symbol}:{period}'
            old = self.memory.get(key) or self.read(key)
            now = self.clock()
            if self.failures.get(key, 0) > now:
                raise ValueError('OHLC history unavailable')
            if old and old.get('retry_after',0) > now:
                return self.envelope(old,True)
            ttl = 300 if period in {'1h','4h'} else 1800
            if old and now-old['checked_at'] < ttl:
                return self.envelope(old)
            token = self.refresh.start(key)
            if not token:
                if old:
                    return self.envelope(old, True)
                raise ValueError('OHLC history refreshing or cooling down')
            try:
                shared = self.read(key)
                if shared and 0 <= now-shared.get('checked_at',0) < ttl:
                    self.memory[key] = shared
                    return self.envelope(shared)
                if not self.slots.acquire(timeout=1.5):
                    raise ValueError('Provider busy')
                try:
                    interval, range_ = PERIODS[period]
                    data = normalize_chart(self.fetch_chart(SYMBOLS[symbol],interval,range_),symbol,period,now)
                finally:
                    self.slots.release()
                if old and data['as_of'] < old['data']['as_of']:
                    raise ValueError('Regressed chart')
                record = {'data':data, 'checked_at':now, 'fetched_at':datetime.fromtimestamp(now,timezone.utc).isoformat()}
                self.memory[key] = record
                self.failures.pop(key, None)
                self.write(key,record,30*86400)
                return self.envelope(record)
            except (requests.RequestException, ValueError, TypeError, KeyError, IndexError):
                self.refresh.failed(key, 120)
                if old:
                    self.memory[key] = {**old,'retry_after':now+120}
                    return self.envelope(old,True)
                self.failures[key] = now + 120
                raise ValueError('OHLC history unavailable')
            finally:
                self.refresh.finish(key, token)


def create_chart_router(service):
    router = APIRouter()

    @router.get('/api/market/ticker')
    def ticker(response:Response, scope:str=Query('home')):
        if scope not in {'home', 'stocks'}:
            raise HTTPException(400, 'Unsupported ticker scope')
        symbols = TICKER_STOCKS + (('GOLD', 'SILVER') if scope == 'home' else ())
        # Reuse the OHLC cache/refresh locks; no cron or second quote pipeline.
        # Bounded workers share the provider's two existing request slots.
        def quote(symbol):
            try:
                snapshot = service.get(symbol, '1d')
                data = {key: value for key, value in snapshot['data'].items() if key != 'candles'}
                return symbol, {**data, 'status':snapshot['status'], 'fetched_at':snapshot['fetched_at']}
            except (KeyError, ValueError):
                return symbol, {'symbol':symbol, 'status':'unavailable'}
        with ThreadPoolExecutor(max_workers=2) as pool:
            quotes = dict(pool.map(quote, symbols))
        response.headers['Cache-Control'] = 'public, max-age=60'
        return {'data':{'quotes':quotes}}

    @router.get('/api/market/charts/{symbol}')
    def chart(symbol:str, response:Response, period:str=Query('1d')):
        response.headers['Cache-Control'] = 'public, max-age=60'
        try:
            return service.get(symbol.upper(),period)
        except KeyError:
            raise HTTPException(400,'Unsupported symbol or period')
        except ValueError:
            raise HTTPException(503,'Chart temporarily unavailable',headers={'Retry-After':'120'})

    return router
