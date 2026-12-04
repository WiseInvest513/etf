import test from 'node:test';
import assert from 'node:assert/strict';
import { entryCosts, feeComparison, stockCosts, fxImpact, cryptoCosts, yieldConversion, readNumber } from './tool-models.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
test('entry: same budget conserves cost plus exposure; discounted ETF has negative premium cost', () => {
  const v = {amount:10000,subscribe:1,premium:2,commission:0.03,minimum:5};
  const r = entryCosts(v);
  near(r.fundExposure, 10000/1.01); near(r.etfExposure, 9995/1.02);
  near(r.fundExposure+r.fundCost,10000); near(r.etfExposure+r.commission+r.premiumCost,10000);
  assert.ok(entryCosts({...v,premium:-2}).premiumCost<0);
  assert.throws(()=>entryCosts({...v,amount:1}),RangeError);
});
test('fee comparison compounds after explicit annual charges, supports negative growth', () => {
  const r=feeComparison({amount:10000,years:2,growth:0,feeA:0,feeB:1});
  near(r.scenarios[0].balance,10000);near(r.scenarios[1].balance,9801);near(r.scenarios[1].paid,199);
  const n=feeComparison({amount:10000,years:1,growth:-20,feeA:0,feeB:1});near(n.scenarios[1].balance,7920);
});
test('stock costs apply per-share minimum per leg and compute break-even with both legs', () => {
  const r=stockCosts({price:100,shares:100,rateA:.005,minimumA:1,otherA:0,rateB:0,minimumB:0,otherB:2});
  near(r.scenarios[0].roundTrip,2); near(r.scenarios[1].roundTrip,4);near(r.scenarios[0].breakEven,100.02);
});
test('FX effects include the cross term; loss of all asset value remains -100%', () => {
  const r=fxImpact({amount:10000,start:7.2,end:7,growth:10});
  near(r.final,77000);near(r.assetContribution+r.fxContribution+r.interaction,r.final-r.initial);
  near(fxImpact({amount:100,start:7,end:9,growth:-100}).total,-100);
});
test('crypto quote-unit costs conserve budget and reject over-budget transfers', () => {
  const r=cryptoCosts({amount:1000,fee:.1,slippage:.2,transfer:2});
  near(r.net+r.fee+r.slipCost+r.transfer,1000);
  near(cryptoCosts({amount:1000,fee:0,slippage:0,transfer:0}).net,1000);
  assert.throws(()=>cryptoCosts({amount:1,fee:0,slippage:0,transfer:2}),RangeError);
});
test('APR/APY round trip and zero-rate cases', () => {
  const r=yieldConversion({amount:10000,mode:'apr',rate:6,periods:12});
  near(r.apy,((1+.06/12)**12-1)*100);
  near(yieldConversion({amount:10000,mode:'apy',rate:r.apy,periods:12}).apr,6);
  near(yieldConversion({amount:10000,mode:'apr',rate:0,periods:365}).compound,0);
});
test('blank / non-finite / fractional-horizon inputs are never interpreted as zero', () => {
  for(const value of ['',' ',null,undefined,NaN,Infinity,'abc'])assert.throws(()=>readNumber(value),RangeError);
  assert.throws(()=>feeComparison({amount:10,years:1.5,growth:5,feeA:0,feeB:1}),RangeError);
});
