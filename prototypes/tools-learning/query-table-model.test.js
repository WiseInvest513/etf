import test from 'node:test';
import assert from 'node:assert/strict';
import { querySnapshotState, sortQueryRows } from './query-table-model.js';

test('snapshot filters use known historical states and keep unavailable data unconfirmed', () => {
  const row={subscription_status:'limited',subscription_as_of:'2026-11-24',subscription_snapshot_status:'stale',daily_limit:'10元'};
  assert.equal(querySnapshotState(row,'quota'),'limited');
  assert.equal(querySnapshotState({...row,subscription_snapshot_status:'unavailable'},'quota'),'unknown');
  assert.equal(querySnapshotState({...row,subscription_as_of:null},'quota'),'unknown');
  assert.equal(querySnapshotState({premium:0,premium_snapshot_status:'stale'},'premium'),'par');
  assert.equal(querySnapshotState({premium:-1,premium_snapshot_status:'stale'},'premium'),'discount');
  assert.equal(querySnapshotState({premium:12,premium_snapshot_status:'unavailable'},'premium'),'unknown');
});

test('sorting keeps unavailable values last, preserves zero and does not mutate the snapshot', () => {
  const rows=[{code:'03',premium:12,premium_snapshot_status:'unavailable'}, {code:'02',premium:0,premium_snapshot_status:'stale'}, {code:'01',premium:-1,premium_snapshot_status:'stale'}];
  assert.deepEqual(sortQueryRows(rows,'premium','asc').map(row=>row.code),['01','02','03']);
  assert.deepEqual(sortQueryRows(rows,'premium','desc').map(row=>row.code),['02','01','03']);
  assert.deepEqual(rows.map(row=>row.code),['03','02','01']);
  const limits=[{code:'a',daily_limit_cny:null},{code:'b',daily_limit_cny:0},{code:'c',daily_limit_cny:10}];
  assert.deepEqual(sortQueryRows(limits,'daily_limit','desc').map(row=>row.code),['c','b','a']);
});
