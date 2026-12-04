"""Issuer-published reference ETF holdings, isolated from fund and QDII caches."""
from datetime import datetime, timezone
from html import unescape
import json
import math
from pathlib import Path
import re
import threading
import time

import requests
from fastapi import APIRouter, HTTPException, Response
from api.refresh_control import RefreshControl

PREFIX = 'wiseticks:index-reference:v2:'
SOURCES = {
    'NDX': ('QQQ', 'Invesco', 'https://dng-api.invesco.com/cache/v1/accounts/en_US/shareclasses/QQQ/holdings/fund?idType=ticker&productType=ETF', 'https://www.invesco.com/qqq-etf/en/about.html'),
    'SPX': ('VOO', 'Vanguard', 'https://investor.vanguard.com/irr/funds/profile/VOO-AdditionalFundData', 'https://investor.vanguard.com/investment-products/etfs/profile/voo'),
    'DJI': ('DIA', 'State Street', 'https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-dow-jones-industrial-average-etf-trust-dia', 'https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-dow-jones-industrial-average-etf-trust-dia'),
}
ALIASES = {'AAPL':'苹果','NVDA':'英伟达','MSFT':'微软','AMZN':'亚马逊','GOOGL':'谷歌A','GOOG':'谷歌C','META':'Meta','AVGO':'博通','MU':'美光科技','TSLA':'特斯拉','WMT':'沃尔玛','GS':'高盛','CAT':'卡特彼勒','AMGN':'安进','V':'Visa','TRV':'旅行者保险','SHW':'宣伟','HD':'家得宝','UNH':'联合健康','BRK.B':'伯克希尔B','COST':'开市客'}
DIA_SYMBOLS = {'GOLDMAN SACHS':'GS','CATERPILLAR':'CAT','MICROSOFT':'MSFT','AMGEN':'AMGN','VISA':'V','TRAVELERS':'TRV','APPLE':'AAPL','SHERWIN':'SHW','HOME DEPOT':'HD','UNITEDHEALTH':'UNH','NVIDIA':'NVDA','BOEING':'BA','AMAZON':'AMZN','AMERICAN EXPRESS':'AXP','JPMORGAN':'JPM','IBM':'IBM','MCDONALD':'MCD','SALESFORCE':'CRM','WALMART':'WMT','JOHNSON':'JNJ','HONEYWELL':'HON','CHEVRON':'CVX','COCA-COLA':'KO','NIKE':'NKE','PROCTER':'PG','VERIZON':'VZ','CISCO':'CSCO','DISNEY':'DIS','3M':'MMM','MERCK':'MRK'}


def number(value):
    if isinstance(value, bool):
        return None
    try:
        value = float(str(value).replace('%', '').replace(',', '').strip())
        return value if math.isfinite(value) else None
    except (TypeError, ValueError):
        return None


def iso_date(value):
    value = str(value or '').strip()
    for fmt in ('%Y-%m-%d', '%m/%d/%Y', '%b %d %Y'):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    raise ValueError('Missing issuer disclosure date')


def normalize_portfolio(key, payload):
    ticker, source, _, page = SOURCES[key]
    if key in {'NDX', 'SPX'} and not isinstance(payload, dict):
        raise ValueError('Invalid issuer payload')
    if key == 'DJI' and not isinstance(payload, str):
        raise ValueError('Invalid issuer document')
    if key == 'NDX':
        date = iso_date(payload.get('effectiveDate'))
        if not isinstance(payload.get('holdings'), list) or not all(isinstance(h, dict) for h in payload['holdings']):
            raise ValueError('Invalid issuer holdings')
        raw = [(h.get('ticker'), h.get('issuerName'), h.get('percentageOfTotalNetAssets')) for h in payload.get('holdings', [])]
    elif key == 'SPX':
        details = payload.get('holdingDetails') or {}
        if not isinstance(details, dict) or not isinstance(details.get('equityHoldings'), list) or not all(isinstance(h, dict) for h in details['equityHoldings']):
            raise ValueError('Invalid issuer holdings')
        date = iso_date(details.get('asOfDate'))
        raw = [(h.get('ticker'), h.get('securityLongDescription'), h.get('marketValuePercentage')) for h in details.get('equityHoldings', [])]
    else:
        match = re.search(r'<h3[^>]*>\s*Fund Top Holdings\s*<span[^>]*>as of\s+([^<]+)</span>\s*</h3>([\s\S]*?)</table>', payload, re.I)
        if not match:
            raise ValueError('Issuer holdings table changed')
        date, raw = iso_date(match[1]), []
        for row in re.findall(r'<tr[^>]*>([\s\S]*?)</tr>', match[2], re.I):
            cells = [unescape(re.sub(r'<[^>]+>', '', v)).strip() for v in re.findall(r'<td[^>]*>([\s\S]*?)</td>', row, re.I)]
            if len(cells) < 2:
                continue
            symbol = next((v for name, v in DIA_SYMBOLS.items() if name in cells[0].upper()), None)
            # An unfamiliar new constituent is kept by name, without inventing a ticker.
            raw.append((symbol, cells[0], cells[-1]))
    if len(raw) < 10:
        raise ValueError('Incomplete issuer portfolio')
    holdings, seen = [], set()
    for symbol, name, weight in raw:
        weight = number(weight)
        symbol = str(symbol or '').upper().replace('BRK/B', 'BRK.B').replace('BRK-B', 'BRK.B')
        if not name or weight is None or not 0 < weight <= 100:
            continue
        if symbol and not re.fullmatch(r'[A-Z0-9.\-]{1,18}', symbol):
            continue
        identity = symbol or name
        if identity in seen:
            raise ValueError('Duplicate issuer holding')
        seen.add(identity)
        holdings.append({'symbol': symbol, 'name': ALIASES.get(symbol, name), 'issuer_name': name, 'weight': weight, 'currency': 'USD'})
    holdings.sort(key=lambda h: h['weight'], reverse=True)
    top = holdings[:10]
    total = sum(h['weight'] for h in top)
    if len(top) != 10 or not 5 <= total <= 100.001:
        raise ValueError('Invalid issuer weights')
    return {'key':key, 'ticker':ticker, 'source':source, 'source_url':page, 'as_of':date,
            'holdings':top, 'top_weight':round(total, 4), 'kind':'reference_etf_holdings',
            'disclosure_frequency':'monthly' if key == 'SPX' else 'daily'}


class IndexReferences:
    def __init__(self, read=lambda key:None, write=lambda *args:None, fetch=requests.get, clock=time.time,
                 acquire=lambda key:'local', release=lambda *args:None):
        self.read, self.write, self.fetch, self.clock = read, write, fetch, clock
        self.refresh = RefreshControl(read, write, acquire, release, clock)
        self.memory = {}
        self.locks = {key:threading.Lock() for key in SOURCES}
        try:
            self.seed = json.loads(Path(__file__).with_name('index_reference_snapshot.json').read_text())
        except (OSError, ValueError):
            self.seed = {}

    def envelope(self, record, stale=False):
        data = record['data']
        age = (datetime.fromtimestamp(self.clock(), timezone.utc).date() - datetime.fromisoformat(data['as_of']).date()).days
        limit = 50 if data['disclosure_frequency'] == 'monthly' else 7
        return {'data':data, 'status':'stale' if stale or age > limit else 'available',
                'checked_at':record.get('checked_at'), 'fetched_at':record.get('fetched_at')}

    def get(self, key):
        if key not in SOURCES:
            raise KeyError(key)
        with self.locks[key]:
            cache_key = PREFIX + key
            old = self.memory.get(key) or self.read(cache_key)
            if not old and self.seed.get(key):
                old = {'data':self.seed[key], 'checked_at':0, 'fetched_at':None}
            now = self.clock()
            if old and old.get('retry_after', 0) > now:
                return self.envelope(old, True)
            if old and now - old.get('checked_at', 0) < 21600:
                return self.envelope(old)
            token = self.refresh.start(cache_key)
            if not token:
                if old:
                    return self.envelope(old, True)
                raise ValueError('Issuer reference refreshing or cooling down')
            try:
                shared = self.read(cache_key)
                if shared and 0 <= now-shared.get('checked_at',0) < 21600:
                    self.memory[key] = shared
                    return self.envelope(shared)
                response = self.fetch(SOURCES[key][2], headers={'User-Agent':'Mozilla/5.0', 'Accept':'application/json,text/html', 'Referer':SOURCES[key][3]}, timeout=(3, 9))
                response.raise_for_status()
                if len(response.content) > 3_000_000:
                    raise ValueError('Oversized issuer response')
                data = normalize_portfolio(key, response.text if key == 'DJI' else response.json())
                if data['as_of'] > datetime.fromtimestamp(now, timezone.utc).date().isoformat():
                    raise ValueError('Future issuer disclosure')
                if old and data['as_of'] < old['data']['as_of']:
                    raise ValueError('Regressed issuer disclosure')
                record = {'data':data, 'checked_at':now, 'fetched_at':datetime.fromtimestamp(now, timezone.utc).isoformat()}
                self.memory[key] = record
                self.write(cache_key, record, 90 * 86400)
                return self.envelope(record)
            except (requests.RequestException, ValueError, TypeError, KeyError):
                self.refresh.failed(cache_key)
                if old:
                    self.memory[key] = {**old, 'retry_after':now+300}
                    return self.envelope(old, True)
                raise ValueError('Issuer reference unavailable')
            finally:
                self.refresh.finish(cache_key, token)


def create_reference_router(service):
    router = APIRouter()

    @router.get('/api/index-reference/{key}')
    def reference(key:str, response:Response):
        response.headers['Cache-Control'] = 'public, max-age=300'
        try:
            return service.get(key.upper())
        except KeyError:
            raise HTTPException(404, 'Unknown index reference')
        except ValueError:
            raise HTTPException(503, 'Issuer reference temporarily unavailable', headers={'Retry-After':'300'})

    return router
