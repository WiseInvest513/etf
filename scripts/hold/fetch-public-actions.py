#!/usr/bin/env python3
"""Archive issuer Form 4 disclosures; never infer trades from holdings snapshots."""
import argparse
from datetime import date, datetime, timedelta, timezone
import gzip
import json
import math
import os
from pathlib import Path
import re
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
TYPE_LABELS = {
    'P': '买入', 'S': '卖出', 'A': '股份授予', 'D': '向发行人处置',
    'F': '缴税 / 行权价扣股', 'M': '行权 / 转换', 'C': '证券转换',
    'G': '赠与', 'J': '其他变动', 'K': '股份互换', 'U': '要约处置',
    'W': '继承', 'Z': '信托转入 / 转出', 'L': '小额收购',
}

def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')

def text(node, path):
    return (node.findtext(path) or '').strip()

def number(value):
    if not value:
        return None
    try:
        result = float(value.replace(',', ''))
    except ValueError:
        raise ValueError('Invalid numeric value in filing')
    if not math.isfinite(result) or result < 0:
        raise ValueError('Invalid numeric value in filing')
    return result

def flag(value):
    value = value.lower()
    return True if value in ('1', 'true') else False if value in ('0', 'false') else None

def parse_form4(raw, company, filing, source_url):
    root = ET.fromstring(raw)
    for node in root.iter():
        node.tag = node.tag.rsplit('}', 1)[-1]
    if root.tag != 'ownershipDocument':
        raise ValueError('Not an ownership document')
    if int(text(root, 'issuer/issuerCik')) != int(company['cik']):
        raise ValueError('Issuer CIK does not match configured company')
    document_type = text(root, 'documentType')
    if document_type not in ('4', '4/A'):
        raise ValueError('Not a Form 4 disclosure')
    names, roles = [], []
    for owner in root.findall('reportingOwner'):
        names.append(text(owner, 'reportingOwnerId/rptOwnerName'))
        relation = owner.find('reportingOwnerRelationship')
        if relation is not None:
            if text(relation, 'officerTitle'):
                roles.append(text(relation, 'officerTitle'))
            elif flag(text(relation, 'isOfficer')):
                roles.append('高管')
            if flag(text(relation, 'isDirector')):
                roles.append('董事')
            if flag(text(relation, 'isTenPercentOwner')):
                roles.append('持股超过 10% 的股东')
            if flag(text(relation, 'isOther')):
                roles.append(text(relation, 'otherText') or '其他申报人')
    planned = flag(text(root, 'aff10b5One'))
    rows = []
    for index, node in enumerate(root.findall('./nonDerivativeTable/nonDerivativeTransaction')):
        code = text(node, 'transactionCoding/transactionCode')
        transaction_date = text(node, 'transactionDate/value')
        date.fromisoformat(transaction_date)
        rows.append({
            'id': filing['accessionNumber'] + ':nonDerivative:' + str(index),
            'companyTicker': company['ticker'], 'companyName': company['name'],
            'issuerCik': company['cik'], 'ownerName': ' / '.join(filter(None, names)),
            'ownerRole': ' · '.join(dict.fromkeys(filter(None, roles))),
            'form': document_type, 'filingDate': filing['filingDate'],
            'transactionDate': transaction_date, 'code': code,
            'typeLabel': TYPE_LABELS.get(code, '其他变动 (' + code + ')'),
            'direction': text(node, 'transactionAmounts/transactionAcquiredDisposedCode/value'),
            'shares': number(text(node, 'transactionAmounts/transactionShares/value')),
            'price': number(text(node, 'transactionAmounts/transactionPricePerShare/value')),
            'reportedHolding': number(text(node, 'postTransactionAmounts/sharesOwnedFollowingTransaction/value')),
            'securityTitle': text(node, 'securityTitle/value'),
            'ownership': text(node, 'ownershipNature/directOrIndirectOwnership/value'),
            'planned': planned, 'amendment': document_type == '4/A',
            'sourceUrl': source_url, 'accession': filing['accessionNumber'],
        })
    return rows

def select_filings(submissions, since):
    recent = submissions.get('filings', {}).get('recent')
    keys = ('form', 'filingDate', 'accessionNumber', 'primaryDocument')
    if not isinstance(recent, dict) or any(not isinstance(recent.get(key), list) for key in keys):
        raise ValueError('Missing submissions columns')
    if len({len(recent[key]) for key in keys}) != 1:
        raise ValueError('Inconsistent submissions columns')
    rows = []
    for i, form in enumerate(recent.get('form', [])):
        if form not in ('4', '4/A') or recent['filingDate'][i] < since:
            continue
        row = {key: recent[key][i] for key in ('accessionNumber', 'filingDate', 'primaryDocument')}
        row['form'] = form
        rows.append(row)
    return sorted(rows, key=lambda row: (row['filingDate'], row['accessionNumber']))

def filings_in_range(submissions, since, fetch):
    rows = select_filings(submissions, since)
    recent = submissions.get('filings', {}).get('recent', {})
    dates = recent.get('filingDate', [])
    if not dates or min(dates) > since:
        for archive in submissions.get('filings', {}).get('files', []):
            if archive.get('filingTo', '') < since:
                continue
            name = archive.get('name', '')
            if not re.fullmatch(r'CIK\d{10}-submissions-\d+\.json', name):
                raise ValueError('Unsupported submissions archive')
            older = json.loads(fetch('https://data.sec.gov/submissions/' + name))
            rows.extend(select_filings({'filings': {'recent': older}}, since))
    return sorted({row['accessionNumber']: row for row in rows}.values(),
                  key=lambda row: (row['filingDate'], row['accessionNumber']))

def filing_url(company, filing):
    accession = filing['accessionNumber']
    if not re.fullmatch(r'\d{10}-\d{2}-\d{6}', accession):
        raise ValueError('Invalid accession number')
    # SEC often lists an XSL-rendered path. Fetch the original XML in the same directory.
    filename = filing['primaryDocument'].split('/')[-1]
    if not re.fullmatch(r'[A-Za-z0-9_.-]+\.xml', filename):
        raise ValueError('Unsupported primary document')
    return f'https://www.sec.gov/Archives/edgar/data/{int(company["cik"])}/{accession.replace("-", "")}/{filename}'

def sec_user_agent():
    value = os.environ.get('SEC_USER_AGENT', '').strip()
    if not value or not re.search(r'[^\s@]+@[^\s@]+\.[^\s@]+', value):
        raise ValueError('Configure SEC_USER_AGENT with your real organization and contact email before fetching SEC data; no default identity is used.')
    return value

def download(url):
    # Sequential requests, at most 4/sec; declare the same research contact as the 13F importer.
    time.sleep(0.25)
    request = urllib.request.Request(url, headers={
        'User-Agent': sec_user_agent(),
        'Accept': 'application/json, application/xml, text/xml',
    })
    with urllib.request.urlopen(request, timeout=25) as response:
        raw = response.read(8 * 1024 * 1024 + 1)
    if len(raw) > 8 * 1024 * 1024:
        raise ValueError('Response exceeds size limit')
    return raw

def atomic_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')
    temp.replace(path)

def refresh(companies, previous, since, raw_dir, fetch=download):
    checked_at = now()
    events = {row['id']: row for row in previous.get('events', [])}
    prior_status = {row['ticker']: row for row in previous.get('sourceStatus', [])}
    statuses = []
    for company in companies:
        errors, parsed = [], 0
        old_status = prior_status.get(company['ticker'], {})
        try:
            submissions = json.loads(fetch('https://data.sec.gov/submissions/CIK' + company['cik'] + '.json'))
            if int(submissions['cik']) != int(company['cik']):
                raise ValueError('Unexpected submissions issuer')
            for filing in filings_in_range(submissions, since, fetch):
                try:
                    url = filing_url(company, filing)
                    cache = raw_dir / (filing['accessionNumber'] + '.xml.gz')
                    needs_cache_write = not cache.exists()
                    try:
                        raw = gzip.decompress(cache.read_bytes()) if cache.exists() else fetch(url)
                    except (EOFError, OSError):
                        raw = fetch(url)
                        needs_cache_write = True
                    rows = parse_form4(raw, company, filing, url)
                    if needs_cache_write:
                        raw_dir.mkdir(parents=True, exist_ok=True)
                        temporary = cache.with_suffix('.tmp')
                        temporary.write_bytes(gzip.compress(raw, mtime=0))
                        temporary.replace(cache)
                    # An accession is a disclosure, not a trade. Multiple owners do not multiply rows.
                    events = {key: row for key, row in events.items()
                              if not (row['issuerCik'] == company['cik'] and row['accession'] == filing['accessionNumber'])}
                    events.update({row['id']: row for row in rows})
                    parsed += 1
                except (ValueError, KeyError, OSError, ET.ParseError) as exc:
                    errors.append(filing['accessionNumber'] + ': ' + type(exc).__name__)
        except (ValueError, KeyError, OSError) as exc:
            errors.append(type(exc).__name__)
        statuses.append({
            'ticker': company['ticker'], 'status': 'partial' if errors and parsed else 'error' if errors else 'ok',
            'lastSuccessAt': old_status.get('lastSuccessAt') if errors else checked_at,
            'checkedAt': checked_at, 'filingsChecked': parsed,
            **({'error': '部分来源未能更新，请查看原始申报。', 'failures': errors} if errors else {}),
        })
        print(company['ticker'] + ': ' + str(parsed) + ' filings, ' + str(len(errors)) + ' errors', flush=True)
    allowed = {company['cik'] for company in companies}
    rows = sorted((row for row in events.values() if row['issuerCik'] in allowed),
                  key=lambda row: (row['filingDate'], row['accession'], row['id']), reverse=True)
    changed = rows != previous.get('events', [])
    return {
        'version': 1, 'generatedAt': checked_at if changed else previous.get('generatedAt'),
        'lastCheckedAt': checked_at, 'coverage': companies,
        'scope': '七巨头 Form 4 非衍生证券交易记录',
        'historyStart': min(since, previous.get('historyStart', since)),
        'events': rows, 'sourceStatus': statuses,
    }

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--since', default=(date.today() - timedelta(days=30)).isoformat())
    parser.add_argument('--check-config', action='store_true', help='Validate SEC contact configuration without requests or data writes')
    args = parser.parse_args()
    try:
        sec_user_agent()
    except ValueError as exc:
        parser.error(str(exc))
    if args.check_config:
        print('SEC contact configuration is present; no requests or data writes performed.')
        return 0
    date.fromisoformat(args.since)
    directory = ROOT / 'data' / 'hold' / 'public-actions'
    output = directory / 'latest.json'
    previous = json.loads(output.read_text()) if output.exists() else {}
    companies = json.loads((directory / 'companies.json').read_text())
    result = refresh(companies, previous, args.since, directory / 'raw')
    atomic_json(output, result)
    print(f'Saved {len(result["events"])} records; checked {result["lastCheckedAt"]}')
    return 1 if any(item['status'] != 'ok' for item in result['sourceStatus']) else 0

if __name__ == '__main__':
    raise SystemExit(main())
