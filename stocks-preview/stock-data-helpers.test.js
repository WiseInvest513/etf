import test from 'node:test';
import assert from 'node:assert/strict';
import {finite,pct,money,dateKey,dateTime,weekDates,monthDates,sectorChange,relatedHoldings,nextEarningsEvent} from './stock-data-helpers.js';

test('missing financial fields stay missing while true zero remains valid',()=>{
 assert.equal(finite(null),false);assert.equal(finite(''),false);assert.equal(finite(NaN),false);
 assert.equal(pct(null),'—');assert.equal(pct(0),'0.00%');assert.equal(pct(-2.345),'-2.35%');assert.equal(money(null),'—');
});
test('official US conference calls cross into the next Beijing day and respect DST',()=>{
 assert.equal(dateKey('2026-12-17T21:30:00Z','Asia/Shanghai'),'2026-12-18');
 assert.equal(dateTime('2026-12-17T21:30:00Z','Asia/Shanghai'),'12/18 05:30');
 assert.equal(dateTime('2026-12-17T21:30:00Z','America/New_York'),'12/17 16:30');
 assert.equal(dateTime('2026-07-01T20:30:00Z','America/New_York'),'07/01 16:30');
});
test('calendar preserves month boundaries and a Monday-first market week',()=>{
 assert.deepEqual(weekDates('2026-11-25'),['2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27']);
 const days=monthDates('2026-11-25');assert.equal(days.length,42);assert.equal(days[0],'2026-10-26');assert.equal(days.at(-1),'2026-12-06');
});
test('the current calendar day follows New York midnight across month and DST boundaries',()=>{
 assert.equal(dateKey(Date.parse('2026-12-01T04:59:00Z')),'2026-11-30');
 assert.equal(dateKey(Date.parse('2026-12-01T05:00:00Z')),'2026-12-01');
 assert.equal(dateKey(Date.parse('2026-07-01T03:59:00Z')),'2026-06-30');
 assert.equal(dateKey(Date.parse('2026-07-01T04:00:00Z')),'2026-07-01');
});
test('upcoming earnings advance beyond archived dates and prefer confirmed schedules',()=>{
 const events=[{symbol:'MU',date:'2026-11-25'}, {symbol:'MU',date:'2026-12-17',confirmation:'estimated'}, {symbol:'MU',date:'2026-12-17',confirmation:'confirmed'}, {symbol:'MU',date:'2026-12-09',status:'cancelled'}];
 assert.equal(nextEarningsEvent(events,'MU','2026-12-03').confirmation,'confirmed');
 assert.equal(nextEarningsEvent(events,'MU','2026-12-18'),undefined);
 assert.equal(nextEarningsEvent(events,'NVDA','2026-12-03'),undefined);
});
test('sector aggregate never mixes sessions, stale dates or missing quotes',()=>{
 const quote=(changePct,asOf,session='regular')=>({changePct,asOf,session});
 const data={A:quote(3,'2026-11-24T21:00:00Z'),B:quote(70,'2026-11-23T21:00:00Z'),C:quote(-3,'2026-11-24T21:00:00Z'),D:quote(60,'2026-11-24T22:00:00Z','post'),E:quote(null,'2026-11-24T21:00:00Z')};
 assert.deepEqual(sectorChange(Object.keys(data),data),{value:0,count:2,total:5,date:'2026-11-24'});
 assert.equal(sectorChange(['MISSING'],{}).value,null);
});
test('fund reverse lookup preserves disclosed weights and dates, not current quote changes',()=>{
 const funds=[{code:'A',holdings_date:'2026-06-30',holdings:[{symbol:'MU',weight:8.5,change:-99}]},{code:'B',holdings_date:'2026-03-31',holdings:[{symbol:'MU',weight:2}]},{code:'C',holdings:[{symbol:'MU',weight:null}]},{code:'D',holdings:[{symbol:'NVDA',weight:10}]}];
 const rows=relatedHoldings(funds,'MU');assert.deepEqual(rows.map(r=>[r.code,r.weight,r.reportDate]),[['A',8.5,'2026-06-30'],['B',2,'2026-03-31']]);
});
