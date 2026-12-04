import test from 'node:test';
import assert from 'node:assert/strict';
import {clockParts,countdownText,resolveMarketSession,safeNewsUrl,transitionText} from './market-session-model.js';

const snapshot={valid_from:'2026-11-24T05:00:00Z',valid_until:'2026-12-01T05:00:00Z',today:{note:''},periods:[
  {phase:'pre_market',start:'2026-11-24T09:00:00Z',end:'2026-11-24T14:30:00Z',trading_date:'2026-11-24'},
  {phase:'regular',start:'2026-11-24T14:30:00Z',end:'2026-11-24T21:00:00Z',trading_date:'2026-11-24'},
  {phase:'post_market',start:'2026-11-24T21:00:00Z',end:'2026-11-25T01:00:00Z',trading_date:'2026-11-24'},
  {phase:'pre_market',start:'2026-11-25T09:00:00Z',end:'2026-11-25T14:30:00Z',trading_date:'2026-11-25'},
]};
test('phase switches at exact boundaries without waiting for another request',()=>{
  for(const [time,phase] of [['2026-11-24T14:29:59Z','pre_market'],['2026-11-24T14:30:00Z','regular'],['2026-11-24T21:00:00Z','post_market'],['2026-11-25T01:00:00Z','closed']])assert.equal(resolveMarketSession(snapshot,Date.parse(time)).phase,phase);
  const post=resolveMarketSession(snapshot,Date.parse('2026-11-24T21:47:53Z'));
  assert.equal(post.label,'美股盘后');assert.equal(countdownText(post.target,Date.parse('2026-11-24T21:47:53Z')),'03:12:07');
});
test('clocks retain their own dates and daylight-saving zones',()=>{
  const now=Date.parse('2026-11-25T00:30:00Z');
  assert.deepEqual(clockParts(now,'Asia/Shanghai'),{date:'2026-11-25',time:'08:30:00',zone:'GMT+8'});
  assert.equal(clockParts(now,'America/New_York').date,'2026-11-24');assert.equal(clockParts(now,'America/New_York').zone,'EST');
  assert.equal(clockParts(Date.parse('2026-07-06T13:30:00Z'),'America/New_York').time,'09:30:00');assert.equal(clockParts(Date.parse('2026-07-06T13:30:00Z'),'America/New_York').zone,'EDT');
});
test('unknown and expired calendars never claim the market is closed',()=>{
  for(const value of [null,{},snapshot])assert.equal(resolveMarketSession(value,Date.parse('2029-01-01T00:00:00Z')).phase,'unknown');
  const result=resolveMarketSession({...snapshot,today:{note:'周末休市'}},Date.parse('2026-11-24T08:00:00Z'));
  assert.equal(result.phase,'closed');assert.equal(result.countdownLabel,'距盘前开始');assert.equal(result.note,'周末休市');
});
test('countdown stays non-negative and dates refer to Beijing time',()=>{
  const now=Date.parse('2026-11-24T21:00:00Z');
  assert.equal(countdownText(now-1000,now),'00:00:00');assert.equal(countdownText(now+25*3600000,now),'25:00:00');assert.equal(countdownText(null,now),'—');
  assert.equal(transitionText(Date.parse('2026-11-25T01:00:00Z'),now),'今日 09:00');
  assert.equal(transitionText(Date.parse('2026-11-26T01:00:00Z'),now),'11/26 09:00');
});
test('future news slot accepts source links without executable URLs',()=>{
  assert.equal(safeNewsUrl('https://example.com/story'),'https://example.com/story');
  for(const url of ['javascript:alert(1)','data:text/html,test',undefined,'not a url'])assert.equal(safeNewsUrl(url),null);
});
