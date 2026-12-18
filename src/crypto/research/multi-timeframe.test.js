import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeMultiTimeframeCandles} from './multi-timeframe.js';
const bars=(n=220)=>Array.from({length:n},(_,i)=>({asset:'btc',symbol:'BTCUSDT',interval:'1h',quoteCurrency:'USDT',state:'closed',openedAt:new Date(Date.UTC(2024,0,1)+i*3600000).toISOString(),closedAt:new Date(Date.UTC(2024,0,1)+(i+1)*3600000-1).toISOString(),open:100,high:110,low:90,close:100,volume:10}));
test('closed multi-timeframe facts exclude the forming bar, use exactly the previous 20 volumes and resolve equal highs to latest',()=>{
 const closed=bars();closed.at(-1).volume=30;
 const result=analyzeMultiTimeframeCandles(closed);
 assert.equal(result.window.latestVolumeRatioToAverage,3);
 assert.equal(result.window.latestCloseRangePositionPercent,50);
 assert.equal(result.window.barsSinceHigh,0);
 const forming={...bars(221).at(-1),state:'forming',close:1e6,high:1e6,volume:1e9};
 const withForming=analyzeMultiTimeframeCandles([...closed,forming]);
 assert.deepEqual({...withForming,excludedFormingCandle:false},result);
});
test('missing or mixed bars are rejected and unavailable windows never become fabricated figures',()=>{
 assert.equal(analyzeMultiTimeframeCandles(bars(199)),null);
 const input=bars();assert.throws(()=>analyzeMultiTimeframeCandles([...input.slice(0,10),...input.slice(11)]));
 assert.throws(()=>analyzeMultiTimeframeCandles([...input.slice(0,-1),{...input.at(-1),symbol:'ETHUSDT'}]));
 const flat=bars().map(b=>({...b,high:100,low:100,volume:0}));
 const result=analyzeMultiTimeframeCandles(flat);
 assert.equal(result.window.latestCloseRangePositionPercent,null);
 assert.equal(result.window.latestVolumeRatioToAverage,null);
});
