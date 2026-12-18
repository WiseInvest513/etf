import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {commonPositions} from './hold-utils.js';
import {commonTopPositions} from './hold-view-model.js';
import {commonPosterData,commonSharePath,commonCsvRows} from './common-poster-model.js';

const index=JSON.parse(await readFile(new URL('../../public/hold/data/index.json',import.meta.url),'utf8'));
test('common ranking keeps the view order, ten-item limit, holder counts and uncapped CSV',()=>{
  const rows=commonTopPositions(index.funds,[],index.currentReportDate).sort((a,b)=>b.newCount-a.newCount);
  const view={ids:[],scope:'top',rows,index,sort:'new',active:rows[0],query:''};
  const report=commonPosterData(view,'ranking');
  assert.equal(report.filteredCount,rows.length);
  assert.equal(report.rows.length,Math.min(rows.length,10));
  assert.equal(report.reportedFunds,index.funds.filter(f=>f.currentReportDate===index.currentReportDate&&f.filingDate).length);
  for(const [i,r] of report.rows.entries()){
    assert.equal(r.name,rows[i].name);
    assert.equal(r.count,rows[i].holderCount);
    assert.equal(r.holders[0].weight,Math.max(...rows[i].holders.map(h=>h.weight)));
  }
  assert.equal(commonCsvRows(rows).length,rows.reduce((n,row)=>n+row.holders.length,0));
  assert.equal(commonSharePath(view,'ranking'),'/hold/common?sort=new');
});
test('stock image keeps the active security even if the first row was selected automatically',()=>{
  const rows=commonTopPositions(index.funds,[],index.currentReportDate);
  const active=rows.find(r=>!r.symbol)||rows[0];
  const view={ids:[],scope:'top',rows,index,sort:'holders',active};
  const report=commonPosterData(view,'stock');
  assert.equal(report.stock.ticker,active.symbol||'CUSIP '+active.cusip);
  assert.equal(report.rows.length,0);
  assert.equal(report.stock.holders.length,active.holders.length);
  assert.equal(new URL(commonSharePath(view,'stock'),'https://example.com').searchParams.get('security'),active.key);
  assert.ok(report.stock.holders.every(h=>h.name&&h.manager&&h.change.text));
});
test('all mapped holdings keep selected institutions and sort by weight without changing the view data',()=>{
  const ids=commonPositions(index.companies,[],index.currentReportDate)[0].holders.map(h=>h.fundId).slice(0,2);
  const rows=commonPositions(index.companies,ids,index.currentReportDate).map(c=>({...c,key:c.symbol}));
  const active=rows.find(r=>r.symbol==='AAPL')||rows[0];
  assert.ok(active);
  const before=active.holders.map(h=>h.fundId);
  const view={index,ids,rows,active,scope:'all',sort:'new',selected:active.key};
  const report=commonPosterData(view,'stock');
  assert.equal(report.stock.count,ids.length);
  assert.equal(report.totalFunds,ids.length);
  assert.deepEqual(report.stock.holders.map(h=>h.weight),active.holders.map(h=>h.weight).sort((a,b)=>b-a));
  assert.deepEqual(active.holders.map(h=>h.fundId),before);
  assert.equal(commonSharePath(view,'stock'),'/hold/common?fund='+ids.join('&fund=')+'&scope=all&security='+active.key+'&sort=new');
});
