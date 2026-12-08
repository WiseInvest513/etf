import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {availableSwings,referenceZone,pricePosition,retracedPercent} from './case-study-model.js';
const points=JSON.parse(readFileSync(new URL('../../../catalog/futures-btc-history.v1.json',import.meta.url))).candles;
const at=date=>points.find(row=>row.date===date);

test('support zone keeps actual selected extremes distinct from candle bodies',()=>{
  const wick=referenceZone(points,'pullback','2024-05-01');
  assert.deepEqual([wick.low,wick.high,wick.from],[59541,59652.5,'2024-04-19']);
  const body=referenceZone(points,'pullback','2024-05-01','support','body');
  assert.deepEqual([body.low,body.high],[61254.5,63939.7]);
  assert.deepEqual(pricePosition(at('2024-04-30'),wick),{close:'above',touch:true});
  assert.deepEqual(pricePosition(at('2024-05-01'),wick),{close:'below',touch:true});
  const resistance=referenceZone(points,'pullback','2024-05-01','resistance');
  assert.deepEqual([resistance.low,resistance.high],[67068.2,67222]);
});

test('zone is unavailable until every reference is known, and future candles do not alter it',()=>{
  assert.equal(referenceZone(points,'pullback','2024-04-18'),null);
  const known=points.filter(row=>row.date<='2024-04-19');
  assert.deepEqual(referenceZone(known,'pullback','2024-04-19'),referenceZone(points,'pullback','2024-04-19'));
  assert.equal(referenceZone(known,'pullback','2024-04-24','resistance'),null);
});

test('real anchors recalculate ratios with correct direction; 50% is the midpoint',()=>{
  const [first,,later]=availableSwings(points,'pullback','2024-05-04');
  assert.deepEqual([first.first,first.last],[72890.4,59652.5]);
  assert.ok(Math.abs(first.levels.find(x=>x.ratio===.382).value-64709.3778)<1e-6);
  assert.ok(Math.abs(later.levels.find(x=>x.ratio===.382).value-62784.4314)<1e-6);
  assert.equal(first.levels.find(x=>x.ratio===.5).value,(first.first+first.last)/2);
  const up=availableSwings(points,'rally','2024-02-05')[0];
  assert.deepEqual([up.first,up.last],[38545,43888]);
  assert.ok(up.levels[0].value>up.levels.at(-1).value);
  assert.equal(retracedPercent(first.first,first),100);
  assert.equal(retracedPercent(first.last,first),0);
  assert.ok(retracedPercent(58000,first)<0);
});

test('future swing endpoints cannot appear in replay or an earlier selected day',()=>{
  assert.equal(availableSwings(points,'pullback','2024-04-12').length,0);
  assert.equal(availableSwings(points,'pullback','2024-04-18').length,1);
  const prefix=points.filter(row=>row.date<='2024-04-19');
  assert.deepEqual(availableSwings(prefix,'pullback','2024-05-04'),availableSwings(points,'pullback','2024-04-19'));
});
