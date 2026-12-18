import test from 'node:test';
import assert from 'node:assert/strict';
import { performanceSummary, historySeries, historyScale } from './ipo-history-model.js';

const now = new Date('2026-11-30T00:00:00Z');
const cn = (gain, fields = {}) => ({
  listingDate:'2026-10-01', market:'cn', status:'listed', firstDayGain:gain, ...fields,
});

test('only confirmed listings with known closing performance enter win rates', () => {
  const records = [cn(-20), cn(0), cn(5), cn(45), cn(null,{firstDayOpenPremium:100}), cn('18'), cn(NaN),
    cn(100,{listingDate:'2026-12-01'}),cn(100,{listingDate:'2026-02-30'}),cn(100,{status:'upcoming'}),
    cn(100,{status:'priced',market:'us'})];
  assert.deepEqual(performanceSummary(records, now), {
    listed: 7, count: 4, wins: 2, losses: 1, flat: 1, winRate: 50, mean: 7.5, median: 2.5,
  });
  assert.deepEqual(performanceSummary([cn(null)], now), {
    listed: 1, count: 0, wins: 0, losses: 0, flat: 0, winRate: null, mean: null, median: null,
  });
});

test('Hong Kong first-day data requires an exact day and a source', () => {
  const hk = cn(-2.1,{market:'hk',firstDayAsOf:'2026-10-01',firstDaySourceUrl:'https://example.com/1'});
  const result = performanceSummary([hk,{...hk, firstDayAsOf:'2026-10-02'},{...hk, firstDaySourceUrl:null}], now);
  assert.equal(result.listed, 3);
  assert.equal(result.count, 1);
  assert.equal(result.winRate, 0);
  assert.equal(result.median, -2.1);
});

test('trend sorts by listing date, keeps missing months blank, and weights each issue once', () => {
  const latest = cn(40, {symbol:'100001'});
  const prior = cn(-10, {listingDate:'2026-08-21'});
  const other = cn(0, {symbol:'100002'});
  const records = [latest, prior, other, cn(null, {listingDate:'2026-09-21'})];
  const {summary, coverage, monthly, issues, best} = historySeries(records,now);
  assert.equal(coverage.get('cn'), 3);
  assert.equal(best.record, latest);
  assert.deepEqual(issues.map(point => point.gain),[-10,40,0]);
  assert.deepEqual(monthly.map(month => month.mean),[-10,20]);
  assert.equal(monthly[1].winRate,50);
  assert.equal(monthly[1].index - monthly[0].index,2);
  assert.equal(summary.mean,10);
  assert.equal(summary.median,0);
  assert.equal(records[0],latest);
});

test('percentage axis always covers the actual range and has a zero baseline', () => {
  for (const values of [[0],[-3.1],[-10,0,9],[0.11,0.45],[3,1917.9]]) {
    const {min,max,ticks} = historyScale(values.map(gain=>({gain})), 'gain');
    assert.ok(ticks.includes(0));
    assert.ok(max>min);
    assert.ok(values.every(value=>value>=min && value<=max));
  }
  assert.equal(historyScale([], 'winRate').max,100);
});
