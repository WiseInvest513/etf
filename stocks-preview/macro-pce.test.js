import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarWithOfficialDates, nextPce, pceHistory, pceTicks, pceValue} from './macro-pce.js';
import {MACRO_SEO} from '../src/seo/seo-content.js';
import {platformFallback} from '../src/seo/platform-prerender.js';

const now = new Date('2026-12-29T11:45:00Z');
const before = new Date('2026-12-28T23:00:00Z');
const rows = pceHistory(null, now).rows;
const series = (id,field,history=rows)=>({
  id, method:id.endsWith('_MOM')?'mom':'yoy', unit:'%', frequency:'Monthly', vintage:'latest_revised',
  fetched_at:'2026-12-24T12:00:00Z', history:history.map(r=>({period:r.period,value:r[field]})),
  period:history.at(-1).period, value:history.at(-1)[field],
});
const from = (...readings)=>({metrics:{pce:{readings}}});
const headline = series('PCEPI','headline'), core = series('PCEPILFE','core');

test('verified monthly history can accompany the exact old vintage only',()=>{
  assert.equal(pceHistory(null,before).rows.length,0);
  const old = from(headline,core);
  assert.equal(pceHistory(old,before).rows.at(-1).monthly,undefined);
  const paired = pceHistory(old,now);
  assert.equal(paired.archive,true);
  assert.equal(paired.rows.length,13);
  const latest = paired.rows.at(-1);
  assert.deepEqual([latest.headline,latest.core,latest.monthly,latest.coreMonthly].map(pceValue),
    ['3.8%','3.4%','0.1%','0.2%']);
  const changed = structuredClone(old);
  changed.metrics.pce.readings[1].history[0].value+=.01;
  assert.equal(pceHistory(changed,now).rows.at(-1).monthly,undefined);
  assert.equal(pceHistory(from(headline),now).rows.at(-1).core,undefined);
});

test('a new API response replaces the archive and keeps data gaps visible',()=>{
  const fresh = from(headline,core,series('PCEPI_MOM','monthly',rows.filter((_,i)=>i!==6)),series('PCEPILFE_MOM','coreMonthly'));
  const result = pceHistory(fresh,now);
  assert.equal(result.archive,false);
  assert.equal(result.rows[6].monthly,undefined);
  assert.ok(Number.isFinite(result.rows[6].coreMonthly));
  const incomplete = from(series('PCEPI','headline',rows.filter((_,i)=>i!==4)));
  assert.equal(pceHistory(incomplete,now).rows[4].period,'2026-03-01');
  assert.equal(pceHistory(incomplete,now).rows[4].headline,undefined);
  assert.deepEqual(pceTicks(rows.flatMap(r=>[r.headline,r.core])),[2.5,3,3.5,4]);
  assert.deepEqual(pceTicks(rows.flatMap(r=>[r.monthly,r.coreMonthly])),[-.2,0,.2,.4,.6,.8]);
});

test('scheduled entries cannot leak into earlier periods or masquerade as vendor estimates',()=>{
  assert.equal(nextPce(null,before),null);
  const release = nextPce(null,now);
  assert.equal(release.at,'2027-01-28T13:30:00Z');
  assert.equal(nextPce(null, Date.parse(release.at)),null);
  const events = calendarWithOfficialDates(null,now);
  assert.deepEqual(events.map(r=>r.date),['2026-12-30','2027-01-08','2027-01-13','2027-01-14','2027-01-28','2027-01-28']);
  assert.ok(events.every(r=>r.scheduleOnly&&!r.actual&&!r.consensus));
  const moved = {...release,date:'2027-01-29',at:'2027-01-29T13:30:00Z',checkedOn:'2027-01-02',archive:false};
  assert.equal(nextPce({events:[moved]},now).at,release.at);
  assert.equal(nextPce({events:[moved]},Date.parse('2027-01-03')).at,moved.at);
  assert.equal(calendarWithOfficialDates({releases:events},now).length,events.length);
});

test('no-script macro HTML provides dated PCE history and distinguishes stale calendar timestamps',()=>{
  const macroCalendar = {schema_version:2,last_checked_at:'2026-12-17T15:05:45Z',collection_status:'stale',data:from(headline,core)};
  const html = platformFallback({page:MACRO_SEO,assets:{macroCalendar},navHtml:'',now});
  assert.match(html,/Nasdaq 日历最近成功读取 2026-12-17 23:05/);
  assert.match(html,/2026-12-31 03:00 北京/);
  assert.match(html,/id="pce"/);
  assert.match(html,/2026-11 美国 PCE 同比 3.8%、环比 0.1%，核心 PCE 同比 3.4%、环比 0.2%/);
  assert.match(html,/2027-01-28 21:30 北京/);
  assert.equal((html.match(/<th scope="row">/g)||[]).length,13);
});
