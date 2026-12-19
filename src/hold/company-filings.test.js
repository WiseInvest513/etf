import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {companyFilingTable,holdPages} from '../../scripts/hold/seo.mjs';
import {filingReports,holderReports} from './company-filings.js';
import {compare} from './holdings-model.js';

const read=id=>JSON.parse(readFileSync(new URL('../../public/hold/data/'+id+'.json',import.meta.url),'utf8'));
const index=read('index');
const holders=index.companies.flatMap(c=>c.holders);

test('company citations keep every effective SEC filing with its own period and submission date',async()=>{
  const pages=await holdPages();
  const funds=new Map(index.funds.map(f=>[f.id,read(f.id)]));
  for(const {symbol,holders:rows} of index.companies){
    const page=pages.find(p=>p.path==='/hold/companies/'+symbol);
    assert.equal(page.structured['@type'],'WebPage');
    assert.equal(page.structured.about.identifier,symbol);
    for(const h of rows){
      const fund=funds.get(h.fundId);
      const {current,previous}=holderReports(h,filingReports(fund));
      assert.equal(current?.reportDate,fund.current?.reportDate);
      assert.equal(previous?.reportDate,fund.previous?.reportDate);
      for(const report of [fund.current,fund.previous].filter(Boolean)){
        for(const s of report.sources){
          assert.ok(page.body.includes(`href="${s.url}">${s.form} · ${s.filed}</a>`));
          const matches=page.structured.citation.filter(item=>item.url===s.url);
          assert.equal(matches.length,1);
          assert.equal(matches[0].datePublished,s.filed);
          assert.equal(matches[0].temporalCoverage,report.reportDate);
        }
      }
    }
  }
  // These two amendment chains are specific to the June 2026 reporting period.
  if(index.previousReportDate==='2026-06-30'){
    const forms=id=>filingReports(funds.get(id)).find(r=>r.reportDate===index.previousReportDate).sources.map(s=>s.form);
    assert.deepEqual(forms('pershing'),['13F-HR','13F-HR/A']);
    assert.deepEqual(forms('citadel'),['13F-HR/A']);
  }
});

test('both reports substantiate an exit, while a missing quarter stays unknown in either direction',()=>{
  const h=index.currentReportDate==='2026-09-30'
    ? holders.find(row=>row.ticker==='GOOGL' && row.fundId==='duquesne')
    : holders.find(row=>row.state==='exit');
  const fund=read(h.fundId);
  const render=(current,previous,security=h)=>{
    const row=compare(current,previous).find(r=>r.key===security.key);
    const reports=filingReports({current,previous});
    return companyFilingTable([{...security,...row}],new Map([[fund.id,{entityName:fund.entityName,reports}]]));
  };
  const exit=render(fund.current,fund.previous);
  assert.ok(exit.html.includes(`<td>${h.priorShares}</td><td>0</td><td>-100.00%</td><td>清仓</td>`));
  assert.deepEqual(exit.citation.map(s=>s.url),[...fund.current.sources,...fund.previous.sources].map(s=>s.url));
  const missing=render(null,fund.previous);
  assert.ok(missing.html.includes(`<td>${h.priorShares}</td><td>—</td><td>—</td><td>待对比</td>`));
  assert.ok(missing.html.includes(h.reportDate+'<br>报告缺失'));
  assert.deepEqual(missing.citation.map(s=>s.url),fund.previous.sources.map(s=>s.url));
  const held=holders.find(row=>row.fundId===fund.id && row.shares>0);
  const currentOnly=render(fund.current,null,held);
  assert.ok(currentOnly.html.includes(held.previousReportDate+'<br>报告缺失'));
  assert.ok(currentOnly.html.includes(`<td>—</td><td>${held.shares}</td><td>—</td><td>待对比</td>`));
  assert.deepEqual(currentOnly.citation.map(s=>s.url),fund.current.sources.map(s=>s.url));
});

test('a new holding with a zero prior denominator has no percentage change',()=>{
  const h=holders.find(row=>row.state==='new');
  const fund=read(h.fundId);
  const {html}=companyFilingTable([h],new Map([[fund.id,{entityName:fund.entityName,reports:filingReports(fund)}]]));
  assert.ok(html.includes(`<td>0</td><td>${h.shares}</td><td>—</td><td>新建仓</td>`));
});
