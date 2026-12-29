import test from 'node:test';
import assert from 'node:assert/strict';
import { premiumQuality, etfOutcome, marketBlocked } from './etf-activity.js';
import { trackEtf } from '../tools/tool-events.js';

const row = {premium:0, premium_snapshot_status:'fresh', quote_as_of:'2026-12-28T15:30:00+08:00',
  nav_as_of:'2026-12-25', premium_alignment:'expected_lag'};
test('fallback applies only to a usable dated official premium without primary status', () => {
  assert.equal(premiumQuality(row), 'fresh');
  for (const override of [{premium:null}, {quote_as_of:null}, {nav_as_of:'2026-02-30'},
    {premium_status:'unavailable'}, {premium_alignment:'unknown'}, {premium_snapshot_status:null}]) {
    assert.equal(premiumQuality({...row,...override}), null);
  }
  assert.equal(premiumQuality({...row,premium_status:'stale'}), 'history');
  assert.equal(premiumQuality({...row,premium_alignment:'misaligned'}), 'history');
  assert.equal(premiumQuality({...row,iopv_premium_status:'fresh',iopv_premium:2}), null);
  assert.equal(premiumQuality({...row,iopv_premium_status:'fresh',iopv_premium:2,iopv_as_of:'2026-12-28'}),'fresh');
});
test('loading, coverage gaps, empty matches, fresh and historical reads stay distinct', () => {
  assert.equal(etfOutcome('loading',0,[]),'loading');
  for (const status of ['empty','error','partial','unknown']) {
    assert.equal(etfOutcome(status,2,[row]),'etf_unavailable');
  }
  assert.equal(etfOutcome('fresh',0,[]),'etf_unavailable');
  assert.equal(etfOutcome('fresh',2,[]),'etf_no_match');
  assert.equal(etfOutcome('fresh',2,[row]),'etf_result_fresh');
  assert.equal(etfOutcome('stale',2,[row]),'etf_result_history');
  assert.equal(etfOutcome('fresh',2,[{...row,premium_status:'stale'}]),'etf_result_history');
});
test('reject input, paths and arbitrary payloads, ignore tracker failures', t => {
  const calls=[];
  globalThis.window={a7s:(...args)=>calls.push(args)};
  t.after(()=>delete globalThis.window);
  for(const name of ['etf_513300','/etf','etf_search']) trackEtf(name,{q:'private'});
  assert.deepEqual(calls,[['etf_search',{}]]);
  trackEtf('etf_history_view','513300');
  trackEtf('etf_history_view','rank');
  assert.deepEqual(calls.slice(1),[['etf_history_view',{source:'rank'}]]);
  window.a7s=()=>{throw Error('blocked');};
  assert.doesNotThrow(()=>trackEtf('etf_search'));
});

test('modal dismissals, covered keyboard and wheel gestures are not market views', () => {
  const visible = {getClientRects:()=>[{}]};
  const covered = {querySelectorAll:()=>[visible]};
  const clear = {querySelectorAll:()=>[]};
  assert.equal(marketBlocked(covered),true);
  assert.equal(marketBlocked(clear,{closest:()=>visible}),true);
  assert.equal(marketBlocked({...clear,hidden:true}),true);
  assert.equal(marketBlocked(clear),false);
});

import { premiumOrder } from './etf-activity.js';
import { etfPremiumView } from '../data/model.js';

test('default and both numeric directions put mismatches last without ordering their raw percentages',()=>{
  const bad={...row,code:'159509',premium:41.09,quote_as_of:'2026-12-29',premium_alignment:'misaligned',premium_status:'misaligned'};
  const missing={...row,code:'159941',premium:null};
  const reversed={...bad,code:'513650',premium:-32};
  const a={...row,code:'513300',premium:18.01};
  const b={...row,code:'513500',premium:10.59};
  const history={...row,code:'159696',premium_status:'stale',premium:22};
  const rows=[bad,missing,history,b,reversed,a];
  assert.deepEqual(premiumOrder(rows),[b,a,history,bad,missing,reversed]);
  assert.deepEqual(premiumOrder(rows,'asc'),[b,a,history,bad,missing,reversed]);
  assert.deepEqual(premiumOrder(rows,'desc'),[a,b,history,bad,missing,reversed]);
  const earlier={...b,premium_status:'stale'};
  assert.deepEqual(premiumOrder([bad,history,earlier],'asc'),[earlier,history,bad]);
  for (const override of [{premium_status:'fresh'}, {premium_status:'fresh',premium_alignment:'aligned'}]) {
    const view=etfPremiumView({...bad,...override});
    assert.equal(view.canAlert,false);
    assert.equal(view.alignment,'misaligned');
  }
});
