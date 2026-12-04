import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_COST,entryCosts,queryState,queryCsv,csvCell} from './tools-model.js';

test('entry comparison isolates subscription, commission and premium costs',()=>{
  const result=entryCosts(DEFAULT_COST);
  assert.ok(Math.abs(result.subscription-(1000-1000/1.001))<1e-9);
  assert.equal(result.commission,5);
  assert.ok(Math.abs(result.etf-(1000-995/1.005))<1e-9);
  assert.ok(Math.abs(result.difference-(result.etf-result.subscription))<1e-9);
  assert.equal(result.amount,1000);
});
test('percentage commissions and subscription fees both use the same inclusive budget',()=>{
  const result=entryCosts({amount:10000,subscriptionFee:1,commission:1,minimum:0,premium:0});
  assert.ok(Math.abs(result.subscription-(10000-10000/1.01))<1e-9);
  assert.ok(Math.abs(result.commission-result.subscription)<1e-9);
  assert.equal(result.difference,0);
});
test('zero investment does not create minimum commissions or lose principal',()=>{
  const result=entryCosts({...DEFAULT_COST,amount:0});
  assert.equal(result.commission,0);assert.equal(result.etf,0);assert.equal(result.subscription,0);
});
test('a discount can reduce entry cost without inventing a future return',()=>{
  const result=entryCosts({...DEFAULT_COST,premium:-1,commission:0,minimum:0});
  assert.ok(result.premium<0);assert.equal(result.etf,result.premium);
  assert.equal('fundValue' in result,false);assert.equal('years' in result,false);
});
test('incomplete and negative inputs remain finite and cannot spend above the input amount on commission',()=>{
  for(const values of [{amount:'',minimum:5},{amount:-10},{amount:1,minimum:5},{amount:100,subscriptionFee:1000,premium:-999}]){
    const result=entryCosts(values);
    assert.ok(Object.values(result).every(Number.isFinite));assert.ok(result.commission<=result.amount);assert.ok(result.subscription<=result.amount);
  }
});
test('old or unavailable subscription snapshots are never shown as currently open',()=>{
  assert.deepEqual(queryState({subscription_snapshot_status:'stale',subscription_status:'open'}),{key:'stale',label:'历史参考'});
  assert.equal(queryState({subscription_status:'open'}).key,'unknown');
  assert.equal(queryState({subscription_snapshot_status:'fresh',subscription_status:'suspended'}).key,'suspended');
});
test('CSV preserves real timestamps and stale labels, escapes quotes and spreadsheet formulas',()=>{
  const csv=queryCsv([{code:'001234',name:'测试"基金',daily_limit:'10元',subscription_as_of:'2026-11-24',subscription_snapshot_status:'stale',categories:['nasdaq_passive'],nav:1.2345}]);
  assert.ok(csv.startsWith('\uFEFF'));assert.match(csv,/测试""基金/);assert.match(csv,/历史参考/);assert.match(csv,/2026-11-24/);assert.equal(csvCell('=1+1'),'"\'=1+1"');
});
