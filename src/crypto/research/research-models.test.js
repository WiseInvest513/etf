import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLiveChartPoints,summarizeLiveTrend} from './live-chart.js';
import {analyzeKeyLevels} from './key-levels.js';

function candles(count=650){return Array.from({length:count},(_,i)=>({asset:'btc',symbol:'BTCUSDT',interval:'1h',quoteCurrency:'USDT',state:'closed',openedAt:new Date(Date.UTC(2026,0,1)+i*3600000).toISOString(),closedAt:new Date(Date.UTC(2026,0,1)+(i+1)*3600000-1).toISOString(),open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));}
test('forming candles cannot change closed trend facts or key regions',()=>{
 const closed=candles(),forming={...candles(651).at(-1),state:'forming',close:10000,high:10000,volume:999999};
 assert.deepEqual(analyzeKeyLevels([...closed,forming]),analyzeKeyLevels(closed));
 assert.deepEqual(summarizeLiveTrend(buildLiveChartPoints([...closed,forming]),['ema20','ema50']),summarizeLiveTrend(buildLiveChartPoints(closed),['ema20','ema50']));
});
test('key regions require 200 complete bars and use a fixed 500-bar sample',()=>{
 assert.equal(analyzeKeyLevels(candles(199)),null);
 const bars=candles();assert.deepEqual(analyzeKeyLevels(bars),analyzeKeyLevels(bars.slice(-500)));
 assert.equal(analyzeKeyLevels(bars).sampleCount,500);
});
test('gaps, mixed scopes and non-finite provider values are rejected',()=>{
 const bars=candles();assert.throws(()=>analyzeKeyLevels([...bars.slice(0,20),...bars.slice(21)]));
 assert.throws(()=>analyzeKeyLevels([...bars.slice(0,-1),{...bars.at(-1),symbol:'ETHUSDT'}]));
 assert.throws(()=>buildLiveChartPoints([{...bars[0],close:NaN}]));
});
test('EMA has no partial-window output and constant-price estimates conserve volume',()=>{
 const flat=candles(250).map(c=>({...c,open:100,high:100,low:100,close:100}));
 const points=buildLiveChartPoints(flat);assert.equal(points[18].ema20,null);assert.equal(points[19].ema20,100);assert.equal(points.at(-1).ema50,100);
 const profile=analyzeKeyLevels(flat).volumeProfile;
 assert.equal(profile.totalVolume,25000);assert.equal(profile.poc,100);
});
