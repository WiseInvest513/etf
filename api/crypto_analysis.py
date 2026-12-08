"""Bounded public spot OHLCV for BTC/ETH analysis. No accounts or scheduled jobs."""
from datetime import datetime, timezone
import math
import threading
import time

import requests
from fastapi import APIRouter, HTTPException, Response

INTERVALS = {'15m': 900, '1h': 3600, '4h': 14400, '1d': 86400}
SYMBOLS = ('BTC', 'ETH')
PREFIX = 'wiseticks:crypto-analysis:v1:'


def iso(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def normalize_candles(payload, symbol, interval, now):
    duration = INTERVALS[interval] * 1000
    if not isinstance(payload, list) or not 50 <= len(payload) <= 1000:
        raise ValueError('Insufficient candles')
    result = []
    for row in payload:
        if not isinstance(row, list) or len(row) < 7 or any(isinstance(v, bool) for v in row[:7]):
            raise ValueError('Invalid candle')
        opened, closed = row[0], row[6]
        if not isinstance(opened, int) or not isinstance(closed, int):
            raise ValueError('Invalid timestamp')
        o, h, lo, c, volume = map(float, row[1:6])
        if (not all(math.isfinite(v) for v in (o, h, lo, c, volume)) or min(o, h, lo, c) <= 0
                or volume < 0 or h < max(o, c) or lo > min(o, c) or lo > h
                or opened % duration or closed - opened != duration - 1 or opened > now * 1000
                or (result and opened - payload[len(result) - 1][0] != duration)):
            raise ValueError('Invalid or discontinuous candles')
        result.append({'asset': symbol.lower(), 'symbol': symbol + 'USDT', 'interval': interval,
                       'quoteCurrency': 'USDT', 'openedAt': iso(opened), 'closedAt': iso(closed),
                       'open': o, 'high': h, 'low': lo, 'close': c, 'volume': volume,
                       'state': 'closed' if closed < now * 1000 else 'forming'})
    return result


def fetch_candles(symbol, interval, now):
    response = requests.get('https://data-api.binance.vision/api/v3/klines',
                            params={'symbol': symbol + 'USDT', 'interval': interval, 'limit': 1000},
                            timeout=(3, 7))
    response.raise_for_status()
    if len(response.content) > 1_000_000:
        raise ValueError('Oversized candles')
    return normalize_candles(response.json(), symbol, interval, now)


class CryptoAnalysis:
    def __init__(self, read=lambda key: None, write=lambda *args: None,
                 acquire=lambda key: 'local', release=lambda *args: None,
                 fetch=fetch_candles, clock=time.time):
        self.read, self.write, self.acquire, self.release = read, write, acquire, release
        self.fetch, self.clock = fetch, clock
        self.memory = {}
        self.locks = {(s, i): threading.Lock() for s in SYMBOLS for i in INTERVALS}
        self.slots = threading.BoundedSemaphore(2)

    def envelope(self, record, failed=False):
        if not record or not record.get('candles'):
            raise ValueError('Candles unavailable')
        candles = record['candles']
        age = self.clock() - record['checked_at']
        last_open = datetime.fromisoformat(candles[-1]['openedAt'].replace('Z', '+00:00')).timestamp()
        stale = failed or record.get('failed') or not 0 <= age <= 120 or self.clock() - last_open >= INTERVALS[candles[-1]['interval']] + 120
        # Preserve the observed forming/closed state of cached candles. A failed
        # refresh must not turn an incomplete historical candle into a final one.
        return {'data': {'candles': candles, 'source': 'Binance Spot', 'quote_currency': 'USDT',
                         'source_url': 'https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints'},
                'status': 'stale' if stale else 'fresh', 'checked_at': iso(record['checked_at'] * 1000)}

    def get(self, symbol, interval):
        if symbol not in SYMBOLS or interval not in INTERVALS:
            raise ValueError('Unsupported scope')
        key = PREFIX + symbol + ':' + interval
        lock = self.locks[(symbol, interval)]
        if not lock.acquire(timeout=.5):
            return self.envelope(self.memory.get(key) or self.read(key), True)
        try:
            now = self.clock()
            old = self.memory.get(key) or self.read(key)
            if old and not 0 <= now - old['checked_at'] < 86400:
                old = None
            if old and now < old['retry_at']:
                return self.envelope(old)
            token = self.acquire(key)
            if not token:
                return self.envelope(old, True)
            try:
                shared = self.read(key)
                if shared and 0 <= now - shared['checked_at'] < 86400 and now < shared['retry_at']:
                    self.memory[key] = shared
                    return self.envelope(shared)
                if not self.slots.acquire(timeout=.5):
                    return self.envelope(old, True)
                try:
                    candles = self.fetch(symbol, interval, now)
                    record = {'candles': candles, 'checked_at': now, 'retry_at': now + 60, 'failed': False}
                except (requests.RequestException, ValueError, TypeError, KeyError, OverflowError):
                    record = {**(old or {'candles': [], 'checked_at': now}), 'retry_at': now + 300, 'failed': True}
                finally:
                    self.slots.release()
                self.memory[key] = record
                self.write(key, record, 86400)
                return self.envelope(record)
            finally:
                self.release(key, token)
        finally:
            lock.release()


def create_crypto_analysis_router(service):
    router = APIRouter(prefix='/api/crypto', tags=['crypto'])

    @router.get('/analysis')
    def analysis(response: Response, symbol: str = 'BTC', interval: str = '4h'):
        if symbol not in SYMBOLS or interval not in INTERVALS:
            raise HTTPException(400, '仅支持 BTC / ETH 与 15m、1h、4h、1d 周期')
        try:
            result = service.get(symbol, interval)
        except ValueError:
            raise HTTPException(503, 'K 线暂未更新，请稍后重试', headers={'Retry-After': '60', 'Cache-Control': 'no-store'}) from None
        response.headers['Cache-Control'] = 'public, max-age=15, s-maxage=15, must-revalidate' if result['status'] == 'fresh' else 'no-store'
        return result

    return router
