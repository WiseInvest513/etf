"""Shared quotes must retain their basis and never expose fund disclosures."""
import os
os.environ['WISEETF_SKIP_LEGACY_DB_INIT']='1'
from datetime import datetime, timezone
import unittest
from unittest.mock import patch
from fastapi import Response, HTTPException
from api.stock_quotes import public_quotes, local_quote_payload, requested_symbols
from api import index as api

NOW=datetime(2026,11,25,3,40,tzinfo=timezone.utc)
def payload(**fields):
    quote={'symbol':'MU','regular_price':100,'regular_return_pct':-2,'regular_as_of':'2026-11-24T21:00:00Z','fetched_at':'2026-11-25T03:35:00Z','currency':'USD','source':'yahoo_batch_quote','data_status':'fresh','extended_price':105,'extended_return_pct':5,'weight':10,'fund_code':'PRIVATE'}
    quote.update(fields)
    return {'quotes':{'MU':quote},'funds':['PRIVATE'],'updated_at':'2026-11-25T03:35:00Z'}

class QuotesTests(unittest.TestCase):
    def test_explicit_public_contract_regular_basis_and_no_disclosures(self):
        result=public_quotes(['MU','MISSING'],[payload()],now=NOW)
        q=result['data']['quotes']['MU']
        self.assertEqual((q['price'],q['changePct'],q['session']),(100,-2,'regular'))
        self.assertEqual(q['status'],'cached');self.assertFalse(q['realtime'])
        self.assertNotIn('PRIVATE',str(result));self.assertNotIn('weight',str(result))
        self.assertEqual(result['data']['missing_symbols'],['MISSING'])

    def test_invalid_and_future_observations_never_become_prices(self):
        for changes in [{'regular_price':None},{'regular_price':True},{'regular_price':float('nan')},{'regular_as_of':None},{'regular_as_of':'2026-11-26T21:00:00Z'},{'currency':None}]:
            self.assertEqual(public_quotes(['MU'],[payload(**changes)],now=NOW)['data']['quotes'],{})
        q=public_quotes(['MU'],[payload(regular_return_pct=None)],now=NOW)['data']['quotes']['MU']
        self.assertIsNone(q['changePct'])

    def test_lkg_preserves_date_and_newest_valid_row_wins(self):
        old=payload(regular_price=50,regular_as_of='2026-11-20T21:00:00Z',fetched_at='2026-11-25T03:36:00Z')
        self.assertEqual(public_quotes(['MU'],[old],now=NOW)['data']['quotes']['MU']['status'],'stale')
        self.assertEqual(public_quotes(['MU'],[payload(),old],now=NOW)['data']['quotes']['MU']['price'],100)
        broken=payload(regular_price=None)
        self.assertEqual(public_quotes(['MU'],[broken,old],now=NOW)['data']['quotes']['MU']['price'],50)

    def test_local_legacy_adapter_never_labels_extended_as_regular(self):
        h={'symbol':'MU','asset_price':100,'asset_return_pct':-2,'price_as_of':'2026-11-24T21:00:00Z','currency':'USD','quote_status':'fresh','weight':10}
        local={'valuations':{'updated_at':'2026-11-25T03:35:00Z','funds':[{'valuation_kind':'previous_close','holdings':[h]}]}}
        result=public_quotes(['MU'],[local_quote_payload(local)],now=NOW)
        self.assertEqual(result['data']['quotes']['MU']['price'],100)
        local['valuations']['funds'][0]['valuation_kind']='post_market'
        self.assertEqual(local_quote_payload(local)['quotes'],{})
        local['quotes']=payload()
        self.assertEqual(local_quote_payload(local),payload())

    def test_endpoint_only_reads_existing_store_and_uses_last_good(self):
        response=Response()
        with patch.object(api,'read_local_qdii',return_value=None),patch.object(api,'_cache_get',return_value=payload(regular_price=None)) as hot,patch.object(api,'_lkg_get',return_value=payload()) as lkg,patch.object(api,'_yf_batch_quote_rows') as fetch,patch.object(api,'_cache_set') as write,patch.object(api,'_lkg_set') as permanent:
            data=api.api_stock_quotes(response,symbols='MU,UNKNOWN')['data']
            self.assertIn('MU',data['quotes']);hot.assert_called_once_with(api.QDII_V3_QUOTES_KEY);lkg.assert_called_once_with(api.QDII_V3_QUOTES_KEY)
            fetch.assert_not_called();write.assert_not_called();permanent.assert_not_called()
        self.assertEqual(response.headers['Cache-Control'],'public, max-age=30')

    def test_invalid_request_rejected_before_storage_reads(self):
        self.assertEqual(requested_symbols('mu, NVDA,mu'),['MU','NVDA'])
        for symbols in ['', '../MU', ','.join('S'+str(i) for i in range(151))]:
            with patch.object(api,'_cache_get') as read:
                with self.assertRaises(HTTPException):api.api_stock_quotes(Response(),symbols=symbols)
                read.assert_not_called()

if __name__=='__main__':unittest.main()
