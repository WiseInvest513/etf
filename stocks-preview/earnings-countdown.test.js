import test from 'node:test';
import assert from 'node:assert/strict';
import {earningsCountdown} from './earnings-countdown.js';

const now = Date.parse('2026-11-25T15:00:00Z');
const release = {date:'2026-12-09', session:'after', confirmation:'confirmed', callAt:'2026-12-09T22:00:00Z'};
const countdown = (event, time = now) => earningsCountdown(event, time);

test('date-only release counts market calendar days and does not borrow call time', () => {
  const state = countdown(release);
  assert.equal(state.label, '还有 14 天');
  assert.equal(state.dateTime, '2026-12-09');
  assert.equal(state.target, '财报发布');
  assert.equal(countdown(release, Date.parse('2026-12-09T23:00:00Z')).label, '今日盘后');
});
test('dates roll over at New York midnight, not Beijing midnight', () => {
  assert.equal(countdown(release, Date.parse('2026-11-25T04:59:00Z')).label, '还有 15 天');
  assert.equal(countdown(release, Date.parse('2026-11-25T05:00:00Z')).label, '还有 14 天');
});
test('calendar-day distance stays correct across DST', () => {
  const event = {date:'2026-03-09', confirmation:'confirmed'};
  assert.equal(countdown(event, Date.parse('2026-03-08T05:30:00Z')).label, '还有 1 天');
});
test('call countdown uses call timestamp and explicitly identifies the event', () => {
  const state = countdown({...release, eventType:'call'}, Date.parse('2026-12-09T20:35:00Z'));
  assert.equal(state.label, '还有 1 小时 25 分钟');
  assert.equal(state.target, '电话会议');
  assert.equal(state.schedule, '2026-12-09 17:00 美东');
});
test('exact releases can use minutes, but never imply publication when time elapses', () => {
  const event = {...release, releaseAt:'2026-12-09T21:05:00Z'};
  assert.equal(countdown(event, Date.parse('2026-12-09T21:04:30Z')).label, '还有 1 分钟');
  assert.equal(countdown(event, Date.parse('2026-12-09T21:05:00Z')).label, '待确认发布');
  assert.equal(countdown(event, Date.parse('2026-12-10T12:00:00Z')).active, false);
});
test('elapsed date-only and call schedules are not automatically completed', () => {
  const later = Date.parse('2026-12-10T12:00:00Z');
  assert.equal(countdown(release, later).label, '日程已过 · 待核实');
  assert.equal(countdown({...release, eventType:'call'}, later).label, '待确认会议状态');
});
test('estimated schedules stay explicitly estimated', () => {
  const event = {...release, confirmation:'estimated'};
  assert.equal(countdown(event).label, '预计还有 14 天');
  assert.equal(countdown(event).confirmation, '日历估计');
});
test('missing or impossible dates never produce a countdown', () => {
  for (const date of [undefined, '', '2026-02-30', 'not a date']) {
    assert.equal(countdown({date}).label, '日期待核实');
    assert.equal(countdown({date}).active, false);
  }
});
test('timezone-less and invalid exact timestamps degrade to date precision', () => {
  for (const releaseAt of ['2026-12-09T16:00:00', '2026-02-30T21:00:00Z', 'bad timestamp']) {
    assert.equal(countdown({...release, releaseAt}).dateTime, '2026-12-09');
  }
});
test('explicit status overrides an otherwise future countdown', () => {
  assert.equal(countdown({...release, status:'published'}).label, '已发布');
  assert.equal(countdown({...release, status:'cancelled'}).label, '已取消');
  assert.equal(countdown({...release, status:'postponed'}).label, '已延期');
  assert.equal(countdown({...release, eventType:'call', status:'completed'}).label, '会议已结束');
});
test('publishing a report does not imply its separate call is complete', () => {
  assert.equal(countdown({...release, eventType:'call', status:'published'}).label, '还有 14 天');
});
test('normalized event records honor their own subtype and timestamp', () => {
  const event = {date:'2026-12-09', subtype:'call', at:'2026-12-09T22:00:00Z', confirmation:'confirmed'};
  assert.equal(countdown(event).target, '电话会议');
  assert.equal(countdown(event).dateTime, '2026-12-09T22:00:00.000Z');
});
