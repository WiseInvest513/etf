import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('fetcher',Path(__file__).resolve().parents[1]/'fetch-13f.py')
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)

def row(shares,value,option=''):
    return dict(cusip='037833100',name='APPLE INC',securityClass='COM',option=option,shareType='SH',shares=shares,value=value)

def version(rows,amendment=''):
    return dict(rows=rows,amendment=amendment,confidential=False,filed='2026-11-16',declaredTotal=sum(r['value'] for r in rows),reportedTotalDifference=0)

def filing(acc,form='13F-HR'):
    return dict(accessionNumber=acc,form=form,reportDate='2026-09-30',filingDate='2026-11-16')

class AmendmentTests(unittest.TestCase):
    def test_restatement_replaces_original(self):
        with patch.object(f,'read_filing',side_effect=[version([row(10,100)]),version([row(20,200)],'RESTATEMENT')]):
            result=f.build_snapshot('1',[filing('1'),filing('2','13F-HR/A')],'2026-09-30')
        self.assertEqual(result['totalValue'],200)
        self.assertEqual(result['holdings'][0]['shares'],20)
        self.assertEqual(len(result['sources']),1)

    def test_addendum_appends_and_keeps_options_distinct(self):
        with patch.object(f,'read_filing',side_effect=[version([row(10,100)]),version([row(20,200),row(30,300,'CALL')],'NEW HOLDINGS')]):
            result=f.build_snapshot('1',[filing('1'),filing('2','13F-HR/A')],'2026-09-30')
        self.assertEqual(len(result['holdings']),2)
        self.assertEqual(sum(h['shares'] for h in result['holdings']),60)
        self.assertEqual(result['totalValue'],600)
        self.assertEqual(result['rawCount'],3)

    def test_addendum_without_base_fails(self):
        with patch.object(f,'read_filing',return_value=version([row(10,100)],'NEW HOLDINGS')):
            with self.assertRaises(ValueError):
                f.build_snapshot('1',[filing('2','13F-HR/A')],'2026-09-30')

    def test_missing_quarter_is_not_zero_portfolio(self):
        self.assertIsNone(f.build_snapshot('1',[],'2026-09-30'))

if __name__=='__main__':unittest.main()
