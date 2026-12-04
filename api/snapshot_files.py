"""Atomic, validated manual stock snapshots; a failed fetch never erases good rows."""
from datetime import date, datetime, timezone
import json
import math
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit


def instant(value):
    try:
        parsed = datetime.fromisoformat(str(value).replace('Z','+00:00'))
        return parsed if parsed.tzinfo else None
    except (TypeError, ValueError):
        return None


def merge_snapshot(kind, previous, incoming):
    if not isinstance(incoming, dict) or not instant(incoming.get('fetchedAt')):
        raise ValueError('Dated snapshot required')
    previous = previous if isinstance(previous, dict) else {}
    field = {'quotes':'quotes','news':'items','calendar':'coverage'}.get(kind)
    if not field or not isinstance(incoming.get(field), list):
        raise ValueError('Unsupported snapshot schema')
    result = {}
    def identity(row):
        return row.get({'quotes':'symbol','news':'url','calendar':'date'}[kind])
    for row in previous.get(field, []):
        if isinstance(row, dict) and identity(row):
            result[identity(row)] = row
    accepted = 0
    for row in incoming[field]:
        if not isinstance(row, dict):
            continue
        key = identity(row)
        if kind == 'quotes':
            price, observed = row.get('price'), instant(row.get('asOf'))
            if (not isinstance(key,str) or not re.fullmatch(r'[A-Z0-9^][A-Z0-9.\^-]{0,19}',key)
                    or isinstance(price,bool) or not isinstance(price,(int,float)) or not math.isfinite(price)
                    or price <= 0 or not observed or observed > instant(incoming['fetchedAt'])):
                continue
            old_time = instant(result.get(key,{}).get('asOf'))
            if old_time and observed < old_time:
                continue
        elif kind == 'calendar':
            try:
                date.fromisoformat(key)
            except (TypeError, ValueError):
                continue
            if row.get('status') != 'available' or not isinstance(row.get('events'),list):
                continue
        else:
            if not isinstance(key,str) or len(key)>2000 or not row.get('title'):
                continue
            try:
                url=urlsplit(key)
                if url.scheme not in {'http','https'} or not url.hostname or url.username or url.password:
                    continue
            except ValueError:
                continue
            published = instant(row.get('publishedAt'))
            if not published or published > instant(incoming['fetchedAt']):
                continue
            # Preserve human translations and entity mapping when the same headline is unchanged.
            old = result.get(key,{})
            if old.get('title') == row.get('title'):
                row={**old,**row}
        result[key] = row
        accepted += 1
    if not accepted:
        raise ValueError('No valid new observations; previous snapshot retained')
    rows = list(result.values())
    if kind == 'news':
        rows = sorted(rows,key=lambda row:row.get('publishedAt') or '',reverse=True)[:200]
    elif kind == 'calendar':
        rows = sorted(rows,key=lambda row:row['date'])
        if len(rows)>180:
            raise ValueError('Calendar snapshot exceeds 180 days; archive explicitly before continuing')
    elif len(rows)>500:
        raise ValueError('Quote universe exceeds 500 symbols')
    return {**previous,**incoming,field:rows}


def save_snapshot(path, incoming):
    path=Path(path)
    previous=json.loads(path.read_text()) if path.exists() else {}
    value=merge_snapshot(path.stem,previous,incoming)
    payload=json.dumps(value,ensure_ascii=False,indent=2,allow_nan=False).encode()
    if len(payload)>5_000_000:
        raise ValueError('Snapshot exceeds 5 MB')
    path.parent.mkdir(parents=True,exist_ok=True)
    temporary=None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as handle:
            temporary=Path(handle.name)
            handle.write(payload);handle.flush();os.fsync(handle.fileno())
        os.replace(temporary,path)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()
    return value
