import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceReading, referenceAgainstClose} from './premium-reference.js';
import {premiumView} from '../tools/tool-public-data.js';
const q={quote_as_of:'2026-12-29',nav_date:'2026-12-28',premium:16.99,premium_status:'fresh',premium_alignment:'expected_lag'};
const last={date:'2026-12-28',premium:17.33};
test('cross-day estimate carries both dates and is not the close percentile input',()=>{
  assert.equal(referenceReading(q).label,'跨日估算');
  assert.match(referenceAgainstClose(q,last),/跨日估算 16.99% · 价格 2026-12-29 · 净值 2026-12-28/);
  const same={...q,quote_as_of:last.date,premium:last.premium};
  assert.equal(referenceReading(same).label,'同日收盘');
  assert.equal(referenceAgainstClose(same,last),'');
  assert.equal(referenceReading({...q,premium_status:'stale'}).label,'历史跨日估算');
});
test('incorrect or missing dates suppress numbers on comparison surfaces',()=>{
  for(const change of [{nav_date:'2026-12-25'},{quote_as_of:null},{nav_date:'2026-02-31'},
    {premium_alignment:'unknown'},{premium_status:'unavailable'}]){
    assert.equal(referenceReading({...q,...change}).value,null);
    assert.equal(premiumView({...q,...change}).value,null);
  }
});
test('IOPV uses its own date, exports preserve the explicit official NAV basis',()=>{
  const v={...q,iopv_premium_status:'fresh',iopv_as_of:q.quote_as_of,iopv_premium:3};
  assert.equal(referenceReading(v).label,'IOPV 参考');
  assert.match(referenceReading(v).dates,/IOPV 2026-12-29/);
  assert.equal(premiumView(v).value,q.premium);
});
