import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeEarningsEvents,eventDate,eventTime,filterEvents,quoteBreadth} from './event-helpers.js';
test('official records replace estimates, with release and conference call kept distinct',()=>{
 const estimate={symbol:'ABC',date:'2026-12-09',confirmation:'estimated'};
 const official={...estimate,confirmation:'confirmed',session:'after',callAt:'2026-12-09T22:00:00Z'};
 const events=mergeEarningsEvents([estimate,official,estimate]);
 assert.equal(events.length,2);assert.equal(events[0].at,null);assert.equal(events[1].at,official.callAt);
 assert.ok(events.every(e=>e.confirmation==='confirmed'));assert.notEqual(events[0].id,events[1].id);
 assert.equal(mergeEarningsEvents([{...official,eventType:'call'}]).length,1);
});
test('precise times cross Beijing date correctly; unknown dates stay in their declared market zone',()=>{
 const call={date:'2026-12-17',at:'2026-12-17T21:30:00Z'};
 assert.equal(eventDate(call,'Asia/Shanghai'),'2026-12-18');assert.match(eventTime(call),/12\/18 05:30 北京/);
 assert.match(eventTime({date:'2026-12-17',session:'after'}),/12-17 美东 · 盘后/);
 assert.match(eventTime({date:'2026-12-08',endDate:'2026-12-09'}),/12-08 — 12-09 美东/);
});
test('range filtering includes overlapping multi-day meetings, confirmation and linked Chinese company search',()=>{
 const meeting={id:'fed',date:'2026-12-08',endDate:'2026-12-09',title:'FOMC',kind:'fed',confirmation:'confirmed'};
 const company={id:'mu',date:'2026-12-09',title:'MU 财报',kind:'earnings',confirmation:'estimated',symbols:['MU'],searchText:'美光科技'};
 assert.equal(filterEvents([meeting,company],{from:'2026-12-09',to:'2026-12-09',confirmed:true})[0].id,'fed');
 assert.equal(filterEvents([meeting,company],{query:'美光',kind:'earnings'}).length,1);
 assert.equal(filterEvents([meeting,company],{from:'2026-12-10'}).length,0);
});
test('closing breadth only includes same-day regular-session valid quotes, preserving zero',()=>{
 const q={session:'regular',asOf:'2026-11-24T21:00:00Z'};
 const r=quoteBreadth([{...q,changePct:1},{...q,changePct:-2},{...q,changePct:0},{...q,changePct:null},{...q,asOf:'2026-11-23T21:00:00Z',changePct:40},{...q,session:'after',changePct:20}]);
 assert.deepEqual(r,{date:'2026-11-24',total:6,count:3,up:1,down:1,flat:1,median:0});
 assert.equal(quoteBreadth([]).median,null);
});
