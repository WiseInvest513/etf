"""Offline replay of every Form 4 record against its archived SEC XML."""
import gzip
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data/hold/public-actions'
spec = importlib.util.spec_from_file_location('hold_actions', Path(__file__).with_name('fetch-public-actions.py'))
actions = importlib.util.module_from_spec(spec)
spec.loader.exec_module(actions)

snapshot = json.loads((DATA / 'latest.json').read_text())
companies = {c['ticker']: c for c in json.loads((DATA / 'companies.json').read_text())}
parsed, ids = {}, set()
for event in snapshot['events']:
    assert event['id'] not in ids, 'Duplicate transaction ID'
    ids.add(event['id'])
    key = event['accession']
    if key not in parsed:
        raw = gzip.decompress((DATA / 'raw' / (key + '.xml.gz')).read_bytes())
        filing = {'accessionNumber': key, 'filingDate': event['filingDate'], 'form': event['form']}
        parsed[key] = {e['id']: e for e in actions.parse_form4(raw, companies[event['companyTicker']], filing, event['sourceUrl'])}
    assert parsed[key].get(event['id']) == event, f'Raw document mismatch: {event["id"]}'
assert ids == {event_id for records in parsed.values() for event_id in records}, 'Snapshot silently omits transactions from an archived disclosure'
print(json.dumps({'form4Documents': len(parsed), 'eventsReplayed': len(ids), 'missingPricesPreserved': sum(e['price'] is None for e in snapshot['events'])}))
