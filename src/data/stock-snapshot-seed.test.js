import test from 'node:test';
import assert from 'node:assert/strict';
import {readStockSnapshotSeed, settlePublicSnapshot, PUBLIC_STOCK_SNAPSHOT_PATHS, STOCK_SNAPSHOT_SEED_ID} from './stock-snapshot-seed.js';

const [macroPath, calendarPath, resultsPath] = PUBLIC_STOCK_SNAPSHOT_PATHS;
const observed = '2026-12-16T12:00:00Z';
const day = '2026-12-16';
const now = Date.parse('2026-12-17T12:00:00Z');
const late = Date.parse('2026-12-20T12:00:00Z');
const macro = {status:'available', schema_version:2, last_checked_at:observed,
  updated_at:observed, collection_status:'checked', data:{metrics:{}, releases:[{id:'cpi', date:day}]}};
const calendar = {status:'available',data:{updatedAt:observed, coverage:[
  {date:day,status:'available',lastSuccessAt:observed,events:[{symbol:'MU',date:day}]},
  {date:'2026-12-17', status:'available',lastSuccessAt:observed,events:[]},
  {date:'2026-12-18',status:'unavailable',lastSuccessAt:null,events:[]},
]}};
const results = {status:'available',data:{companies:[{symbol:'MU',status:'available',lastSuccessAt:observed,reports:[{released:day}]}]}};

const doc = (value,type='application/json') => ({getElementById:id=>id===STOCK_SNAPSHOT_SEED_ID ? {type,textContent:value} : null});
const validDocument=()=>doc(JSON.stringify({[macroPath]:macro,[calendarPath]:calendar,[resultsPath]:results}));

test('read only the declared JSON seed for known public stocks routes',()=>{
  assert.deepEqual(readStockSnapshotSeed(macroPath,validDocument(),now),macro);
  assert.deepEqual(readStockSnapshotSeed(calendarPath,validDocument(),now),calendar);
  assert.deepEqual(readStockSnapshotSeed(resultsPath,validDocument(),now),results);
  assert.equal(readStockSnapshotSeed('/api/cron/macro',validDocument(),now),null);
  assert.equal(readStockSnapshotSeed(calendarPath+'?private=true',validDocument(),now),null);
  assert.equal(readStockSnapshotSeed(macroPath,doc('{'),now),null);
  assert.equal(readStockSnapshotSeed(macroPath,doc(JSON.stringify({[macroPath]:macro}),'text/javascript'),now),null);
  assert.equal(readStockSnapshotSeed(macroPath,doc(JSON.stringify({[macroPath]:{status:'unavailable',data:{metrics:{},releases:[]}}})),now),null);
  assert.equal(readStockSnapshotSeed(resultsPath,doc('{}'),now),null);
});

test('the saved page ages against original timestamps and keeps the original rows',()=>{
  const oldMacro=readStockSnapshotSeed(macroPath,validDocument(),late);
  assert.equal(oldMacro.collection_status,'stale');
  assert.equal(oldMacro.last_checked_at,observed);
  assert.deepEqual(oldMacro.data,macro.data);
  const oldCalendar=readStockSnapshotSeed(calendarPath,validDocument(),late);
  assert.equal(oldCalendar.status,'stale');
  assert.deepEqual(oldCalendar.data.coverage.map(row=>row.status),['stale','stale','unavailable']);
  assert.deepEqual(oldCalendar.data.coverage.map(row=>row.events),calendar.data.coverage.map(row=>row.events));
  const oldResults=readStockSnapshotSeed(resultsPath,validDocument(),late);
  assert.equal(oldResults.data.companies[0].status,'stale');
  assert.deepEqual(oldResults.data.companies[0].reports,results.data.companies[0].reports);
});

test('a blocked, unavailable, or regressed response preserves dated evidence',()=>{
  const seed=readStockSnapshotSeed(calendarPath,validDocument(),now);
  assert.deepEqual(settlePublicSnapshot(calendarPath,seed,null,'blocked',now),{value:seed,error:'blocked'});
  const empty={status:'unavailable',data:{coverage:[],updatedAt:null}};
  const older={status:'stale',data:{coverage:[{date:day,status:'stale',events:[],lastSuccessAt:'2026-12-15T12:00:00Z'}]}};
  for(const response of [empty,older]){
    const failed=settlePublicSnapshot(calendarPath,seed,response,null,late);
    assert.equal(failed.error,'快照待更新');
    assert.equal(failed.value.data.coverage[0].status,'stale');
    assert.equal(failed.value.data.coverage[0].lastSuccessAt,observed);
    assert.deepEqual(failed.value.data.coverage[0].events,calendar.data.coverage[0].events);
  }
  const newer={status:'available',data:{coverage:[{date:day,status:'available',events:[],lastSuccessAt:'2026-12-17T12:00:00Z'}]}};
  const updated=settlePublicSnapshot(calendarPath,seed,newer,null,now);
  assert.equal(updated.value.data.coverage[0].lastSuccessAt,newer.data.coverage[0].lastSuccessAt);
  assert.deepEqual(updated.value.data.coverage[0].events,[]);
  assert.equal(updated.value.data.coverage[1].status,'stale');
  assert.deepEqual(settlePublicSnapshot(calendarPath,null,empty,null,now),{value:empty,error:null});
  assert.deepEqual(settlePublicSnapshot('/api/daily-board',{data:[1]},{data:[]},null,now),{value:{data:[]},error:null});
  assert.deepEqual(settlePublicSnapshot('/api/daily-board',{data:[1]},null,'blocked',now),{value:{data:[1]},error:'blocked'});
});

test('a newer partial calendar retains failed dates, but an actual empty observation replaces old events',()=>{
  const seed=readStockSnapshotSeed(calendarPath,validDocument(),now);
  const newTime='2026-12-17T12:00:00Z';
  const checked='2026-12-17T12:10:00Z';
  const partial={status:'available',data:{coverage:[
    {date:day,status:'unavailable',lastSuccessAt:null,events:[],checkedAt:checked,errorCode:'TimeoutError'},
    {date:'2026-12-17',status:'available',lastSuccessAt:newTime,checkedAt:checked,events:[{symbol:'ORCL',date:'2026-12-17'}]},
  ]}};
  const reconciled=settlePublicSnapshot(calendarPath,seed,partial,null,now);
  assert.equal(reconciled.error,'快照待更新');
  assert.equal(reconciled.value.data.coverage[0].lastSuccessAt,observed);
  assert.equal(reconciled.value.data.coverage[0].checkedAt,checked);
  assert.equal(reconciled.value.data.coverage[0].errorCode,'TimeoutError');
  assert.equal(reconciled.value.data.coverage[0].status,'stale');
  assert.deepEqual(reconciled.value.data.coverage[0].events,calendar.data.coverage[0].events);
  assert.deepEqual(reconciled.value.data.coverage[1],partial.data.coverage[1]);
  const complete={status:'available',data:{coverage:[{date:day,status:'available',lastSuccessAt:newTime,events:[]},partial.data.coverage[1]]}};
  assert.deepEqual(settlePublicSnapshot(calendarPath,reconciled.value,complete,null,now),{value:complete,error:null});
});

test('a later macro collection check does not supersede newer material contents',()=>{
  const recentCheck={...macro,last_checked_at:'2026-12-17T12:00:00Z',updated_at:'2026-12-15T12:00:00Z'};
  const kept=settlePublicSnapshot(macroPath,macro,recentCheck,null,now);
  assert.equal(kept.error,'快照待更新');
  assert.deepEqual(kept.value,macro);
  const newer={...recentCheck,updated_at:recentCheck.last_checked_at};
  assert.deepEqual(settlePublicSnapshot(macroPath,macro,newer,null,now),{value:newer,error:null});
});


test('fallback observations preserve unavailable primary state and yield to an actual empty result',()=>{
  const backupAt='2026-12-17T12:00:00Z';
  const row={date:day,status:'unavailable',lastSuccessAt:null,isFallback:true,fallbackAsOf:backupAt,events:[{symbol:'MU',date:day}]};
  const fallback={status:'unavailable',data:{updatedAt:null,coverage:[row],fallbackDates:[day],fallbackUpdatedAt:backupAt}};
  const seed=readStockSnapshotSeed(calendarPath,doc(JSON.stringify({[calendarPath]:fallback})),now);
  assert.deepEqual(seed,fallback);
  const stale={status:'stale',data:{updatedAt:'2026-12-15T12:00:00Z',coverage:[{date:day,status:'stale',lastSuccessAt:'2026-12-15T12:00:00Z',events:[]}]}};
  const retained=settlePublicSnapshot(calendarPath,seed,stale,null,now).value;
  assert.equal(retained.data.coverage[0].isFallback,true);
  assert.equal(retained.data.updatedAt,stale.data.updatedAt);
  const recovered={status:'available',data:{updatedAt:backupAt,coverage:[{date:day,status:'available',lastSuccessAt:backupAt,events:[]}]}};
  assert.deepEqual(settlePublicSnapshot(calendarPath,retained,recovered,null,now),{value:recovered,error:null});
});

test('a recent HTML bundle yields to a newer direct Nasdaq standby, live primary still wins',()=>{
  const seed=structuredClone(calendar);
  const old=seed.data.coverage[0];
  old.isBundled=true;
  const at='2026-12-17T11:58:00Z';
  const backup={date:day,status:'stale',isFallback:true,isStandby:true,fallbackAsOf:at,
    checkedAt:at,events:[{symbol:'LEU',date:day}]};
  const incoming={status:'stale',data:{coverage:[backup]}};
  const merged=()=>settlePublicSnapshot(calendarPath,seed,incoming,null,now).value.data.coverage[0];
  assert.equal(merged().events[0].symbol,'LEU');
  assert.equal(merged().fallbackAsOf,at);
  assert.equal(merged().lastSuccessAt,observed);
  backup.isStandby=false;
  assert.deepEqual(merged(),old);
  backup.isStandby=true;
  old.isBundled=false;
  assert.deepEqual(merged(),old);
});
