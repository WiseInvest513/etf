"""Bounded, opt-in filesystem pilot for shared stock snapshots.

No network, database, provider credentials or production writes. Files are
compressed and replaced atomically; repeated polling never appends tick history.
This local adapter is not a durable serverless/object-storage deployment.
"""
import copy
import fcntl
import gzip
import json
import os
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path

from api.stock_quotes import SYMBOL, instant, number, public_quotes

FORMAT = 'wiseticks.stock-store.v1'
MAX_DOCUMENT_BYTES = 4 * 1024 * 1024
SESSION_FIELDS = ('close', 'preMarket', 'postMarket')


def _encoded(value):
    raw = json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True,
                     separators=(',', ':')).encode('utf-8')
    if len(raw) > MAX_DOCUMENT_BYTES:
        raise ValueError('Stock document exceeds the uncompressed size limit')
    return gzip.compress(raw, mtime=0)


def _read(path):
    if not path.exists():
        return None
    if path.stat().st_size > MAX_DOCUMENT_BYTES:
        raise ValueError('Compressed stock file exceeds the size limit')
    with gzip.open(path, 'rb') as handle:
        raw = handle.read(MAX_DOCUMENT_BYTES + 1)
    if len(raw) > MAX_DOCUMENT_BYTES:
        raise ValueError('Existing stock document exceeds the size limit')
    document = json.loads(raw)
    if not isinstance(document, dict) or document.get('format') != FORMAT or not isinstance(document.get('quotes'), dict):
        raise ValueError('Unrecognized stock document; existing file retained')
    if len(document['quotes']) > 500:
        raise ValueError('Existing stock file exceeds the symbol limit')
    if 'tradingDate' in document:
        _checked_day(document['tradingDate'])
    for symbol, row in document['quotes'].items():
        if not SYMBOL.fullmatch(symbol) or not isinstance(row, dict):
            raise ValueError('Invalid stored stock record')
        points = [row] if 'tradingDate' not in document else []
        points += [row[key] for key in SESSION_FIELDS if key in row]
        if 'tradingDate' in document and 'close' not in row:
            raise ValueError('Daily record has no close')
        for point in points:
            if (not isinstance(point, dict) or number(point.get('price')) is None or point['price'] <= 0
                    or not instant(point.get('asOf')) or (point.get('fetchedAt') and not instant(point['fetchedAt']))):
                raise ValueError('Invalid stored price; existing file retained')
            if 'tradingDate' in point:
                _checked_day(point['tradingDate'])
    return document


def _checked_day(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError('Invalid trading date')


def _atomic_replace(path, data):
    """Keep the last complete file even if serialization or writing fails."""
    if path.exists() and path.read_bytes() == data:
        return False
    name = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.stock-write-', delete=False) as handle:
            name = handle.name
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(name, path)
        return True
    finally:
        if name and os.path.exists(name):
            os.unlink(name)


def _rank(quote):
    return (instant(quote.get('asOf')), instant(quote.get('fetchedAt')) or datetime.min.replace(tzinfo=timezone.utc))


def _material(quote):
    return {k: v for k, v in quote.items() if k not in {'fetchedAt', 'status'}}


def _merged(previous, incoming):
    """Each session has its own last good observation, never a combined price."""
    result = copy.deepcopy(previous)
    for symbol, new in incoming.items():
        old = result.get(symbol)
        if old is None:
            result[symbol] = copy.deepcopy(new)
            continue
        if old.get('currency') != new.get('currency'):
            # Currency/security remapping needs explicit reconciliation.
            continue
        winner = new if _rank(new) >= _rank(old) else old
        merged = {k: copy.deepcopy(v) for k, v in winner.items() if k not in SESSION_FIELDS}
        for key in SESSION_FIELDS:
            choices = [q[key] for q in (old, new) if q.get(key)]
            if choices:
                merged[key] = copy.deepcopy(max(choices, key=_rank))
        result[symbol] = merged
    return result


class LocalStockQuoteStore:
    """One latest file + one file per trading date, with explicit hard bounds.

    Reaching an archive limit stops new archive writes, NOT latest-price updates.
    Nothing is automatically deleted to make room. Only an owned directory is used.
    """
    def __init__(self, root, *, max_symbols=500, archive_days=400, archive_bytes=32 * 1024 * 1024):
        if not 1 <= max_symbols <= 500 or not 1 <= archive_days <= 2000 or archive_bytes <= 0:
            raise ValueError('Invalid storage limits')
        self.root = Path(root)
        self.max_symbols = max_symbols
        self.archive_days = archive_days
        self.archive_bytes = archive_bytes

    def ingest(self, payload, *, now=None):
        now = now or datetime.now(timezone.utc)
        if now.tzinfo is None:
            raise ValueError('An aware current time is required')
        if not isinstance(payload, dict) or not isinstance(payload.get('quotes'), dict):
            raise ValueError('A normalized quote payload is required')
        symbols = sorted(s for s in payload['quotes'] if isinstance(s, str) and SYMBOL.fullmatch(s))
        if len(symbols) > self.max_symbols:
            raise ValueError('Quote universe exceeds the configured symbol limit')
        incoming = public_quotes(symbols, [payload], now=now)['data']['quotes']
        incoming = {s: q for s, q in incoming.items()
                    if payload['quotes'][s].get('data_status') == 'fresh'
                    and (not q.get('fetchedAt') or instant(q['asOf']) <= instant(q['fetchedAt']) <= now)}
        if not incoming:
            return {'status': 'no_valid_quotes', 'latest_changed': False, 'archive_files_changed': 0}
        self.root.mkdir(parents=True, exist_ok=True)
        with (self.root / '.stock.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return self._ingest_locked(incoming)

    def _ingest_locked(self, incoming):
        marker = self.root / '.stock-store.json'
        if marker.exists():
            if marker.read_text() != FORMAT:
                raise ValueError('Refusing to modify an unrecognized directory')
        else:
            if any(p.name != '.stock.lock' for p in self.root.iterdir()):
                raise ValueError('Storage must use a new empty directory')
            marker.write_text(FORMAT)
        latest_path = self.root / 'latest.json.gz'
        old = _read(latest_path) or {'format': FORMAT, 'quotes': {}}
        quotes = _merged(old['quotes'], incoming)
        if len(quotes) > self.max_symbols:
            raise ValueError('Merged universe exceeds the limit; no symbols evicted')
        latest_changed = _atomic_replace(latest_path, _encoded({'format': FORMAT, 'quotes': quotes}))
        daily = self.root / 'daily'
        daily.mkdir(exist_ok=True)
        files = list(daily.glob('*.json.gz'))
        total = sum(p.stat().st_size for p in files)
        dates = sorted({q['close']['tradingDate'] for q in quotes.values() if q.get('close')})
        written = 0
        warnings = []
        for day in dates:
            path = daily / (day + '.json.gz')
            existing = _read(path) or {'format': FORMAT, 'tradingDate': day, 'quotes': {}}
            rows = copy.deepcopy(existing['quotes'])
            for symbol, quote in quotes.items():
                close = quote.get('close')
                if not close or close['tradingDate'] != day:
                    continue
                previous = rows.get(symbol)
                # A repeated provider response/check does not create a new daily version.
                if previous and _material(previous['close']) == _material(close):
                    row = copy.deepcopy(previous)
                else:
                    row = {'close': copy.deepcopy(close), 'revision': (previous or {}).get('revision', 0) + 1}
                    revisions = (previous or {}).get('previousCloses', [])
                    if previous:
                        revisions = [*revisions, previous['close']]
                    if revisions:
                        row['previousCloses'] = revisions[-3:]
                post = quote.get('postMarket')
                if post and post['tradingDate'] == day:
                    change = number((post['price'] / close['price'] - 1) * 100)
                    if change is not None:
                        post = copy.deepcopy(post)
                        post.update(basisPrice=close['price'], basisAsOf=close['asOf'], changePct=round(change, 6))
                        if not row.get('postMarket') or _material(row['postMarket']) != _material(post):
                            row['postMarket'] = post
                rows[symbol] = row
            data = _encoded({'format': FORMAT, 'tradingDate': day, 'quotes': rows})
            previous_size = path.stat().st_size if path.exists() else 0
            if (not path.exists() and len(files) >= self.archive_days) or total - previous_size + len(data) > self.archive_bytes:
                warnings.append({'tradingDate': day, 'reason': 'archive_capacity_reached'})
                continue
            if _atomic_replace(path, data):
                written += 1
                total += len(data) - previous_size
                if not previous_size:
                    files.append(path)
        return {'status': 'archive_limited' if warnings else 'saved', 'latest_changed': latest_changed,
                'symbols': len(quotes), 'archive_files_changed': written, 'archive_files': len(files),
                'archive_bytes': total, 'latest_bytes': latest_path.stat().st_size, 'warnings': warnings}
