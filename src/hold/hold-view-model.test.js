import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {commonTopPositions,holdingHighlights,quantityChange} from './hold-view-model.js';
import {stats} from './holdings-model.js';
const period='2026-09-30';
const row={key:'unmapped:STOCK:SH',kind:'STOCK',ticker:null,cusip:'UNMAPPED1',name:'ORIGINAL ISSUER',displayName:'ORIGINAL ISSUER',value:200,shares:2,weight:20,state:'unchanged'};
const fund=(id,rows=[row],date=period)=>({id,profile:{name:id},currentReportDate:date,filingDate:'2026-11-01',topHoldings:rows});
test('top-ten common positions retain unmapped issuers and deduplicate within each fund',()=>{
  const rows=commonTopPositions([fund('a',[row,row]),fund('b')],[],period);
  assert.equal(rows.length,1);assert.equal(rows[0].holderCount,2);assert.equal(rows[0].symbol,null);assert.equal(rows[0].issuerName,'ORIGINAL ISSUER');
  assert.equal(commonTopPositions([fund('a'),fund('b',[row],'2026-06-30')],[],period).length,0);
  assert.equal(commonTopPositions([fund('a'),fund('b',[{...row,kind:'PUT'}])],[],period).length,0);
  assert.equal(commonTopPositions([fund('a'),fund('b',[{...row,key:'other-class'}])],[],period).length,0);
  assert.equal(commonTopPositions([fund('a'),fund('b',[{...row,shares:0}])],[],period).length,0);
});
test('intersection requires every selection, and only the first ten rows are eligible',()=>{
  assert.equal(commonTopPositions([fund('a'),fund('b')],['a','b','missing'],period).length,0);
  assert.equal(commonTopPositions([fund('a'),fund('b')],['a'],period)[0].holderCount,1);
  const extras=Array.from({length:10},(_,i)=>({...row,key:String(i)}));
  assert.equal(commonTopPositions([fund('a'),fund('b',[...extras,row])],[],period).length,0);
});
test('generated highlights exactly match full audited reports; no missing report becomes zero',async()=>{
  const index=JSON.parse(await fs.readFile(new URL('../../public/hold/data/index.json',import.meta.url),'utf8'));
  for(const f of index.funds){const report=JSON.parse(await fs.readFile(new URL(`../../public/hold/data/${f.id}.json`,import.meta.url),'utf8'));const full=stats(report.current,report.previous);const expected=holdingHighlights(full.rows);assert.deepEqual(f.top,expected.top,f.id);assert.deepEqual(f.topHoldings,expected.topHoldings,f.id);assert.deepEqual(f.movements,expected.movements,f.id);assert.ok(f.top.length<=5);if(!report.current){assert.equal(f.value,null);assert.deepEqual(f.top,[]);}}
  assert.ok(commonTopPositions(index.funds,[],index.currentReportDate).some(c=>!c.symbol),'unmapped shared securities remain visible');
});
test('new and confidential disclosures are not presented as infinite percentage growth',()=>{
  assert.equal(quantityChange({state:'new',shareChangePct:null}),'新建仓');
  assert.equal(quantityChange({state:'unknown',shareChangePct:null}),'待对比');
  assert.equal(quantityChange({state:'disclosed',shareChangePct:null}),'新披露');
  assert.equal(quantityChange({state:'decrease',shareChangePct:-5.7}),'-5.70%');
});
