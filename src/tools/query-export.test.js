import test from 'node:test';
import assert from 'node:assert/strict';
import { querySnapshotCsv } from './query-export.js';

test('filtered quota CSV preserves historical state, independent dates, and formula safety',()=>{
  const csv=querySnapshotCsv([{code:'006555',name:'=SUM(1,2)',subscription_status:'limited',daily_limit:'10元',subscription_snapshot_status:'stale',subscription_as_of:'2026-11-23',scale:47.15,scale_as_of:'2026-09-30',nav_date:'2026-11-24'}]);
  assert.match(csv,/'=SUM/);assert.match(csv,/历史\/待确认/);assert.match(csv,/2026-09-30/);assert.match(csv,/2026-11-23/);assert.match(csv,/2026-11-24/);
  assert.equal(csv.split('\r\n').length,2);
});
test('ETF export distinguishes cross-date prices from NAV and leaves missing premium blank',()=>{
  const csv=querySnapshotCsv([{code:'159501',name:'ETF',market_price:1.5,quote_as_of:'2026-11-24',nav_as_of:'2026-11-23',premium:3,premium_snapshot_status:'fresh'},{code:'159502',name:'missing'}],'premium');
  assert.match(csv,/跨日对照/);assert.match(csv,/2026-11-24/);assert.match(csv,/2026-11-23/);assert.match(csv,/待确认/);
  assert.equal(csv.split('\r\n').length,3);
});
