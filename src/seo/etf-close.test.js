import test from 'node:test';
import assert from 'node:assert/strict';
import {closeSummary, closeNote} from './etf-close.js';
import {snapshotByCode} from './daily-snapshot.js';
import {premiumRanks} from '../product/premium-ranks.js';

const date='2026-12-29';
const point={tracking_index:'纳斯达克100',quote_as_of:date,nav_date:'2026-12-28',premium:2,
  premium_alignment:'expected_lag',premium_status:'fresh',premium_snapshot_status:'fresh',market_price:1.02,nav:1};
function summary(rows) {
  const board={etfs:{data:rows,status:'partial'},generatedAt:date,expected:{etf_close_date:date}};
  return closeSummary(rows.map(({code,tracking_index})=>({code,tracking_index})),snapshotByCode(board),board,date);
}
test('only comparable close observations appear before pending, history is separate',()=>{
  const bad={...point,code:'159501',nav_date:'2026-12-25',premium_alignment:'misaligned'};
  const a={...point,code:'513300',iopv_premium:99,iopv_premium_status:'fresh'};
  const b={...point,code:'159696',premium:2.14,market_price:1.0214};
  const old={...point,code:'159941',premium_snapshot_status:'stale'};
  const sections=summary([bad,b,a,old]);
  assert.deepEqual(sections.map(s=>s.items.length),[2,1,1]);
  assert.match(sections[0].note,/价格 2026-12-29 · 净值 2026-12-28.*513300.*2.00%.*0.14 个百分点/);
  assert.match(sections[1].title,/历史快照/);
  assert.match(sections[2].title,/待确认/);
  assert.match(closeNote(bad,date),/2026-12-29.*2026-12-25.*日期错位/);
  assert.deepEqual(premiumRanks([bad,{...bad,code:'159513'}]),[]);
});
test('no price feed or no valid formula yields no fabricated ranking',()=>{
  const rows=[{...point,code:'513300',market_price:null},{...point,code:'159696',premium:15}];
  const result=summary(rows);
  assert.equal(result.length,1);
  assert.match(result[0].title,/待确认/);
});
