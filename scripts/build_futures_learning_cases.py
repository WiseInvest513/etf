"""Manually capture a fixed BTC perpetual teaching dataset; no scheduled refresh.

Fetch only public Binance monthly archives and verify their published SHA256.
Run explicitly with .venv/bin/python scripts/build_futures_learning_cases.py.
Never reads/writes the live market snapshots, accounts or scheduled jobs.
"""
import csv
import hashlib
import io
import json
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZipFile

import requests

MONTHS = ['2023-10', '2023-11', '2023-12'] + [f'2024-{m:02}' for m in range(1, 9)]
ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://data.binance.vision/data/futures/um/monthly/klines/BTCUSDT/1d/'


def fetch_month(month):
    name = f'BTCUSDT-1d-{month}.zip'
    url = BASE + name
    response = requests.get(url, timeout=(5, 25))
    response.raise_for_status()
    checksum = requests.get(url + '.CHECKSUM', timeout=(5, 25))
    checksum.raise_for_status()
    sha = hashlib.sha256(response.content).hexdigest()
    if sha != checksum.text.split()[0]:
        raise ValueError(f'Checksum mismatch: {month}')
    with ZipFile(io.BytesIO(response.content)) as archive:
        rows = list(csv.reader(io.StringIO(archive.read(name.replace('.zip', '.csv')).decode())))
    candles = []
    for row in rows:
        if row[0] == 'open_time':
            continue
        opened, closed = int(row[0]), int(row[6])
        o, h, low, c, volume = map(float, row[1:6])
        if not all(math.isfinite(v) for v in [o, h, low, c, volume]) or min(o, h, low, c) <= 0 or volume < 0:
            raise ValueError('Invalid numeric candle')
        if h < max(o, c) or low > min(o, c) or opened % 86400000 or closed - opened != 86399999:
            raise ValueError('Invalid OHLC or UTC interval')
        date = datetime.fromtimestamp(opened / 1000, timezone.utc).date().isoformat()
        if not date.startswith(month):
            raise ValueError('Unexpected month')
        candles.append({'date': date, 'open': o, 'high': h, 'low': low, 'close': c, 'volume': volume})
    return candles, {'month': month, 'url': url, 'checksumUrl': url + '.CHECKSUM', 'sha256': sha}


def main():
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(fetch_month, MONTHS))
    candles = [c for month, _ in results for c in month]
    dates = [datetime.fromisoformat(c['date']) for c in candles]
    if any((b - a).days != 1 for a, b in zip(dates, dates[1:])):
        raise ValueError('Missing or duplicate day')
    document = {'version': 'btc-perpetual-cases-v1', 'symbol': 'BTCUSDT', 'market': 'Binance USDⓈ-M 永续合约',
                'priceType': '合约成交价', 'interval': '1d', 'timezone': 'UTC', 'quoteCurrency': 'USDT',
                'volumeUnit': 'BTC', 'capturedAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
                'sourceUrl': 'https://github.com/binance/binance-public-data#futures',
                'archives': [source for _, source in results], 'candles': candles}
    target = ROOT / 'catalog/futures-btc-history.v1.json'
    target.write_text(json.dumps(document, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'Verified {len(results)} monthly SHA256 checksums; saved {len(candles)} UTC daily candles: {dates[0].date()} – {dates[-1].date()}')


if __name__ == '__main__':
    main()
