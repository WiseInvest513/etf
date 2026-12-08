import test from 'node:test';
import assert from 'node:assert/strict';
import {candleParts,aggregateBars,emaSeries,crossoverCount,bollinger,retracement,teachingPlan,replayOutcome} from './advanced-learning-model.js';

test('OHLC aggregation preserves the first open, last close, extrema and summed volume',()=>{
  const bars=[{open:100,high:104,low:99,close:103,volume:10},{open:103,high:105,low:98,close:99,volume:20}];
  assert.deepEqual(aggregateBars(bars,2),[{open:100,high:105,low:98,close:99,volume:30}]);
  assert.deepEqual(candleParts({open:100,high:110,low:96,close:106}),{body:6,upper:4,lower:4,range:14});
});
test('EMA uses an SMA seed, no future price, and shorter periods react more',()=>{
  assert.deepEqual(emaSeries([100,100,100,110],3),[null,null,100,105]);
  const prefix=[100,100,100,100,100];
  assert.deepEqual(emaSeries([...prefix,120],3).slice(0,-1),emaSeries(prefix,3));
  assert.ok(emaSeries([...prefix,120],3).at(-1)>emaSeries([...prefix,120],5).at(-1));
  assert.equal(crossoverCount([null,0,1,-1,0,2],[null,0,0,0,0,0]),2);
});
test('bands use population deviation; anchors change retracement levels',()=>{
  assert.deepEqual(bollinger([99,101]),{middle:100,deviation:1,upper:102,lower:98,width:4});
  assert.equal(retracement(100,120,0.5),110);
  assert.ok(Math.abs(retracement(100,120,0.382)-112.36)<1e-9);
  assert.ok(Math.abs(retracement(100,120,0.382,'down')-107.64)<1e-9);
});
test('risk plan rejects inverted levels and scales quantity with the stop distance',()=>{
  assert.equal(teachingPlan({entry:100,stop:100,target:110,budget:20}),null);
  assert.equal(teachingPlan({entry:100,stop:95,target:90,budget:20}),null);
  assert.equal(teachingPlan({entry:100,stop:95,target:110,budget:20}).quantity,4);
  assert.equal(teachingPlan({entry:100,stop:90,target:110,budget:20}).quantity,2);
});
test('replay never awards a favourable same-bar outcome and handles gaps and first exits',()=>{
  const plan={entry:100,stop:95,target:110,budget:20};
  assert.equal(replayOutcome([{open:100,high:112,low:94,close:108}],plan).status,'ambiguous');
  assert.equal(replayOutcome([{open:92,high:99,low:90,close:98}],plan).pnl,-32);
  assert.equal(replayOutcome([{open:95,high:112,low:94,close:108}],plan).status,'stop');
  assert.equal(replayOutcome([{open:100,high:102,low:94,close:96},{open:96,high:115,low:96,close:110}],plan).status,'stop');
  assert.equal(replayOutcome([],plan).status,'open');
});
