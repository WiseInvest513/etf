"""Manual, local research snapshots. No cron, credentials, or production writes."""
import argparse
import os
import sys
from zoneinfo import ZoneInfo
import concurrent.futures as cf
from datetime import datetime, timezone, date, timedelta
import email.utils
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).parent
sys.path.insert(0,str(ROOT.parent))
from api.snapshot_files import save_snapshot

OUT = ROOT / 'data'
NOW = None
FAILED = False
CATALOG = json.loads((ROOT / 'taxonomy.json').read_text())

def read(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json,text/xml,*/*', 'Referer': 'https://www.nasdaq.com/'})
    with urllib.request.urlopen(req, timeout=16) as response:
        data=response.read(5_000_001)
        if len(data)>5_000_000: raise ValueError('Source response exceeds 5 MB')
        return data

def save(name, value):
    global FAILED
    try:
        value['fetchedAt']=datetime.now(timezone.utc).isoformat()
        save_snapshot(OUT / name,value)
    except (OSError,ValueError,TypeError) as exc:
        FAILED=True
        print('snapshot retained',name,type(exc).__name__,flush=True)

def quote(symbol):
    try:
        data = json.loads(read(f'https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=5d'))['chart']['result'][0]
        m = data['meta']
        # chartPreviousClose is the start of the range, not yesterday's close.
        price, pct = m.get('regularMarketPrice'), m.get('regularMarketChangePercent')
        closes = data.get('indicators', {}).get('quote', [{}])[0].get('close', [])
        history = [{'at': t, 'close': v} for t, v in zip(data.get('timestamp', []), closes) if v is not None]
        previous = m.get('previousClose')
        if pct is None and len(history) > 1 and price is not None:
            previous = history[-2]['close']
            pct = (price / previous - 1) * 100 if previous else None
        if previous is None and pct is not None and price is not None and pct != -100:
            previous = price / (1 + pct / 100)
        return {'symbol': symbol, 'name': m.get('longName') or m.get('shortName'), 'price': price,
                'changePct': pct, 'change': price-previous if price is not None and previous is not None else None,
                'asOf': datetime.fromtimestamp(m['regularMarketTime'], timezone.utc).isoformat(),
                'currency': m.get('currency'), 'session': 'regular', 'basis': 'previous_regular_close',
                'history': history, 'source': 'Yahoo Finance', 'url': f'https://finance.yahoo.com/quote/{symbol}/'}
    except Exception:
        return {'symbol': symbol, 'price': None, 'changePct': None, 'status': 'unavailable'}

def main(argv=None):
    global OUT,NOW,FAILED
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--start',type=date.fromisoformat,default=datetime.now(ZoneInfo('America/New_York')).date())
    parser.add_argument('--days',type=int,default=30)
    parser.add_argument('--output',type=Path,default=ROOT/'data')
    args=parser.parse_args(argv)
    if not 1<=args.days<=90: parser.error('--days must be between 1 and 90')
    if os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV') or os.environ.get('APP_ENV','').lower() in {'production','prod'}:
        parser.error('Manual filesystem collection is disabled in production')
    OUT=args.output
    NOW=datetime.now(timezone.utc).isoformat()
    FAILED=False
    symbols = sorted({s for sector in CATALOG['sectors'] for s in sector['primary_symbols']})
    with cf.ThreadPoolExecutor(max_workers=8) as pool:
        quotes = list(pool.map(quote, symbols))
    save('quotes.json', {'fetchedAt': NOW, 'kind': 'manual_public_snapshot', 'quotes': quotes})
    print('quotes', sum(q.get('price') is not None for q in quotes), '/', len(quotes), flush=True)

    def day_events(day):
        url = f'https://api.nasdaq.com/api/calendar/earnings?date={day}'
        try:
            payload = json.loads(read(url)).get('data') or {}
            rows = payload.get('rows')
            if rows is None:
                return {'date': day, 'status': 'unavailable', 'events': []}
            events = []
            for row in rows:
                if row.get('symbol') not in symbols and row.get('symbol') not in {'WMT', 'DE', 'BIDU', 'BILI', 'PDD', 'LI', 'COST', 'ZM', 'INTU', 'WDAY', 'HPQ'}:
                    continue
                timing = {'time-pre-market': 'before', 'time-after-hours': 'after'}.get(row.get('time'), 'unknown')
                events.append({'symbol': row['symbol'], 'name': row.get('name'), 'date': day, 'session': timing,
                               'confirmation': 'estimated', 'epsEstimate': row.get('epsForecast'), 'epsActual': None,
                               'fiscalPeriod': row.get('fiscalQuarterEnding'), 'source': 'Nasdaq 财报日历', 'url': f'https://www.nasdaq.com/market-activity/earnings?date={day}'})
            return {'date': day, 'status': 'available', 'events': events}
        except Exception:
            return {'date': day, 'status': 'unavailable', 'events': []}

    # Explicit period from the user's task; do not invent future schedules.
    days = [(args.start+timedelta(days=i)).isoformat() for i in range(args.days) if (args.start+timedelta(days=i)).weekday()<5]
    with cf.ThreadPoolExecutor(max_workers=6) as pool:
        calendar = list(pool.map(day_events, days))
    save('calendar.json', {'fetchedAt': NOW, 'timezone': 'America/New_York', 'coverage': calendar})
    print('calendar', sum(x['status']=='available' for x in calendar), 'days', sum(len(x['events']) for x in calendar), 'tracked events', flush=True)

    feeds = [('Yahoo Finance', 'company', 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=NVDA,MU,MSFT,AVGO,QQQ&region=US&lang=en-US'),
             ('Federal Reserve', 'macro', 'https://www.federalreserve.gov/feeds/press_all.xml')]
    items = []
    for source, channel, url in feeds:
        try:
            root = ET.fromstring(read(url))
            for node in root.findall('.//item')[:12]:
                # Read only public headlines, timestamp and original links, not article bodies.
                title = (node.findtext('title') or '').strip()
                link = (node.findtext('link') or '').strip()
                published = (node.findtext('pubDate') or '').strip()
                try: published = email.utils.parsedate_to_datetime(published).isoformat()
                except (ValueError, TypeError): published = None
                if title and link:
                    items.append({'title': title, 'url': link, 'publishedAt': published, 'source': source, 'channel': channel})
        except Exception as exc:
            print('feed unavailable', source, type(exc).__name__, flush=True)
    save('news.json', {'fetchedAt': NOW, 'items': items})
    print('news', len(items), flush=True)

    return 2 if FAILED else 0

if __name__=='__main__':
    raise SystemExit(main())
