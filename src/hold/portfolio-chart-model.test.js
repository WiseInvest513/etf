import assert from 'node:assert/strict';
import test from 'node:test';
import {stats} from './holdings-model.js';
import {portfolioChartModel, ringSegments} from './portfolio-chart-model.js';

const report = (values, confidential = false) => ({
  confidential,
  holdings:values.map(([key,value]) => ({key, name:key, cusip:key, shares:value, value})),
});
const chart = (now, prior) => {
  const summary = stats(now, prior);
  return portfolioChartModel(summary.rows, summary);
};

test('the two top tens retain exits, entries and the old top that now ranks eleventh', () => {
  const common = Array.from({length:8}, (_,i) => ['C' + i, 95-i]);
  const now = report([['first',100], ...common, ['next',23], ['prior',20], ['tail',10]]);
  const prior = report([['prior',200], ...common, ['exit',25], ['tail',4]]);
  const {slices, positions} = chart(now, prior);
  assert.equal(positions.length,12);
  assert.equal(positions.at(-1).state,'exit');
  assert.equal(positions.find(row => row.key === 'prior').value,20);
  assert.equal(slices.at(-1).value,10);
  assert.equal(slices.at(-1).priorValue,4);
  assert.equal(new Set(slices.map(row => row.color)).size,slices.length);
  for (const field of ['weight','priorWeight']) {
    assert.ok(Math.abs(slices.reduce((sum,row) => sum+row[field],0) - 100) < 1e-8);
  }
});

test('missing reports remain unknown, and a one-stock portfolio renders a full circle', () => {
  const {slices} = chart(report([['only',31]]), null);
  assert.equal(slices[0].priorWeight,null);
  assert.equal(slices[0].weightChange,null);
  assert.equal(slices[0].state,'unknown');
  assert.deepEqual(ringSegments(slices,'priorWeight'),[]);
  assert.equal(ringSegments(slices,'weight')[0].length,100);
  assert.deepEqual(chart(null,null).slices,[]);
});

test('confidential omissions are displayed as undisclosed rather than zero', () => {
  const {positions} = chart(report([['a',11]], true),report([['b',13]], true));
  assert.equal(positions[0].state,'disclosed');
  assert.equal(positions[0].priorWeight,null);
  assert.equal(positions[0].priorShares,null);
  assert.equal(positions[1].state,'omitted');
  assert.equal(positions[1].weight,null);
  assert.equal(positions[1].shares,null);
  assert.ok(positions.every(row => row.weightChange == null));
});
