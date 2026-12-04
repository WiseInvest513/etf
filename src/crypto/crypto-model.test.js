import assert from 'node:assert/strict';
import test from 'node:test';
import {priceText,compactUsd,beijingTime,marketAssets,marketDataIssue,mergeNews} from './crypto-model.js';
test('missing prices are not coerced to zero',()=>{for(const v of [null,undefined,NaN,'0',Infinity])assert.equal(priceText(v),'—');assert.equal(priceText(0),'$0.00');assert.equal(priceText(60300,{currency:false}),'60,300.00');assert.equal(compactUsd(null),'—');});
test('UTC news is shown in Beijing while date-only disclosures keep no invented time',()=>{assert.equal(beijingTime('2026-11-24'),'2026-11-24');assert.match(beijingTime('2026-11-24T21:20:00Z'),/11\/25.*05:20/);assert.equal(beijingTime('invalid'),'时间待确认');});
test('cursor pages deduplicate by stable story number',()=>{assert.deepEqual(mergeNews([{id:'1',title:'first'}],[{id:'1',title:'duplicate'},{id:'2'}]),[{id:'1',title:'first'},{id:'2'}]);assert.deepEqual(marketAssets({}),[]);});
test('legacy quote-only API responses surface an actionable market error',()=>{
  assert.match(marketDataIssue({data:{assets:[{symbol:'BTC'}],as_of:'2026-11-25'}}),/返回不完整/);
  assert.equal(marketDataIssue(null),null);
  assert.match(marketDataIssue({data:{universe:[],global:null,sentiment:[],liquidation:null}}),/部分市场指标/);
  assert.equal(marketDataIssue({data:{universe:[{symbol:'BTC'}],global:{market_cap_usd:2e12},sentiment:[{value:11}],liquidation:{periods:{'24h':{total_usd:5e8}}}}}),null);
});
