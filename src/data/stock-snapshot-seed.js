import {addDays,dateKey} from '../../stocks-preview/stock-data-helpers.js';
import {calendarCoverageTime,mergeFallbackDay} from '../../stocks-preview/earnings-calendar-model.js';

export const STOCK_SNAPSHOT_SEED_ID = 'wiseticks-stock-public-snapshots';

export const PUBLIC_STOCK_SNAPSHOT_PATHS = [
  '/api/market/macro',
  '/api/market/earnings-calendar',
  '/api/market/earnings-results',
];

const [MACRO, CALENDAR, RESULTS] = PUBLIC_STOCK_SNAPSHOT_PATHS;
const hour = 60 * 60 * 1000;

function timestamp(value) {
  return typeof value === 'string' ? Date.parse(value) : NaN;
}

function lastGoodTime(row) {
  return row?.status === 'available' || row?.status === 'stale' ? timestamp(row.lastSuccessAt) : NaN;
}

function latestObservedTime(rows, timeFor = lastGoodTime) {
  const times = rows.map(timeFor).filter(Number.isFinite);
  return times.length ? Math.max(...times) : NaN;
}

function observedTime(path, snapshot) {
  const data = snapshot?.data;
  if (path === MACRO && snapshot?.schema_version === 2 && data?.metrics && Array.isArray(data.releases)) {
    const hasReadings = Object.values(data.metrics).some(metric => metric?.readings?.length);
    if (hasReadings || data.releases.length) {
      // updated_at advances only when actual macro content changes. A later
      // collection check alone must not replace more recent observed content.
      const updated = timestamp(snapshot.updated_at);
      return Number.isFinite(updated) ? updated : timestamp(snapshot.last_checked_at);
    }
  }
  if (path === CALENDAR && Array.isArray(data?.coverage)) {
    const validDays = data.coverage.every(day => typeof day?.date === 'string' && Array.isArray(day.events));
    if (validDays) return latestObservedTime(data.coverage, calendarCoverageTime);
  }
  if (path === RESULTS && Array.isArray(data?.companies)) {
    const validCompanies = data.companies.every(company => typeof company?.symbol === 'string' && Array.isArray(company.reports));
    if (validCompanies) return latestObservedTime(data.companies.filter(company => company.reports.length));
  }
  return NaN;
}

function staleRows(rows, hours, now, isCalendar = false) {
  return rows.map(row => {
    if (isCalendar && row.isFallback) return row;
    const at = lastGoodTime(row);
    const age = now - at;
    if (!Number.isFinite(at)) return { ...row, status: 'unavailable' };
    return age < -300_000 || age > hours * hour ? { ...row, status: 'stale' } : row;
  });
}

// A saved HTML page can outlive its collection freshness window. Re-evaluate
// status against the actual observed timestamp without changing dates or values.
function refreshSnapshotAge(path, snapshot, now) {
  if (!Number.isFinite(observedTime(path, snapshot))) return snapshot;
  if (path === MACRO) {
    const age = now - timestamp(snapshot.last_checked_at);
    if (!Number.isFinite(age) || age < -300_000 || age > 48 * hour) {
      return { ...snapshot, collection_status: 'stale' };
    }
    return snapshot;
  }
  const field = path === CALENDAR ? 'coverage' : 'companies';
  const rows = staleRows(snapshot.data[field], path === CALENDAR ? 36 : 48, now, path === CALENDAR);
  const availableRows = path === RESULTS ? rows.filter(company => company.reports.length) : rows;
  const status = availableRows.some(row => row.status === 'available') ? 'available' :
    path === CALENDAR && !availableRows.some(row => Number.isFinite(timestamp(row.lastSuccessAt))) ? 'unavailable' : 'stale';
  return { ...snapshot, status, data: { ...snapshot.data, [field]: rows } };
}

function mergeCalendarSnapshot(previous, incoming, now) {
  const previousDays = new Map(previous.data.coverage.map(day => [day.date, day]));
  let retained = false;
  const coverage = incoming.data.coverage.map(day => {
    const prior = previousDays.get(day.date);
    previousDays.delete(day.date);
    if (prior?.isFallback || day.isFallback) {
      const resolved = mergeFallbackDay(prior, day, now);
      if (resolved !== day) retained = true;
      return resolved;
    }
    const before = lastGoodTime(prior);
    const after = lastGoodTime(day);
    if (!Number.isFinite(before) || after > before) return day;
    if (after === before && day.status === 'available') return day;
    if (after === before && day.status === 'stale' && day.events.length === prior.events.length) return day;
    retained = true;
    const saved = { ...prior, status: 'stale' };
    const checkedBefore = timestamp(prior.checkedAt);
    const checkedAfter = timestamp(day.checkedAt);
    if (Number.isFinite(checkedAfter) && (!Number.isFinite(checkedBefore) || checkedAfter >= checkedBefore)) {
      saved.checkedAt = day.checkedAt;
      saved.errorCode = day.errorCode;
    }
    return saved;
  });
  // Preserve missing known-good days in the same rolling window the calendar
  // provider retains, so partial responses cannot grow the browser's cache.
  const marketDay = dateKey(now);
  const first = addDays(marketDay, -14);
  const last = addDays(marketDay, 55);
  for (const day of previousDays.values()) {
    if (day.date >= first && day.date <= last && Number.isFinite(calendarCoverageTime(day))) {
      retained = true;
      coverage.push(day.isFallback ? day : { ...day, status: 'stale' });
    }
  }
  if (!retained) return { value: incoming, error: null };
  coverage.sort((a,b) => a.date.localeCompare(b.date));
  // Use the actual timestamp supplied with the newest successful date.
  const latestTime = latestObservedTime(coverage, day => timestamp(day.lastSuccessAt));
  const updatedAt = coverage.find(day => timestamp(day.lastSuccessAt) === latestTime)?.lastSuccessAt ?? null;
  const fallbackDays = coverage.filter(day => day.isFallback);
  const fallbackUpdatedAt = fallbackDays.map(day=>day.fallbackAsOf).filter(Boolean).sort().at(-1) ?? null;
  const snapshot = { ...incoming, data: { ...incoming.data, coverage, updatedAt,
    ...(fallbackDays.length || 'fallbackDates' in incoming.data ? { fallbackDates: fallbackDays.map(day=>day.date), fallbackUpdatedAt } : {}) } };
  return { value: refreshSnapshotAge(CALENDAR, snapshot, now), error: '快照待更新' };
}

export function readStockSnapshotSeed(path, doc = globalThis.document, now = Date.now()) {
  if (!PUBLIC_STOCK_SNAPSHOT_PATHS.includes(path)) return null;
  const seed = doc?.getElementById(STOCK_SNAPSHOT_SEED_ID);
  if (seed?.type !== 'application/json') return null;
  try {
    const snapshot = JSON.parse(seed.textContent)?.[path];
    return Number.isFinite(observedTime(path, snapshot)) ? refreshSnapshotAge(path, snapshot, now) : null;
  } catch {
    return null;
  }
}

export function settlePublicSnapshot(path, previous, value, error = null, now = Date.now()) {
  // Keep the ordinary hook contract for other APIs. For the seeded stock
  // routes, an empty/older response must not erase a valid observed snapshot.
  const previousTime = observedTime(path, previous);
  const nextTime = observedTime(path, value);
  if (!error && path === CALENDAR && Number.isFinite(previousTime) && Number.isFinite(nextTime)) {
    return mergeCalendarSnapshot(previous,value,now);
  }
  if (error || (Number.isFinite(previousTime) && (!Number.isFinite(nextTime) || nextTime < previousTime))) {
    return { value: refreshSnapshotAge(path, previous, now), error: error || '快照待更新' };
  }
  return { value, error: null };
}
