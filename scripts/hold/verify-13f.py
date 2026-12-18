#!/usr/bin/env python3
"""Offline verification against archived SEC XML; never accesses the network."""
import gzip
import argparse
import hashlib
import importlib.util
import json
from statistics import median
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data/hold/13f'
spec = importlib.util.spec_from_file_location('fetch13f', ROOT / 'scripts/hold/fetch-13f.py')
fetch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch)


def verify(data_dir=DATA):
    DATA = Path(data_dir)
    index = json.loads((DATA / 'index.json').read_text())
    quarters = {index['currentReportDate'], index['previousReportDate']}
    assert len(quarters) == 2
    expected_ids = {f['id'] for f in json.loads((ROOT / 'data/hold/funds.json').read_text())}
    assert {f['id'] for f in index['funds']} == expected_ids
    assert not index['errors']
    snapshots, documents, raw_rows, consolidated = 0, 0, 0, 0
    differences, unit_resolutions = [], []
    datasets = []
    for meta in index['funds']:
        fund = json.loads((DATA / (meta['id'] + '.json')).read_text())
        datasets.append(fund)
        assert fund['cik'] == meta['cik']
        for period in ('current', 'previous'):
            snap = fund[period]
            if not snap:
                assert meta[period] is None
                continue
            assert snap['reportDate'] == fund[period + 'ReportDate']
            assert snap['reportDate'] in quarters
            merged, row_count = {}, 0
            for source in snap['sources']:
                rows, cover = [], None
                for evidence in source['files']:
                    body = gzip.decompress((DATA / evidence['path']).read_bytes())
                    assert hashlib.sha256(body).hexdigest() == evidence['sha256'], evidence['path']
                    root = fetch.xml(body)
                    entries = list(root.iter('infoTable'))
                    if entries:
                        rows.extend(entries)
                    else:
                        cover = root
                    documents += 1
                assert cover is not None
                date = fetch.text(cover, 'periodOfReport')
                assert fetch.datetime.strptime(date, '%m-%d-%Y').date().isoformat() == snap['reportDate']
                mult = source['valueMultiplier']
                if source['valueUnitResolution'] == 'inferred-and-cross-checked':
                    override = json.loads((ROOT / 'data/hold/value-unit-overrides.json').read_text())[source['accession']]
                    assert override['multiplier'] == mult
                    assert len(override['evidence']) >= 5
                    for sample in override['evidence']:
                        assert len(sample['peers']) >= 3
                        for peer in sample['peers']:
                            peer_data = json.loads((DATA / (peer['fund'] + '.json')).read_text())[period]
                            peer_holding = next(h for h in peer_data['holdings'] if h['cusip'] == sample['cusip'] and not h['option'] and h['shareType'] == 'SH')
                            assert peer['valuePerShare'] == peer_holding['value'] / peer_holding['shares']
                            assert peer['filingUrl'] in [s['url'] for s in peer_data['sources']]
                            assert abs(sample['rawValuePerShare'] * mult / peer['valuePerShare'] - 1) < .02
                    unit_resolutions.append(source['accession'])
                assert len(rows) == fetch.number(cover, 'tableEntryTotal') == source['rawCount']
                declared = fetch.number(cover, 'tableValueTotal') * mult
                assert declared == source['declaredTotal']
                delta = sum(fetch.number(h, 'value') * mult for h in rows) - declared
                assert delta == source['reportedTotalDifference']
                assert abs(delta) <= max(1, len(rows)) * mult
                if delta:
                    differences.append(dict(accession=source['accession'], differenceUSD=delta))
                for h in rows:
                    key = '|'.join([fetch.text(h, 'cusip').upper(), fetch.text(h, 'putCall').upper() or 'NONE', fetch.text(h, 'sshPrnamtType').upper()])
                    value, shares = fetch.number(h, 'value') * mult, fetch.number(h, 'sshPrnamt')
                    total = merged.setdefault(key, {'value': 0, 'shares': 0})
                    total['value'] += value
                    total['shares'] += shares
                row_count += len(rows)
            assert row_count == snap['rawCount']
            assert len(merged) == len(snap['holdings']) == meta[period]['count']
            for h in snap['holdings']:
                assert merged[h['key']] == {'value': h['value'], 'shares': h['shares']}
            assert sum(h['value'] for h in snap['holdings']) == snap['totalValue'] == meta[period]['totalValue']
            assert sum(h['value'] for h in snap['holdings'] if fetch.is_stock(h)) == meta[period]['stockValue']
            snapshots += 1
            raw_rows += row_count
            consolidated += len(merged)
    # Detect unreviewed 1000x unit anomalies against other same-quarter filers.
    for period in ('current', 'previous'):
        peers = {}
        for fund in datasets:
            for h in (fund[period] or {}).get('holdings', []):
                if fetch.is_stock(h) and h['shares'] and h['value']:
                    peers.setdefault(h['cusip'], []).append((fund['id'], h['value'] / h['shares']))
        for fund in datasets:
            ratios = []
            for h in (fund[period] or {}).get('holdings', []):
                if not fetch.is_stock(h) or not h['shares'] or not h['value']:
                    continue
                prices = [p for name, p in peers[h['cusip']] if name != fund['id']]
                if len(prices) >= 3:
                    ratios.append(median(prices) / (h['value'] / h['shares']))
            suspect = sum(1 for r in ratios if 900 < r < 1100 or .0009 < r < .0011)
            assert not (suspect >= 5 and suspect >= len(ratios) * .8), 'Unreviewed unit anomaly: ' + fund['id']
    result = dict(funds=len(expected_ids), snapshots=snapshots, sourceDocuments=documents,
                  rawRows=raw_rows, consolidatedPositions=consolidated,
                  checksumsVerified=True, normalizedTotalsVerified=True, quantitiesVerified=True,
                  crossFilerUnitCheckPassed=True,
                  documentedCoverDifferences=differences, documentedUnitResolutions=unit_resolutions)
    print(json.dumps(result, indent=2))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--data-dir', type=Path, default=DATA)
    parser.add_argument('--save', action='store_true')
    args = parser.parse_args()
    result = verify(args.data_dir)
    if args.save:
        (args.data_dir / 'verification.json').write_text(json.dumps(result, indent=2) + '\n')
