import test from 'node:test';
import assert from 'node:assert/strict';
import { closingHistory, premiumCost } from './premium-insights.js';

const rows = Array.from({length:30}, (_,i)=>({basis:'same_day_close_vs_same_day_nav',
  full_date:'2026-09-'+String(i+1).padStart(2,'0'), premium:i===29 ? 14 : i}));
const meta = {source:'cache', status:'fresh'};
test('total consideration already includes a premium, discount, or neither',()=>{
  assert.equal(premiumCost(25),2000);
  assert.equal(premiumCost(-20),-2500);
  assert.equal(premiumCost(0),0);
  assert.equal(premiumCost(16.99).toFixed(2),'1452.26');
  for(const invalid of [null,NaN,Infinity,-100]) assert.equal(premiumCost(invalid),null);
});
test('percentile includes latest and ties, does not mix current quote or another basis',()=>{
  const {stats,latest}=closingHistory([...rows, rows[0], {...rows[0],basis:'iopv',premium:99},
    {...rows[0],full_date:'2026-09-31'}],meta);
  assert.equal(stats[0].count,30);
  assert.equal(stats[0].percentile,53);
  assert.equal(stats[0].mean,14);
  assert.equal(latest.premium,14);
  assert.equal(stats[1].mean,null);
  assert.equal(closingHistory([...rows,{...rows[0],premium:42}],meta).stats[0].count,29);
});
test('insufficient observations, reference snapshot and missing history do not produce scores',()=>{
  assert.equal(closingHistory(rows.slice(0,14),meta).stats[0].percentile,null);
  assert.equal(closingHistory(rows,{...meta,source:'reference'}).stats,undefined);
  assert.equal(closingHistory([] ,meta).stats,undefined);
});
