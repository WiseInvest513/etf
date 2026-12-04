import test from 'node:test';
import assert from 'node:assert/strict';
import { feeDifference, quotaView, premiumView, isCoreIndexProduct } from './tool-public-data.js';

test('index comparison separates core index products from sector and active products', () => {
  assert.equal(isCoreIndexProduct({product_type:'fund',categories:['nasdaq_passive']},'nasdaq'),true);
  assert.equal(isCoreIndexProduct({product_type:'fund',categories:['us_active']},'nasdaq'),false);
  assert.equal(isCoreIndexProduct({product_type:'etf',tracking_index:'纳斯达克100'},'nasdaq'),true);
  assert.equal(isCoreIndexProduct({product_type:'etf',tracking_index:'纳斯达克科技市值加权'},'nasdaq'),false);
  assert.equal(isCoreIndexProduct({product_type:'etf',tracking_index:'标普500'},'sp500'),true);
  assert.equal(isCoreIndexProduct({product_type:'etf',tracking_index:'纳斯达克100'},'sp500'),false);
});

test('fee insight converts percentage points to static money, with no fallback for missing fees', () => {
  const insight = feeDifference([{fee_rate:0.6},{fee_rate:0.65},{fee_rate:0.65}]);
  assert.ok(Math.abs(insight.annualDifference - 5) < 1e-8);
  assert.equal(feeDifference([{fee_rate:0},{fee_rate:0}]).annualDifference, 0);
  assert.equal(feeDifference([{fee_rate:0.6},{fee_rate:null}]), null);
  assert.equal(feeDifference([{fee_rate:0.6}]), null);
});
test('historical open quota is never displayed as current availability', () => {
  const row = {subscription_status:'open',daily_limit:'10元',subscription_as_of:'2026-11-24',subscription_snapshot_status:'stale'};
  assert.deepEqual(quotaView(row),{value:'10元',label:'历史 / 待更新',fresh:false});
  assert.equal(quotaView({...row,subscription_snapshot_status:'fresh'}).label,'限额申购');
  assert.equal(quotaView({...row,subscription_snapshot_status:'unavailable'}).value,'—');
  assert.equal(quotaView({...row,subscription_as_of:null}).label,'待确认');
});
test('premium preserves missing, zero, stale and cross-day distinctions', () => {
  const row={premium:0,premium_snapshot_status:'fresh',quote_as_of:'2026-11-24T15:00',nav_date:'2026-11-23'};
  assert.equal(premiumView(row).value,0);
  assert.equal(premiumView(row).label,'跨日对照');
  assert.equal(premiumView({...row,premium_snapshot_status:'stale'}).label,'历史参考');
  assert.equal(premiumView({...row,premium:null}).value,null);
  assert.equal(premiumView({...row,premium:3,premium_snapshot_status:'unavailable'}).value,null);
});
