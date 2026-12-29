import {humanPoint, monthlyChartPoints} from './macro-insights.js';
import {nextMacroEvent} from './macro-model.js';
import {calendarReading} from './macro-expectations.js';

export const PCE_SOURCES = [
  ['PCEPI', 'https://fred.stlouisfed.org/series/PCEPI'],
  ['PCEPILFE', 'https://fred.stlouisfed.org/series/PCEPILFE'],
];
export const BEA_SCHEDULE = 'https://www.bea.gov/news/schedule';

// One independently dated vintage. Recomputed with api.macro_data.metrics_from
// from the two FRED index CSVs (cosd=2024-01-01), not calendar estimates.
// Columns are period, PCE YoY, core YoY, PCE MoM, core MoM, in percent.
const checkedAt = '2026-12-29T11:11:20Z';
const verified = [
  ['2025-11-01', 2.7104, 2.7212, 0.1995, 0.1557],
  ['2025-12-01', 2.7772, 2.8720, 0.3202, 0.3156],
  ['2026-01-01', 2.7284, 2.9380, 0.3036, 0.3953],
  ['2026-02-01', 2.8011, 2.9592, 0.3477, 0.3360],
  ['2026-03-01', 3.3654, 3.1052, 0.6280, 0.2556],
  ['2026-04-01', 3.5739, 3.0839, 0.4358, 0.2829],
  ['2026-05-01', 3.8233, 3.1617, 0.4354, 0.3099],
  ['2026-06-01', 3.4530, 3.0412,-0.1029, 0.1333],
  ['2026-07-01', 3.3765, 2.9993, 0.0648, 0.1416],
  ['2026-08-01', 3.4630, 3.0558, 0.3384, 0.2789],
  ['2026-09-01', 3.7037, 3.1802, 0.5257, 0.3532],
  ['2026-10-01', 3.8994, 3.3201, 0.3370, 0.3130],
  ['2026-11-01', 3.7502, 3.4131, 0.0557, 0.2458],
].map(([period, headline, core, monthly, coreMonthly]) => ({period, headline, core, monthly, coreMonthly}));

const columns = {PCEPI:'headline', PCEPILFE:'core', PCEPI_MOM:'monthly', PCEPILFE_MOM:'coreMonthly'};
const isMonth = day => /^\d{4}-(0[1-9]|1[0-2])-01$/.test(day);
export const pceValue = value => humanPoint({value, unit:'%'}, 'pce');

export function pceTicks(values) {
  const low = Math.min(...values), high = Math.max(...values);
  const step = [0.1,0.2,0.5,1,2,5,10,20,50,100].find(n => (high-low)/n <= 5) || Math.ceil((high-low)/5);
  const first = Math.floor(low/step), last = Math.ceil(high/step);
  if (last-first < 2) return [-1,0,1].map(n => Number(((first+n)*step).toFixed(1)));
  return Array.from({length:last-first+1}, (_,i)=>Number(((first+i)*step).toFixed(1)));
}

export function pceHistory(data, now = Date.now()) {
  const readings = Array.isArray(data?.metrics?.pce?.readings) ? data.metrics.pce.readings : [];
  const rows = new Map();
  const stamps = new Set();
  let hasMonthly = false;
  for (const r of readings) {
    if (!r || !Object.hasOwn(columns, r.id) || r.frequency !== 'Monthly' || r.unit !== '%' ||
        Date.parse(r.fetched_at) > Number(now) ||
        r.method !== (r.id.endsWith('_MOM') ? 'mom' : 'yoy') || r.vintage !== 'latest_revised') continue;
    if (r.method === 'mom') hasMonthly = true;
    if (Number.isFinite(Date.parse(r.fetched_at))) stamps.add(r.fetched_at);
    const field = columns[r.id];
    for (const point of [...(Array.isArray(r.history) ? r.history : []), r]) {
      if (!isMonth(point?.period) || !Number.isFinite(point.value) || Date.parse(point.period) > Number(now)) continue;
      if (!rows.has(point.period)) rows.set(point.period, {period:point.period});
      rows.get(point.period)[field] = point.value;
    }
  }
  const history = [...rows.values()].sort((a,b) => a.period.localeCompare(b.period));
  const matches = !hasMonthly && history.length === verified.length && history.every((r,i) =>
    ['period','headline','core'].every(key => r[key] === verified[i][key]));
  // Never fill individual holes, combine conflicting vintages or extrapolate.
  if (Number(now) >= Date.parse(checkedAt) && (!readings.length || matches)) {
    return {rows:verified, checkedAt, archive:true};
  }
  const start = new Date(history.at(-1)?.period);
  start.setUTCMonth(start.getUTCMonth()-12);
  const points = monthlyChartPoints({history:history.filter(r => Date.parse(r.period)>=start), frequency:'Monthly'});
  return {rows:points, checkedAt:[...stamps].sort().at(0), archive:false};
}

export function nextPce(data, now) {
  return nextMacroEvent(officialSchedule(data,now), 'pce', now);
}

// January dates cross-checked on the agencies' official HTML calendars.
// These are schedule-only entries. They never supply actual or forecast data.
const checkedOn = '2026-12-29';
const january = [
  ['jobs', '08', '非农就业与失业率', '就业', 1, 'BLS'],
  ['cpi', '13', 'CPI / 核心 CPI', '通胀', 1, 'BLS'],
  ['ppi', '14', 'PPI · 最终需求', '通胀', 2, 'BLS'],
  ['gdp', '28', 'GDP · 首次估计', '增长', 2, 'BEA'],
  ['pce', '28', 'PCE · 个人收入与支出', '通胀', 1, 'BEA'],
].map(([metric, day, title, category, priority, source]) => ({
  metric, title, category, priority, source, checkedOn,
  date:'2027-01-'+day, at:'2027-01-'+day+'T13:30:00Z',
  referencePeriod:metric === 'gdp' ? '2026 年第四季度' : '2026 年 12 月',
  url:source === 'BEA' ? BEA_SCHEDULE+'/next-year' : 'https://www.bls.gov/schedule/2027/01_sched.htm',
  confirmation:'confirmed', archive:true,
}));

export function officialSchedule(data, now) {
  const events = (Array.isArray(data?.events) ? data.events : []).filter(e => ['BLS','BEA'].includes(e?.source) &&
    e.confirmation === 'confirmed' && Number.isFinite(Date.parse(e.at)) && Date.parse(e.checkedOn)<=Number(now) &&
    /^https:\/\/(?:www\.)?(?:bls|bea)\.gov\//.test(e.url));
  const fallback = january.filter(item => Number(now) >= Date.parse(checkedAt) &&
    Number(now) < Date.parse(item.at) && !events.some(e => e.metric === item.metric &&
      e.date?.startsWith('2027-01') && e.checkedOn >= checkedOn));
  return [...events.filter(e => !fallback.some(item => item.metric === e.metric && e.date?.startsWith('2027-01'))), ...fallback]
    .map(e=>e.url===BEA_SCHEDULE+'/next-year' && new Date(now).getUTCFullYear()===Number(e.date.slice(0,4))
      ? {...e,url:BEA_SCHEDULE} : e);
}

export function calendarWithOfficialDates(data, now) {
  const releases = Array.isArray(data?.releases) ? data.releases : [];
  const extra = [];
  if (Number(now)>=Date.parse(checkedAt) && Number(now)<Date.parse('2026-12-30T19:00:00Z') &&
      !releases.some(r=>r?.date==='2026-12-30' && r.name==='FOMC Meeting Minutes')) {
    extra.push({id:'fed-release-minutes-2026-12-30', name:'FOMC Meeting Minutes', title:'FOMC 会议纪要',
      date:'2026-12-30', at:'2026-12-30T19:00:00Z', metric:'fomc', category:'美联储', priority:2,
      source:'美联储官方月历', schedule_source:'美联储官方月历 · '+checkedOn+' 核对', checkedOn,
      url:'https://www.federalreserve.gov/newsevents/2026-december.htm', referencePeriod:'12 月 8–9 日会议',
      confirmation:'confirmed', archive:true, text_event:true, scheduleOnly:true, basis:'文本事件'});
  }
  for (const e of officialSchedule(data, now)) {
    if (Date.parse(e.at) <= Number(now) ||
        releases.some(r => r?.metric === e.metric && r.date === e.date)) continue;
    const spec = january.find(row => row.metric === e.metric);
    if (!spec) continue;
    extra.push({...e, id:'official-'+e.metric+'-'+e.date, priority:spec.priority, category:spec.category,
      agency:e.source, schedule_source:e.source+' 官方日程'+(e.archive?' · '+checkedOn+' 核对':''),
      basis:'仅有发布时间，暂无同口径预期', scheduleOnly:true});
  }
  return [...releases.map(row=>calendarReading(row,now)), ...extra];
}
