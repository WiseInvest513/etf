import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { auditQuota, localCandidates, quotaAuditSummary } from '../../scripts/audit_quota_notices.mjs';
import { quotaHistoryHtml } from '../seo/product-history.js';
import { reviewQuotaChange } from './quota-trend.js';

const code='017731', today='2026-12-25';
const event={code,date:today,kind:'resume',from_status:'suspended',status:'limited',
  daily_limit:'1000元',daily_limit_cny:1000,channel:'agency',label:'恢复'};
const after={...event,source:'eastmoney_basic'};
const prior={date:'2026-12-24',code,source:'eastmoney_basic',status:'suspended',channel:'agency'};
const archive=(e=event,data=[prior,after])=>({as_of:today,events:[e],data:{[code]:{code,data,events:[e]}}});
const product={code,product_type:'fund'};

test('first observation stays separate and an early display does not move the effective date',()=>{
  const data=archive();
  data.events.push({...event,date:prior.date,kind:'recorded'});
  const report=auditQuota(data,{today});
  assert.equal(report.counts.first,1);
  assert.equal(report.counts.reviewed,1);
  assert.equal(report.items[0].effective,'2026-12-28');
  assert.deepEqual(report.items[0].issues,['dateOnly','early','futureEffective']);
  assert.equal(auditQuota(data,{today:'2026-12-29'}).counts.futureEffective,0);
  assert.match(quotaAuditSummary(null,today),/不可用/);
  assert.equal(auditQuota(data,{today:prior.date}).status,'unavailable');
});

test('a same-key revision, missing evidence or different source never inherits an issuer conclusion',()=>{
  for(const data of [
    archive({...event,daily_limit_cny:50}),archive({...event,daily_limit:'500元'}),archive({...event,channel:'direct'}),
    archive(event,[prior,{...after,source:'other'}]),archive(event,[prior,after,after]),archive(event,[after]),
    archive(event,[{...prior,status:'open'},after]),archive(event,[prior,{...after,daily_limit_cny:50}]),
  ]){
    assert.equal(auditQuota(data,{today}).counts.pending,1);
    assert.doesNotMatch(quotaHistoryHtml(product,data,today,String),/嘉实基金公告原文|2026-12-28/);
  }
  assert.equal(reviewQuotaChange(event,[prior,after],today,[event,event]).reason,'duplicate');
});

test('local candidates match the share class, never act as approval, and preserve the nids PDF index',t=>{
  const dir=mkdtempSync(join(tmpdir(),'quota-audit-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const item={id:'AN202612221832966973',codes:[code],t:'暂停申购',d:'2026-12-22'};
  const other={...item,codes:['017730'],id:'AN202612291833253967'};
  writeFileSync(join(dir,'nids.json'),JSON.stringify([other,item]));
  writeFileSync(join(dir,'ll.json'),JSON.stringify([item,other]));
  writeFileSync(join(dir,'1.pdf.txt'),'2026 年 12 月 25 日暂停申购');
  writeFileSync(join(dir,'lookup-'+code),JSON.stringify({Data:[
    {ID:item.id,FUNDCODE:code,PUBLISHDATEDesc:item.d,TITLE:item.t},
    {ID:'AN202612291833253965',FUNDCODE:code,PUBLISHDATEDesc:'2026-12-29',TITLE:'暂停申购'},
  ]}));
  const candidates=localCandidates(dir);
  const report=auditQuota(archive({...event,date:'2026-12-23'}),{today,candidates});
  assert.equal(report.counts.reviewed,0);
  assert.equal(report.counts.pending,1);
  assert.deepEqual(report.items[0].candidates,[{id:item.id,published:item.d,title:item.t,pdf:'1.pdf.txt'}]);
  assert.equal(report.items[0].href,undefined);
  assert.deepEqual(candidates('../bad',today),[]);
});
