import test from 'node:test';
import assert from 'node:assert/strict';
import { querySnapshotCsv } from './query-export.js';
import { quotaProduct } from './quota-history.js';

test('the exported amount belongs to the row share, even for a C row linked to A',()=>{
  const row=quotaProduct({code:'006309',code_c:'006308',daily_limit:'5元',subscription_status:'limited',
    subscription_snapshot_status:'stale',subscription_as_of:'2026-12-31'},
    {code:'006309',share_class:'C',master_code:'006308',related_share_codes:['006308']});
  const csv=querySnapshotCsv([row]);
  assert.doesNotMatch(csv,/C类代码/);
  assert.match(csv,/"本行份额","本行代码代销额度"/);
  assert.match(csv,/"C类","5元","限额","历史\/待确认","2026-12-31","006308"/);
});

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
