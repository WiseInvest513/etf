#!/usr/bin/env python3
"""Fetch two consecutive quarters from EDGAR; no API key or third-party feed.

Usage: python3 scripts/hold/fetch-13f.py --quarter 2026Q3 [--fund buffett]
Raw immutable filings are cached outside the repository. The local dataset
retains only the requested quarter and the immediately preceding quarter.
"""
import argparse
import calendar
import hashlib
import gzip
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(tempfile.gettempdir()) / 'wiseticks-hold-sec-cache'
DEST = ROOT / 'data/hold/13f'
UA = os.environ.get('SEC_USER_AGENT', 'WiseHold research research@wiseinvest.app')


def get(url, immutable=False):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / hashlib.sha256(url.encode()).hexdigest()
    if immutable and path.exists():
        return path.read_bytes()
    for attempt in range(3):
        try:
            time.sleep(.15)
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=45) as response:
                body = response.read()
            if immutable:
                path.write_bytes(body)
            return body
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def xml(body):
    root = ET.fromstring(body)
    for el in root.iter():
        el.tag = el.tag.split('}')[-1]
    return root


def text(root, tag, default=''):
    el = root.find('.//' + tag)
    return (el.text or '').strip() if el is not None else default


def number(root, tag):
    return int(text(root, tag, '0').replace(',', ''))


def quarter_date(year, quarter):
    month = quarter * 3
    return f'{year}-{month:02d}-{calendar.monthrange(year, month)[1]}'


def is_stock(holding):
    return (not holding['option'] and holding['shareType'] == 'SH'
            and not re.search(r'\b(WT|WTS|WARRANTS?|RIGHTS?)\b|\bW\s+EXP', holding['securityClass'], re.I))


def read_filing(cik, filing):
    accession = filing['accessionNumber']
    base = f'https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace("-", "")}'
    index = json.loads(get(base + '/index.json', True))
    primary_name = filing['primaryDocument'].split('/')[-1]
    primary_url = base + '/' + primary_name
    primary_body = get(primary_url, True)
    primary = xml(primary_body)
    actual_period = text(primary, 'periodOfReport') or text(primary, 'reportCalendarOrQuarter')
    if datetime.strptime(actual_period, '%m-%d-%Y').date().isoformat() != filing['reportDate']:
        raise ValueError(f'Cover-page period mismatch: {accession}')
    files = [dict(url=primary_url, sha256=hashlib.sha256(primary_body).hexdigest(),
                  path=f'raw/{accession}/{primary_name}.gz')]
    # The SEC dollar schema applies since Jan 3, 2023. A small number of
    # filers still supply thousands: resolve only by accession-specific,
    # evidence-backed overrides, never by an arbitrary portfolio-size cutoff.
    overrides = json.loads((ROOT / 'data/hold/value-unit-overrides.json').read_text())
    override = overrides.get(accession)
    multiplier = override['multiplier'] if override else (1 if filing['filingDate'] >= '2023-01-03' else 1000)
    rows, urls = [], []
    for item in index['directory']['item']:
        name = item['name']
        if not name.lower().endswith('.xml') or name == primary_name:
            continue
        body = get(base + '/' + name, True)
        table = xml(body)
        records = list(table.iter('infoTable'))
        if not records:
            continue
        urls.append(base + '/' + name)
        files.append(dict(url=base + '/' + name, sha256=hashlib.sha256(body).hexdigest(),
                          path=f'raw/{accession}/{name}.gz'))
        for h in records:
            cusip, kind = text(h, 'cusip').upper(), text(h, 'putCall').upper()
            share_type = text(h, 'sshPrnamtType').upper()
            if not cusip or share_type not in ('SH', 'PRN') or kind not in ('', 'PUT', 'CALL'):
                raise ValueError(f'Invalid security / quantity type: {accession}')
            rows.append(dict(cusip=cusip, name=text(h, 'nameOfIssuer'),
                             securityClass=text(h, 'titleOfClass'), option=kind,
                             shareType=share_type, shares=number(h, 'sshPrnamt'),
                             value=number(h, 'value') * multiplier))
    expected_rows = number(primary, 'tableEntryTotal')
    expected_value = number(primary, 'tableValueTotal') * multiplier
    if len(rows) != expected_rows or not urls:
        raise ValueError(f'Entry count mismatch {len(rows)} != {expected_rows}: {accession}')
    difference = sum(h['value'] for h in rows) - expected_value
    if abs(difference) > max(1, len(rows)) * multiplier:
        raise ValueError(f'Value total mismatch: {accession}')
    return dict(rows=rows, declaredTotal=expected_value, rawCount=len(rows),
                declaredTotalRaw=number(primary, 'tableValueTotal'), valueMultiplier=multiplier,
                valueUnitResolution=override['status'] if override else 'SEC-form-date-convention',
                unitEvidenceRef='data/hold/value-unit-overrides.json#' + accession if override else None,
                reportedTotalDifference=difference,
                amendment=text(primary, 'amendmentType').upper(),
                confidential=text(primary, 'isConfidentialOmitted').lower() in ('true', '1'),
                accession=accession, filed=filing['filingDate'], form=filing['form'],
                url=base + '/' + accession + '-index.html', tableUrls=urls, files=files)


def build_snapshot(cik, filings, report_date):
    chain = sorted([f for f in filings if f['reportDate'] == report_date],
                   key=lambda f: (f.get('acceptanceDateTime', f['filingDate']), f['accessionNumber']))
    if not chain:
        return None
    rows, sources, confidential, started = [], [], False, False
    for f in chain:
        version = read_filing(cik, f)
        if f['form'] == '13F-HR' or version['amendment'] == 'RESTATEMENT':
            rows, sources = [], []
            confidential = False
            started = True
        elif version['amendment'] != 'NEW HOLDINGS' or not started:
            raise ValueError('Amendment without original / unsupported amendment type')
        rows.extend(version.pop('rows'))
        confidential = confidential or version['confidential']
        sources.append(version)
    merged = {}
    for row in rows:
        # Class labels vary in punctuation between filings; CUSIP identifies class.
        key = '|'.join([row['cusip'], row['option'] or 'NONE', row['shareType']])
        if key not in merged:
            merged[key] = dict(row, key=key)
        else:
            merged[key]['value'] += row['value']
            merged[key]['shares'] += row['shares']
    holdings = sorted(merged.values(), key=lambda h: h['value'], reverse=True)
    return dict(reportDate=report_date, filingDate=sources[-1]['filed'],
                totalValue=sum(h['value'] for h in holdings), rawCount=len(rows),
                reportedTotalValue=sum(s['declaredTotal'] for s in sources),
                reportedTotalDifference=sum(s['reportedTotalDifference'] for s in sources),
                confidential=confidential, sources=sources, holdings=holdings)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')))
    tmp.replace(path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--quarter', required=True, help='e.g. 2026Q3')
    parser.add_argument('--fund')
    args = parser.parse_args()
    match = re.fullmatch(r'(20\d\d)Q([1-4])', args.quarter)
    if not match:
        parser.error('Use YYYYQ1 through YYYYQ4')
    year, q = map(int, match.groups())
    current = quarter_date(year, q)
    previous = quarter_date(year if q > 1 else year - 1, q - 1 if q > 1 else 4)
    registry = json.loads((ROOT / 'data/hold/funds.json').read_text())
    if args.fund and args.fund not in {f['id'] for f in registry}:
        parser.error('Unknown fund ID')
    pending = {}
    manifest = dict(schemaVersion=1, currentReportDate=current, previousReportDate=previous,
                    fetchedAt=datetime.now(timezone.utc).isoformat(), funds=[], errors=[])
    for fund in registry:
        target = DEST / (fund['id'] + '.json')
        try:
            if args.fund and args.fund != fund['id']:
                if not target.exists():
                    raise ValueError('Run a full refresh before selecting a single fund')
                data = json.loads(target.read_text())
                if data['currentReportDate'] != current:
                    raise ValueError('A quarter rollover requires a full refresh')
            else:
                sub = json.loads(get(f'https://data.sec.gov/submissions/CIK{fund["cik"]}.json'))
                recent = sub['filings']['recent']
                filings = [dict((k, v[i]) for k, v in recent.items()) for i, form in enumerate(recent['form'])
                           if form in ('13F-HR', '13F-HR/A')]
                # Very active filers can push the previous quarter out of recent.
                if not any(f['reportDate'] == previous and f['form'] == '13F-HR' for f in filings):
                    for part in sub['filings'].get('files', []):
                        if part['filingTo'] < previous:
                            continue
                        old = json.loads(get('https://data.sec.gov/submissions/' + part['name']))
                        filings.extend(dict((k, v[i]) for k, v in old.items()) for i, form in enumerate(old['form'])
                                       if form in ('13F-HR', '13F-HR/A'))
                latest = max((f['reportDate'] for f in filings), default=None)
                data = dict(fund, entityName=sub['name'], currentReportDate=current,
                            previousReportDate=previous, fetchedAt=manifest['fetchedAt'],
                            lastAvailableReportDate=latest,
                            submissionsUrl=f'https://data.sec.gov/submissions/CIK{fund["cik"]}.json',
                            submissionsSha256=hashlib.sha256(json.dumps(sub, sort_keys=True).encode()).hexdigest(),
                            current=build_snapshot(fund['cik'], filings, current),
                            previous=build_snapshot(fund['cik'], filings, previous))
            pending[fund['id']] = data
            summary = {k: v for k, v in data.items() if k not in ('current', 'previous')}
            for period in ('current', 'previous'):
                snap = data[period]
                summary[period] = ({k: v for k, v in snap.items() if k != 'holdings'} | {
                    'count': len(snap['holdings']),
                    'stockValue': sum(h['value'] for h in snap['holdings'] if is_stock(h)),
                    'stockCount': sum(1 for h in snap['holdings'] if is_stock(h)),
                }) if snap else None
            manifest['funds'].append(summary)
            print(f'{fund["id"]}: Q{q}={len(data["current"]["holdings"]) if data["current"] else "pending"}, previous={len(data["previous"]["holdings"]) if data["previous"] else "missing"}', flush=True)
        except Exception as e:
            manifest['errors'].append(dict(id=fund['id'], message=str(e)))
            print(f'ERROR {fund["id"]}: {e}', flush=True)
    # Stage the entire dataset. An HTTP/parse/validation failure leaves the
    # previous dataset untouched; raw evidence is retained for active quarters.
    if manifest['errors']:
        write_json(CACHE / 'last-errors.json', manifest)
        raise SystemExit('Refresh incomplete; index not replaced. See temporary cache last-errors.json.')
    stage = Path(tempfile.mkdtemp(prefix='.13f-refresh-', dir=DEST.parent))
    try:
        for fund_id, data in pending.items():
            write_json(stage / (fund_id + '.json'), data)
            for period in ('current', 'previous'):
                for source in (data[period] or {}).get('sources', []):
                    for evidence in source['files']:
                        existing = DEST / evidence['path']
                        body = gzip.decompress(existing.read_bytes()) if existing.exists() else get(evidence['url'], True)
                        if hashlib.sha256(body).hexdigest() != evidence['sha256']:
                            raise ValueError('Raw evidence checksum mismatch')
                        path = stage / evidence['path']
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes(gzip.compress(body, mtime=0))
        write_json(stage / 'index.json', manifest)
        # Verify bytes, aggregates, and cross-filer unit consistency before
        # replacing the last known-good dataset.
        subprocess.run([sys.executable, str(ROOT / 'scripts/hold/verify-13f.py'),
                        '--data-dir', str(stage), '--save'], check=True)
        backup = DEST.with_name('.13f-previous')
        if backup.exists():
            raise ValueError('Unfinished refresh backup exists; inspect it before proceeding')
        if DEST.exists():
            DEST.rename(backup)
        try:
            stage.rename(DEST)
        except Exception:
            if backup.exists():
                backup.rename(DEST)
            raise
        if backup.exists():
            shutil.rmtree(backup)
    finally:
        if stage.exists():
            shutil.rmtree(stage)


if __name__ == '__main__':
    main()
