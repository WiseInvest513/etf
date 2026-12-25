import {test} from 'node:test';
import assert from 'node:assert/strict';
import {premiumRanks} from './premium-ranks.js';
import {toolEntry} from '../tools/tool-routing.js';
const row={code:'513300',tracking_index:'纳斯达克100',premium:2,quote_as_of:'2026-12-23',nav_date:'2026-12-22',premium_status:'fresh'};
const other={...row,code:'159941',premium:-1};
test('only matching benchmark, dates, basis and freshness are ranked',()=>{
  for(const change of [{tracking_index:'纳斯达克科技市值加权'},{tracking_index:'标普500'},{premium:null},{nav_date:null},{premium_status:'unavailable'},{premium_status:'stale'},{quote_as_of:'2026-12-24'},{premium_basis:'other'},{iopv_premium_status:'fresh',iopv_premium:0,iopv_as_of:row.nav_date}]){
    assert.equal(premiumRanks([row,{...other,...change}]).length,0);
  }
  const [g]=premiumRanks([row,other,row]);
  assert.equal(g.items.length,2);
  assert.equal(g.low.row.code,other.code);
  assert.equal(g.gap,3);
  assert.equal(g.old,false);
  assert.equal(premiumRanks([row,other],true)[0].old,true);
});
test('quota change link only allows fixed public selection',()=>{
  assert.equal(toolEntry('?history=changes&code=1','limits').search,'?history=changes');
  assert.equal(toolEntry('?history=changes','limits').seed.changes,true);
  assert.equal(toolEntry('?history=unknown','limits').search,'');
});
