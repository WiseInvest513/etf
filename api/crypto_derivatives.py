"""Read-only USDT perpetual snapshots; isolated from holdings and scheduled jobs."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import math
import threading
import time

import requests
from fastapi import APIRouter, HTTPException, Response

SYMBOLS = {'BTC', 'ETH'}
VENUES = ('OKX', 'Bybit')
PREFIX = 'wiseticks:crypto-derivatives:v1:'
TTL = 60
FAILURE_BACKOFF = 300
MAX_AGE = 300
SOURCES = {
    'OKX': 'https://www.okx.com/docs-v5/en/#public-data-rest-api-get-funding-rate',
    'Bybit': 'https://bybit-exchange.github.io/docs/v5/market/tickers',
}


def number(value, nonnegative=False):
    if value is None or isinstance(value, bool) or value == '':
        return None
    try:
        value = float(value)
        return value if math.isfinite(value) and (not nonnegative or value >= 0) else None
    except (ValueError, TypeError, OverflowError):
        return None


def timestamp(value, now, future=False):
    value = number(value)
    if value is None or not 1_500_000_000 <= value / 1000 <= now + (172800 if future else 60):
        raise ValueError('Invalid exchange timestamp')
    return datetime.fromtimestamp(value / 1000, timezone.utc).isoformat()


def normalize_okx(symbol, funding, interest, now):
    instrument = f'{symbol}-USDT-SWAP'
    if funding.get('code') != '0' or interest.get('code') != '0':
        raise ValueError('Exchange error')
    f = next(row for row in funding['data'] if row['instId'] == instrument)
    oi = next(row for row in interest['data'] if row['instId'] == instrument)
    period_end, next_end = number(f.get('fundingTime')), number(f.get('nextFundingTime'))
    hours = (next_end - period_end) / 3_600_000 if period_end and next_end else None
    return {
        'exchange': 'OKX', 'instrument': instrument, 'source_url': SOURCES['OKX'],
        'funding_rate': number(f.get('fundingRate')), 'funding_as_of': timestamp(f.get('ts'), now),
        'funding_at': timestamp(period_end, now, True) if period_end else None,
        'interval_hours': hours if hours and 0 < hours <= 24 else None,
        'open_interest': number(oi.get('oiUsd'), True), 'oi_currency': 'USD',
        'oi_coin': number(oi.get('oiCcy'), True), 'oi_basis': '交易所持仓口径',
        'oi_as_of': timestamp(oi.get('ts'), now),
    }


def normalize_bybit(symbol, payload, now):
    if payload.get('retCode') != 0 or payload['result']['category'] != 'linear':
        raise ValueError('Exchange error')
    row = next(row for row in payload['result']['list'] if row['symbol'] == f'{symbol}USDT')
    as_of = timestamp(payload.get('time'), now)
    hours = number(row.get('fundingIntervalHour'))
    return {
        'exchange': 'Bybit', 'instrument': f'{symbol}USDT', 'source_url': SOURCES['Bybit'],
        'funding_rate': number(row.get('fundingRate')), 'funding_as_of': as_of,
        'funding_at': timestamp(row['nextFundingTime'], now, True) if number(row.get('nextFundingTime')) else None,
        'interval_hours': hours if hours and 0 < hours <= 24 else None,
        # New single-side fields are explicit. Do not silently substitute the
        # legacy both-side total or assume USDT is exactly one US dollar.
        'open_interest': number(row.get('singleOpenInterestValue'), True), 'oi_currency': 'USDT',
        'oi_coin': number(row.get('singleOpenInterest'), True), 'oi_basis': '单边持仓口径',
        'oi_as_of': as_of,
    }


def fetch_snapshot(symbol, now, venues=VENUES):
    def read(url, params):
        response = requests.get(url, params=params, timeout=(2, 4))
        response.raise_for_status()
        if len(response.content) > 100_000:
            raise ValueError('Oversized snapshot')
        return response.json()

    def venue(name):
        try:
            if name == 'OKX':
                params = {'instId': f'{symbol}-USDT-SWAP'}
                return normalize_okx(symbol,
                    read('https://www.okx.com/api/v5/public/funding-rate', params),
                    read('https://www.okx.com/api/v5/public/open-interest', {**params, 'instType': 'SWAP'}), now)
            return normalize_bybit(symbol, read('https://api.bybit.com/v5/market/tickers',
                                               {'category': 'linear', 'symbol': f'{symbol}USDT'}), now)
        except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError, StopIteration):
            return None

    with ThreadPoolExecutor(max_workers=2) as pool:
        return dict(zip(venues, pool.map(venue, venues)))


class CryptoDerivatives:
    def __init__(self, read=lambda key: None, write=lambda *args: None,
                 acquire=lambda key: 'local', release=lambda *args: None,
                 fetch=fetch_snapshot, clock=time.time):
        self.read, self.write, self.acquire, self.release = read, write, acquire, release
        self.fetch, self.clock = fetch, clock
        self.memory = {}
        self.locks = {symbol: threading.Lock() for symbol in SYMBOLS}

    def envelope(self, symbol, record, failed=False):
        now = self.clock()
        rows = []
        for name in VENUES:
            row = dict(record['rows'].get(name) or {'exchange': name, 'source_url': SOURCES[name]})
            for field in ('funding', 'oi'):
                stamp = row.get(field + '_as_of')
                age = now - datetime.fromisoformat(stamp).timestamp() if stamp else None
                row[field + '_stale'] = failed or row.get('fetch_failed', False) or age is None or not -60 <= age <= MAX_AGE
            if row.get('funding_at') and datetime.fromisoformat(row['funding_at']).timestamp() <= now:
                row['funding_stale'] = True
            row['status'] = 'unavailable' if not row.get('funding_as_of') and not row.get('oi_as_of') else 'stale' if row['funding_stale'] or row['oi_stale'] else 'fresh'
            if row['status'] == 'fresh' and any(row.get(field) is None for field in ('funding_rate', 'open_interest', 'interval_hours', 'funding_at')):
                row['status'] = 'stale'
            rows.append(row)
        status = 'fresh' if all(row['status'] == 'fresh' for row in rows) else 'stale'
        return {'data': {'symbol': symbol, 'contract_type': 'USDT perpetual', 'rows': rows},
                'status': status, 'checked_at': datetime.fromtimestamp(record['checked_at'], timezone.utc).isoformat()}

    def _refresh(self, symbol, now, old):
        # A failing venue should back off independently, even across workers.
        # The shared retry_at is the earliest due time, including legacy readers.
        previous = old['rows'] if old else {}
        retry = dict(old.get('retry_by_venue', {})) if old else {}
        due = tuple(name for name in VENUES if retry.get(name, 0) <= now)
        results = self.fetch(symbol, now, due)
        rows = dict(previous)
        for name in due:
            row = results.get(name)
            if row and any(row.get(field) is not None for field in ('funding_rate', 'open_interest')):
                rows[name] = {**row, 'fetch_failed': False}
                retry[name] = now + TTL
            else:
                retry[name] = now + FAILURE_BACKOFF
                if name in previous:
                    rows[name] = {**previous[name], 'fetch_failed': True}
        return {'rows': rows, 'checked_at': now, 'retry_by_venue': retry,
                'retry_at': min(retry[name] for name in VENUES)}

    def get(self, symbol):
        if symbol not in SYMBOLS:
            raise ValueError('Unsupported symbol')
        key = PREFIX + symbol
        if not self.locks[symbol].acquire(timeout=0.5):
            old = self.memory.get(symbol) or self.read(key)
            if old:
                return self.envelope(symbol, old, True)
            raise ValueError('Snapshot refreshing')
        try:
            now = self.clock()
            old = self.memory.get(symbol)
            if not old or now >= old['retry_at'] or now < old['checked_at']:
                shared = self.read(key)
                if shared and (not old or shared['checked_at'] > old['checked_at']):
                    old = shared
            if old and not 0 <= now - old['checked_at'] < 86400:
                old = None
            if old and now < old['retry_at']:
                self.memory[symbol] = old
                return self.envelope(symbol, old)
            token = self.acquire(key)
            if not token:
                if old:
                    return self.envelope(symbol, old, True)
                raise ValueError('Snapshot refreshing')
            try:
                shared = self.read(key)
                # Another instance may have refreshed one venue before we
                # acquired the lease. Preserve its row and its retry deadline.
                if shared and 0 <= now - shared['checked_at'] < 86400 and (
                        not old or shared['checked_at'] > old['checked_at']):
                    old = shared
                if old and now < old['retry_at']:
                    self.memory[symbol] = old
                    return self.envelope(symbol, old)
                record = self._refresh(symbol, now, old)
                self.write(key, record, 86400)
                self.memory[symbol] = record
                return self.envelope(symbol, record)
            finally:
                self.release(key, token)
        finally:
            self.locks[symbol].release()


def create_crypto_derivatives_router(service):
    router = APIRouter(prefix='/api/crypto', tags=['crypto'])

    @router.get('/derivatives')
    def derivatives(response: Response, symbol: str = 'BTC'):
        if symbol not in SYMBOLS:
            raise HTTPException(400, '暂支持 BTC 和 ETH 的 USDT 永续合约')
        try:
            result = service.get(symbol)
        except ValueError:
            raise HTTPException(503, '合约数据暂未更新', headers={'Retry-After': '60', 'Cache-Control': 'no-store'}) from None
        response.headers['Cache-Control'] = 'public, max-age=15, s-maxage=15, must-revalidate' if result['status'] == 'fresh' else 'no-store'
        return result

    return router
