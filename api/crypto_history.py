"""One shared daily BTC history, independent of live quotes and cron schedules."""
from datetime import date, datetime, timezone
from pathlib import Path
import hashlib
import gzip
import json
import math
import threading
import time

import requests
from fastapi import APIRouter, HTTPException, Request, Response

URL = 'https://api.blockchain.info/charts/market-price'
KEY = 'wiseticks:crypto-history:v1:btc'
DAY = 86400


def normalize_history(payload, now):
    if payload.get('status') != 'ok' or payload.get('period') != 'day':
        raise ValueError('Daily price observations required')
    today = datetime.fromtimestamp(now, timezone.utc).date()
    rows = {}
    values = payload.get('values', [])
    if not isinstance(values, list) or len(values) > 15000:
        raise ValueError('Invalid history size')
    for item in values:
        stamp, price = item.get('x'), item.get('y')
        if any(isinstance(v, bool) or not isinstance(v, (float, int)) or not math.isfinite(v) for v in (stamp, price)):
            raise ValueError('Invalid price observation')
        day = datetime.fromtimestamp(stamp, timezone.utc).date()
        if day < date(2012, 1, 1) or day >= today or price <= 0:
            continue
        if day.isoformat() in rows:
            raise ValueError('Duplicate daily observation')
        rows[day.isoformat()] = round(price, 8)
    ordered = sorted(rows.items())
    validate_rows(ordered, now)
    return [[day, price] for day, price in ordered]


def validate_rows(rows, now):
    if not isinstance(rows, list) or not 1000 <= len(rows) <= 15000:
        raise ValueError('Insufficient daily history')
    today = datetime.fromtimestamp(now, timezone.utc).date()
    previous = None
    for day, price in rows:
        current = date.fromisoformat(day)
        if isinstance(price, bool) or not isinstance(price, (float, int)) or not math.isfinite(price) or price <= 0:
            raise ValueError('Invalid price')
        if current >= today or (previous and not 0 < (current - previous).days <= 7):
            raise ValueError('Unordered, future or discontinuous history')
        previous = current
    if date.fromisoformat(rows[0][0]) > date(2012, 11, 28):
        raise ValueError('Missing early cycle history')
    return rows


def fetch_history(now):
    response = requests.get(URL, params={'timespan': 'all', 'sampled': 'false', 'format': 'json'}, timeout=(3, 10))
    response.raise_for_status()
    if len(response.content) > 2_000_000:
        raise ValueError('Oversized price history')
    return normalize_history(response.json(), now)


class CryptoHistory:
    def __init__(self, read=lambda key: None, write=lambda *args: None, acquire=lambda key: 'local',
                 release=lambda *args: None, fetch=fetch_history, clock=time.time, seed=None):
        self.read, self.write, self.acquire, self.release = read, write, acquire, release
        self.fetch, self.clock = fetch, clock
        self.lock, self.memory, self.retry_at = threading.Lock(), None, 0
        self.representation = None
        if seed is None:
            try:
                seed = json.loads(Path(__file__).with_name('crypto_history_snapshot.json').read_text())
            except (OSError, ValueError):
                seed = {}
        self.seed = seed

    def envelope(self, record, failed=False):
        rows = validate_rows(record['rows'], self.clock())
        age = (datetime.fromtimestamp(self.clock(), timezone.utc).date() - date.fromisoformat(rows[-1][0])).days
        return {'data': {'rows': rows, 'as_of': rows[-1][0], 'start': rows[0][0], 'basis': 'daily_price_observation',
                         'currency': 'USD', 'source_url': URL},
                'status': 'stale' if failed or age > 3 else 'fresh', 'fetched_at': record['fetched_at']}

    def get(self):
        with self.lock:
            now = self.clock()
            old = self.memory
            if not old or now - old.get('fetched_at', 0) >= DAY:
                old = self.read(KEY) or old or self.seed
            try:
                previous = self.envelope(old) if old else None
                if old and old.get('fetched_at', 0) > now + 60:
                    raise ValueError('Future cache')
            except (ValueError, KeyError, TypeError):
                old, previous = None, None
            if old and now - old.get('fetched_at', 0) < DAY:
                self.memory = old
                return previous
            cooldown = self.read(KEY + ':retry') or {}
            if now < max(self.retry_at, cooldown.get('until', 0)):
                if old:
                    return self.envelope(old, True)
                raise ValueError('Daily history unavailable')
            token = self.acquire(KEY)
            if not token:
                if old:
                    return self.envelope(old, True)
                raise ValueError('Daily history refreshing')
            try:
                # Another instance may have refreshed between our cache read
                # and lease acquisition. Reuse its daily snapshot.
                shared = self.read(KEY)
                if shared and 0 <= now - shared.get('fetched_at', 0) < DAY:
                    result = self.envelope(shared)
                    self.memory = shared
                    return result
                rows = self.fetch(now)
                validate_rows(rows, now)
                if old and rows[-1][0] < old['rows'][-1][0]:
                    raise ValueError('Regressed history')
                record = {'rows': rows, 'fetched_at': now}
                self.write(KEY, record, 30 * DAY)
                self.memory = record
                return self.envelope(record)
            except (requests.RequestException, ValueError, KeyError, TypeError):
                self.retry_at = now + 1800
                self.write(KEY + ':retry', {'until': self.retry_at}, 1800)
                if old:
                    return self.envelope(old, True)
                raise ValueError('Daily history unavailable') from None
            finally:
                self.release(KEY, token)

    def respond(self, request):
        result = self.get()
        marker = (result['fetched_at'], result['status'])
        cached = self.representation
        if cached is None or cached['marker'] != marker:
            body = json.dumps(result, separators=(',', ':'), allow_nan=False).encode()
            cached = {'marker': marker, 'body': body, 'gzip': gzip.compress(body, compresslevel=5, mtime=0),
                      'etag': 'W/"' + hashlib.sha256(body).hexdigest()[:32] + '"'}
            self.representation = cached
        ttl = max(0, min(3600, int(DAY - (self.clock() - result['fetched_at']))))
        headers = {'ETag': cached['etag'], 'Vary': 'Accept-Encoding',
                   'Cache-Control': f'public, max-age={min(300, ttl)}, s-maxage={ttl}, must-revalidate' if result['status'] == 'fresh' and ttl else 'no-store'}
        if any(tag.strip().removeprefix('W/') == cached['etag'].removeprefix('W/') for tag in request.headers.get('if-none-match', '').split(',')):
            return Response(status_code=304, headers=headers)
        compressed = False
        for entry in request.headers.get('accept-encoding', '').lower().split(','):
            name, *options = entry.strip().split(';')
            if name == 'gzip':
                try:
                    compressed = float(next((v.strip()[2:] for v in options if v.strip().startswith('q=')), '1')) > 0
                except ValueError:
                    compressed = False
        if compressed:
            headers['Content-Encoding'] = 'gzip'
        return Response(cached['gzip'] if compressed else cached['body'], media_type='application/json', headers=headers)


def create_crypto_history_router(history):
    router = APIRouter(prefix='/api/crypto', tags=['crypto'])

    @router.get('/btc-history')
    def btc_history(request: Request):
        try:
            return history.respond(request)
        except ValueError:
            raise HTTPException(503, '历史价格暂未更新', headers={'Retry-After': '1800', 'Cache-Control': 'no-store'}) from None
    return router
