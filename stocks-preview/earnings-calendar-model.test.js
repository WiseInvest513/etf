import test from 'node:test';
import assert from 'node:assert/strict';
import {earningsUniverse,filterCalendarEvents,calendarEvents,initialCalendarDate,mergeCoverage,periodHealth,posterDays,earningsWeekSummary,emptyCalendarDayMessage} from './earnings-calendar-model.js';

test('the earnings focus roster uses the sector representatives and deduplicates cross-listed companies',()=>{
  const catalog={sectors:[
    {primary_symbols:['AVGO'],candidate_symbols:['CANDIDATE']},
    {primary_symbols:['MU','AVGO']},
  ],companies:[{symbol:'UNRELATED',observation_status:'重点'}]};
  assert.deepEqual([...earningsUniverse(catalog)],['AVGO','MU']);
});
test('search and date-list filters work across the entire schedule, including companies without a market cap',()=>{
  const events=[{symbol:'MU',session:'after'},{symbol:'OTHER',session:'before'}];
  assert.deepEqual(filterCalendarEvents(events,{query:'other'}),[events[1]]);
  assert.deepEqual(filterCalendarEvents(events,{session:'after'}),[events[0]]);
  assert.deepEqual(filterCalendarEvents(events,{sector:'memory',companies:[{symbol:'MU',additional_sector_ids:['memory']}]}),[events[0]]);
});
test('weekend opens upcoming workweek, with actual week dates across year boundary',()=>{
  assert.equal(initialCalendarDate('2026-12-06'),'2026-12-07');
  assert.equal(initialCalendarDate('2026-12-07'),'2026-12-07');
  assert.deepEqual(posterDays([],'2027-01-01').map(d=>d.date),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01']);
});
test('failure keeps archive; successful empty day removes obsolete events',()=>{
  const old={date:'2026-12-07',status:'stale',lastSuccessAt:'2026-12-05T00:00:00Z',events:[{symbol:'OLD'}]};
  assert.equal(mergeCoverage([old],[{date:old.date,events:[],status:'unavailable'}])[0].events.length,1);
  assert.equal(mergeCoverage([old],[{...old,events:[],status:'available'}])[0].events.length,0);
  assert.deepEqual(periodHealth([old],['2026-12-07','2026-12-08']),{missing:1,stale:1,oldest:old.lastSuccessAt});
});
test('empty calendar columns distinguish verified empty snapshots, missing coverage and filtering',()=>{
  const available={status:'available',lastSuccessAt:'2026-12-21T00:00:00Z',events:[]};
  assert.equal(emptyCalendarDayMessage(available),'来源日历暂无财报安排');
  assert.equal(emptyCalendarDayMessage(available,{hasUnfilteredEvents:true}),'当前筛选无匹配公司');
  assert.equal(emptyCalendarDayMessage({...available,status:'stale',errorCode:'TimeoutError'}),'旧快照未收录 · 来源超时');
  assert.equal(emptyCalendarDayMessage({status:'unavailable',errorCode:'TimeoutError',lastSuccessAt:null}),'日程未取得 · 来源超时');
  assert.equal(emptyCalendarDayMessage({status:'unavailable',errorCode:'ValueError',lastSuccessAt:null}),'日程未取得 · 采集失败');
  assert.equal(emptyCalendarDayMessage(undefined),'该日数据尚未取得');
  assert.equal(emptyCalendarDayMessage(undefined,{loading:true}),'正在读取日程…');
});
test('confirmed release overrides estimate; confirmed call cannot confirm a release',()=>{
  const event={symbol:'TEST',date:'2026-12-07',session:'after',confirmation:'estimated'};
  const coverage=[{date:event.date,events:[event],status:'available'}];
  const official={...event,confirmation:'confirmed',eventType:'call',callAt:'2026-12-07T22:00:00Z'};
  const merged=calendarEvents(coverage,[official]);
  assert.equal(merged.length,1);
  assert.equal(merged[0].confirmation,'estimated');
  assert.equal(merged[0].callConfirmation,'confirmed');
  assert.equal(calendarEvents([],[official])[0].session,'unknown');
  assert.equal(calendarEvents(coverage,[{...official,eventType:'release'}])[0].confirmation,'confirmed');
});
test('poster caps per day only, keeps full count and prioritizes followed companies',()=>{
  const events=Array.from({length:12},(_,i)=>({symbol:`TEST${i}`,date:'2026-12-07',marketCap:i}));
  const day=posterDays(events,'2026-12-07',8,new Set(['TEST0']))[0];
  assert.equal(day.events.length,8);assert.equal(day.total,12);assert.equal(day.events[0].symbol,'TEST0');
});

test('earnings summary uses the New York week and exposes stale and missing snapshot days',()=>{
  const snapshot={schemaVersion:1,coverage:[
    {date:'2026-11-02',status:'available',lastSuccessAt:'2026-11-02T00:00:00Z',events:[{symbol:'OLD',date:'2026-11-02'}]},
    {date:'2026-12-07',status:'available',lastSuccessAt:'2026-12-04T23:00:00Z',events:[{symbol:'STALE',date:'2026-12-07'}]},
    {date:'2026-12-08',status:'unavailable',lastSuccessAt:null,events:[{symbol:'UNVERIFIED',date:'2026-12-08'}]},
    {date:'2026-12-09',status:'available',lastSuccessAt:'2026-12-06T00:00:00Z',events:[]},
  ]};
  const official=[{symbol:'OFFICIAL',date:'2026-12-08',confirmation:'confirmed'}];
  const summary=earningsWeekSummary(snapshot,official,new Set(),new Date('2026-12-06T18:00:00Z'));
  assert.deepEqual(summary.days.map(day=>day.date),['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11']);
  assert.deepEqual(summary.days.flatMap(day=>day.events.map(event=>[event.symbol,event.dataStatus])),[['STALE','stale'],['OFFICIAL','official']]);
  assert.deepEqual(summary.health,{missing:3,stale:1,oldest:'2026-12-04T23:00:00Z'});
});
