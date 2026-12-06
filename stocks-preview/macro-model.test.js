import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultMacroWeek,macroReleaseTime,macroTimestamp,macroWeek,releaseDay,filterMacroReleases,releaseStatus} from './macro-model.js';

test('week choices follow Monday in selected timezone and handle year boundaries',()=>{
 assert.deepEqual(macroWeek(Date.parse('2026-12-06T20:00:00Z'),0,'Asia/Shanghai'),{from:'2026-12-07',to:'2026-12-13'});
 assert.deepEqual(macroWeek(Date.parse('2026-12-06T20:00:00Z'),0,'America/New_York'),{from:'2026-11-30',to:'2026-12-06'});
 assert.deepEqual(macroWeek(Date.parse('2026-12-31T12:00:00Z'),1),{from:'2027-01-04',to:'2027-01-10'});
});
test('FOMC crosses into Beijing next day without shifting date-only events',()=>{
 assert.equal(releaseDay({date:'2026-12-09',at:'2026-12-09T19:00:00Z'}),'2026-12-10');
 assert.equal(releaseDay({date:'2026-12-09'}),'2026-12-09');
});
test('formatting preserves the selected release timezone and the source date of date-only records',()=>{
 const release={date:'2026-12-09',at:'2026-12-09T19:00:00Z'};
 assert.equal(macroReleaseTime(release,'Asia/Shanghai'),'2026-12-10 03:00 北京');
 assert.equal(macroReleaseTime(release,'America/New_York'),'2026-12-09 14:00 美东');
 assert.equal(macroTimestamp('2026-07-01T04:00:00Z','America/New_York'),'2026-07-01 00:00 美东');
 assert.equal(macroReleaseTime({date:'2026-12-09'},'Asia/Shanghai'),'2026-12-09 美东 · 时刻待定');
 assert.equal(macroReleaseTime({date:'2026-12-09',endDate:'2026-12-10'},'Asia/Shanghai'),'2026-12-09 至 2026-12-10 美东 · 时刻待定');
});
test('default week follows the selected zone when midnight or a weekend crosses a week boundary',()=>{
 const now=Date.parse('2026-12-06T20:00:00Z');
 assert.equal(defaultMacroWeek(now,'Asia/Shanghai'),'本周');
 assert.equal(defaultMacroWeek(now,'America/New_York'),'下周');
});
test('calendar sorts displayed dates before times and leaves time-unknown items last within each date',()=>{
 const dateOnly={title:'Date only',date:'2026-12-09'};
 const sameDay={title:'Morning',date:'2026-12-09',at:'2026-12-09T13:30:00Z'};
 const nextBeijingDay={title:'FOMC',date:'2026-12-09',at:'2026-12-09T19:00:00Z'};
 const items=filterMacroReleases([dateOnly,nextBeijingDay,sameDay],{now:Date.parse('2026-12-09T00:00:00Z')});
 assert.deepEqual(items,[sameDay,dateOnly,nextBeijingDay]);
});
test('group, priority and next-week filter select real records',()=>{
 const rows=[{title:'CPI',date:'2026-12-10',category:'通胀',priority:1},{title:'Claims',date:'2026-12-10',category:'就业',priority:2}];
 const now=Date.parse('2026-12-06T01:00:00Z');
 assert.deepEqual(filterMacroReleases(rows,{now,offset:1,group:'通胀',priority:'1'}),[rows[0]]);
 assert.equal(filterMacroReleases(rows,{now}).length,0);
});
test('passing scheduled time is never proof of published numeric result',()=>{
 assert.equal(releaseStatus({at:'2026-12-04T13:30:00Z'},Date.parse('2026-12-06')),'待补结果');
 assert.equal(releaseStatus({actual:{value:0}},Date.now()),'已公布');
 assert.equal(releaseStatus({basis_status:'ambiguous'},Date.now()),'口径待核对');
});
test('date-only events remain pending through the end of the source day in New York',()=>{
 const release={date:'2026-12-09'};
 assert.equal(releaseStatus(release,Date.parse('2026-12-10T04:59:00Z')),'待公布');
 assert.equal(releaseStatus(release,Date.parse('2026-12-10T05:00:00Z')),'待补结果');
 assert.equal(releaseStatus({...release,endDate:'2026-12-10'},Date.parse('2026-12-10T05:00:00Z')),'待公布');
});
