import test from 'node:test';
import assert from 'node:assert/strict';
import {earningsUniverse,filterCalendarEvents,calendarEvents,initialCalendarDate,mergeCoverage,applyCalendarBackup,periodHealth,posterDays,earningsWeekSummary,emptyCalendarDayMessage,unmatchedCalendarCompany} from './earnings-calendar-model.js';

import {STOCK_COMPANIES} from './company-catalog.js';
import {stockViewHref} from './stock-routing.js';

test('missing schedules link only a unique exact company to its existing earnings tab',()=>{
  const state={loading:false,events:[]};
  const lookup=(query,companies=STOCK_COMPANIES)=>unmatchedCalendarCompany(query,companies,state);
  for(const [query,symbol] of [[' mu ','MU'],['英伟达','NVDA'],['美光科技','MU']]){
    assert.equal(lookup(query).symbol,symbol);
    assert.equal(stockViewHref('companies',{symbol,tab:'earnings'}),'/stocks/companies/'+symbol+'?tab=earnings');
  }
  for(const query of ['',' ','英伟','MU?tab=overview','NOT-A-SYMBOL'])assert.equal(lookup(query),null);
  assert.equal(lookup('MU',[{name:'MU',symbol:'AAA'},{symbol:'MU'}]),null);
  assert.equal(lookup('重名',[{symbol:'AAA',name:'重名'},{symbol:'BBB',name:'重名'}]),null);
  assert.equal(unmatchedCalendarCompany('MU',STOCK_COMPANIES,{loading:true,events:[]}),null);
  assert.equal(unmatchedCalendarCompany('MU',STOCK_COMPANIES,{loading:false,events:[{symbol:'MU'}]}),null);
});

test('only the exact 美光 alias can offer MU when its schedule is missing and the identity is unique',()=>{
  const lookup=(query,companies=STOCK_COMPANIES,events=[],loading=false)=>
    unmatchedCalendarCompany(query,companies,{events,loading});
  const fuzzy=[{symbol:'OTHER',name:'美光设备'}];
  assert.equal(lookup(' 美光 ',STOCK_COMPANIES,fuzzy).symbol,'MU');
  assert.deepEqual(fuzzy,[{symbol:'OTHER',name:'美光设备'}]);
  assert.equal(lookup('美光',[...STOCK_COMPANIES,{symbol:'OTHER',name:'美光'}]),null);
  assert.equal(lookup('美光',[]),null);
  assert.equal(lookup('美光',STOCK_COMPANIES,[{symbol:'MU'}]),null);
  assert.equal(lookup('美光',STOCK_COMPANIES,[],true),null);
  for(const term of ['美','美光科','美光财报','英伟'])assert.equal(lookup(term),null);
});

test('a fuzzy name hit keeps its calendar row without obscuring an exact company lookup',()=>{
  const community={symbol:'UCB',name:'United Community Banks'};
  const events=filterCalendarEvents([community],{query:'MU'});
  assert.deepEqual(events,[community]);
  assert.equal(unmatchedCalendarCompany('MU',STOCK_COMPANIES,{loading:false,events}).symbol,'MU');
  assert.deepEqual(events,[community]);
  assert.equal(unmatchedCalendarCompany('美光科技',STOCK_COMPANIES,{loading:false,events:[community,{symbol:'MU'}]}),null);
});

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
  assert.deepEqual(periodHealth([old],['2026-12-07','2026-12-08']),{missing:1,stale:1,fallback:0,bundled:0,oldest:old.lastSuccessAt});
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
  assert.deepEqual(summary.health,{missing:3,stale:1,fallback:0,bundled:0,oldest:'2026-12-04T23:00:00Z'});
});


test('fallback retains direct source metadata and yields to recovered Nasdaq observations',()=>{
  const now=Date.parse('2026-12-20T12:00:00Z'), date='2026-12-23', friday='2026-12-25';
  const observed='2026-12-20T11:00:00Z', checkedAt='2026-12-20T11:43:00Z';
  const event={symbol:'EX',date,confirmation:'estimated'};
  const backup={coverage:[{date,isFallback:true,lastSuccessAt:observed,events:[event]},
    {date:friday,isFallback:true,lastSuccessAt:observed,note:'转引快照暂无安排',events:[]}]};
  const failure={date,status:'unavailable',checkedAt,lastSuccessAt:null,errorCode:'TimeoutError',events:[]};
  const merged=applyCalendarBackup([failure],backup,now);
  assert.equal(merged[0].lastSuccessAt,null);
  assert.equal(merged[0].status,'unavailable');
  assert.equal(merged[0].checkedAt,checkedAt);
  assert.equal(merged[0].fallbackAsOf,observed);
  assert.equal(emptyCalendarDayMessage(merged[1]),'转引快照暂无安排');
  assert.deepEqual(periodHealth(merged,[date,friday]),{missing:0,stale:0,fallback:2,bundled:0,oldest:observed});
  assert.deepEqual(applyCalendarBackup(merged,backup,now),merged);
  assert.equal(calendarEvents(merged)[0].checkedAt,observed);
  assert.equal(calendarEvents(merged,[{...event,confirmation:'confirmed',eventType:'release'}])[0].isFallback,false);
  assert.equal(mergeCoverage(merged,[failure],now)[0].events.length,1);
  const recovered={...failure,lastSuccessAt:checkedAt,status:'available'};
  assert.deepEqual(mergeCoverage(merged,[recovered],now)[0],recovered);
  assert.deepEqual(applyCalendarBackup([],backup,Date.parse('2027-01-30T12:00:00Z')),[]);
  assert.deepEqual(applyCalendarBackup([],backup,Date.parse('2026-12-20T10:00:00Z')),[]);
});

test('the latest verified direct date survives older cloud data and a blank relay, then yields to a newer empty list',()=>{
  const date='2026-12-29',at='2026-12-27T05:27:28Z',later='2026-12-27T08:15:00Z';
  const event={date,symbol:'EX',session:'unknown'};
  const saved={date,status:'available',checkedAt:at,lastSuccessAt:at,isBundled:true,events:[event]};
  const old={date,status:'stale',lastSuccessAt:'2026-12-16T20:15:00Z',events:[]};
  const now=Date.parse(later);
  assert.deepEqual(mergeCoverage([saved],[old],now),[saved]);
  const [failed]=mergeCoverage([saved],[{...old,checkedAt:later,errorCode:'TimeoutError'}],now);
  assert.equal(failed.status,'stale');
  assert.equal(failed.checkedAt,later);
  assert.equal(failed.lastSuccessAt,at);
  assert.equal(periodHealth([failed],[date]).bundled,1);
  const relay={...old,isFallback:true,status:'available',lastSuccessAt:later};
  assert.deepEqual(applyCalendarBackup([failed],{coverage:[relay]},now),[failed]);
  const good={date,status:'available',lastSuccessAt:later,checkedAt:later,events:[]};
  assert.deepEqual(mergeCoverage([failed],[good],now),[good]);
  assert.equal(emptyCalendarDayMessage(good),'来源日历暂无财报安排');
});

test('a missing list on New Year’s Day does not confirm an empty day',()=>{
  const missing={date:'2027-01-01',status:'unavailable',lastSuccessAt:null,events:[],errorCode:'MissingCalendarRows'};
  assert.match(emptyCalendarDayMessage(missing),/未提供名单/);
  const holiday={...missing,marketHoliday:'元旦休市'};
  assert.equal(emptyCalendarDayMessage(holiday),'元旦休市 · 财报日程未确认');
  assert.equal(periodHealth([holiday],[holiday.date]).missing,1);
  assert.equal(emptyCalendarDayMessage(holiday,{hasUnfilteredEvents:true}),'当前筛选无匹配公司');
});
