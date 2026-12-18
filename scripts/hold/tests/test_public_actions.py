import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('actions', Path(__file__).resolve().parents[1] / 'fetch-public-actions.py')
actions = importlib.util.module_from_spec(spec)
spec.loader.exec_module(actions)

COMPANY = {'ticker': 'TEST', 'name': '测试公司', 'nameEn': 'Test', 'cik': '0000000001', 'aliases': []}
FILING = {'accessionNumber': '0000000001-26-000001', 'filingDate': '2026-12-03', 'primaryDocument': 'xslF345X06/form4.xml', 'form': '4'}

def document(code='F', price='', form='4', owner_count=1):
    owner = '<reportingOwner><reportingOwnerId><rptOwnerName>Example Owner</rptOwnerName></reportingOwnerId><reportingOwnerRelationship><isDirector>true</isDirector></reportingOwnerRelationship></reportingOwner>'
    transaction = f'''<nonDerivativeTransaction><securityTitle><value>Common Stock</value></securityTitle>
      <transactionDate><value>2026-12-01</value></transactionDate>
      <transactionCoding><transactionCode>{code}</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>123.5</value></transactionShares>
      <transactionPricePerShare><value>{price}</value></transactionPricePerShare>
      <transactionAcquiredDisposedCode><value>D</value></transactionAcquiredDisposedCode></transactionAmounts>
      </nonDerivativeTransaction>'''
    return f'''<ownershipDocument><documentType>{form}</documentType><issuer><issuerCik>1</issuerCik></issuer>
      {owner * owner_count}<aff10b5One>true</aff10b5One><nonDerivativeTable>{transaction}</nonDerivativeTable>
      <derivativeTable><derivativeTransaction><transactionCoding><transactionCode>S</transactionCode></transactionCoding></derivativeTransaction></derivativeTable>
      </ownershipDocument>'''.encode()

class PublicActionsTests(unittest.TestCase):
    def test_missing_contact_stops_cli_before_data_access_or_requests(self):
        env = dict(os.environ)
        env.pop('SEC_USER_AGENT', None)
        result = subprocess.run([sys.executable, str(Path(actions.__file__)), '--check-config'], env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn('no default identity', result.stderr)
        with patch.dict(os.environ, {'SEC_USER_AGENT': 'invalid contact'}):
            with self.assertRaises(ValueError):
                actions.sec_user_agent()

    def test_tax_withholding_is_not_a_sale_and_missing_price_is_not_zero(self):
        rows = actions.parse_form4(document(), COMPANY, FILING, 'https://www.sec.gov/example')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['code'], 'F')
        self.assertEqual(rows[0]['typeLabel'], '缴税 / 行权价扣股')
        self.assertIsNone(rows[0]['price'])
        self.assertEqual(rows[0]['shares'], 123.5)
        self.assertEqual(rows[0]['transactionDate'], '2026-12-01')
        self.assertEqual(rows[0]['filingDate'], '2026-12-03')
        self.assertTrue(rows[0]['planned'])

    def test_multiple_reporting_owners_do_not_duplicate_transactions(self):
        rows = actions.parse_form4(document('A', '0', owner_count=2), COMPANY, FILING, 'https://www.sec.gov/example')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['typeLabel'], '股份授予')
        self.assertEqual(rows[0]['price'], 0)

    def test_amendment_is_explicit_and_raw_url_omits_xsl_renderer(self):
        rows = actions.parse_form4(document('S', '100', '4/A'), COMPANY, FILING, 'https://www.sec.gov/example')
        self.assertTrue(rows[0]['amendment'])
        self.assertEqual(actions.filing_url(COMPANY, FILING), 'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/form4.xml')
        with self.assertRaises(ValueError):
            actions.parse_form4(document(), {**COMPANY, 'cik': '2'}, FILING, '')

    def test_repeated_refresh_is_idempotent_and_failure_retains_last_success(self):
        submissions = {'cik': '1', 'filings': {'recent': {key: [value] for key, value in FILING.items()}}}
        def fetch(url):
            return json.dumps(submissions).encode() if 'submissions/' in url else document()
        with tempfile.TemporaryDirectory() as directory:
            first = actions.refresh([COMPANY], {}, '2026-11-01', Path(directory), fetch)
            second = actions.refresh([COMPANY], first, '2026-11-01', Path(directory), fetch)
            self.assertEqual(first['events'], second['events'])
            self.assertEqual(len(second['events']), 1)
            self.assertEqual(second['sourceStatus'][0]['status'], 'ok')
            def fail(url):
                raise OSError('unavailable')
            third = actions.refresh([COMPANY], second, '2026-11-01', Path(directory), fail)
            self.assertEqual(third['events'], first['events'])
            self.assertEqual(third['sourceStatus'][0]['status'], 'error')
            self.assertEqual(third['sourceStatus'][0]['lastSuccessAt'], second['sourceStatus'][0]['lastSuccessAt'])
            self.assertEqual(third['generatedAt'], second['generatedAt'])

    def test_historical_range_reads_archives_instead_of_silently_truncating(self):
        recent = {key: [value] for key, value in FILING.items()}
        older_filing = {**FILING, 'accessionNumber': '0000000001-26-000002', 'filingDate': '2026-11-06'}
        older = {key: [value] for key, value in older_filing.items()}
        submissions = {'filings': {'recent': recent, 'files': [
            {'name': 'CIK0000000001-submissions-001.json', 'filingTo': '2026-11-15'}]}}
        calls = []
        def fetch(url):
            calls.append(url)
            return json.dumps(older).encode()
        rows = actions.filings_in_range(submissions, '2026-11-01', fetch)
        self.assertEqual(len(calls), 1)
        self.assertEqual([row['filingDate'] for row in rows], ['2026-11-06', '2026-12-03'])

    def test_malformed_submissions_is_a_failure_not_a_successful_empty_check(self):
        with tempfile.TemporaryDirectory() as directory:
            result = actions.refresh([COMPANY], {}, '2026-11-01', Path(directory),
                                     lambda url: json.dumps({'cik': '1'}).encode())
        self.assertEqual(result['sourceStatus'][0]['status'], 'error')
        self.assertIsNone(result['sourceStatus'][0]['lastSuccessAt'])

    def test_truncated_cache_is_repaired_from_the_source(self):
        submissions = {'cik': '1', 'filings': {'recent': {key: [value] for key, value in FILING.items()}}}
        def fetch(url):
            return json.dumps(submissions).encode() if 'submissions/' in url else document()
        with tempfile.TemporaryDirectory() as directory:
            cache = Path(directory) / (FILING['accessionNumber'] + '.xml.gz')
            cache.write_bytes(b'\x1f\x8b')
            result = actions.refresh([COMPANY], {}, '2026-11-01', Path(directory), fetch)
            self.assertEqual(result['sourceStatus'][0]['status'], 'ok')
            self.assertEqual(len(result['events']), 1)

if __name__ == '__main__':
    unittest.main()
