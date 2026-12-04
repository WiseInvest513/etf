import test from 'node:test';
import assert from 'node:assert/strict';
import { qdiiExportNotes, exportTime } from './qdii-export-model.js';
test('historical export names actual market and snapshot times, independently of export day',()=>{
  const notes=qdiiExportNotes({status:'stale',marketAsOf:'2026-08-24T17:23:18Z',updatedAt:'2026-08-24T17:23:26Z'},[{scale_as_of:'2026-09-30',nav_date:'2026-11-23',holdings_date:'2026-06-30'}]).join('\n');
  assert.match(notes,/历史行情快照/);assert.match(notes,/2026\/08\/25 01:23/);assert.match(notes,/2026-09-30/);assert.match(notes,/2026-11-23/);assert.match(notes,/2026-06-30/);
});
test('missing and invalid observation times never turn into the current date',()=>{
  assert.equal(exportTime(null),'时点待确认');assert.equal(exportTime('invalid'),'时点待确认');
  assert.match(qdiiExportNotes({status:'partial'},[]).join('\n'),/部分估值待确认.*时点待确认/);
});
