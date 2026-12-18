import { firstDayReturn, recordStatus } from './ipo-model.js';

// Use the same dated returns as the detail and issuance map. A missing HK
// first-day quote, a later close, or a pricing event never becomes a flat IPO.
function collect(records, now) {
  let listed = 0;
  const sample = [];
  for (const record of records) {
    if (recordStatus(record, now) !== 'listed') continue;
    listed++;
    const gain = firstDayReturn(record, now);
    if (gain !== null) sample.push({record, gain});
  }
  return {listed, sample};
}

function summarize(sample, listed) {
  const sorted = sample.map(entry => entry.gain).sort((a,b) => a - b);
  const count = sorted.length;
  const wins = sorted.filter(value => value > 0).length;
  const losses = sorted.filter(value => value < 0).length;
  const mid = Math.floor(count / 2);
  return {
    listed, count, wins, losses, flat: count - wins - losses,
    winRate: count ? wins / count * 100 : null,
    mean: count ? sorted.reduce((sum, value) => sum + value, 0) / count : null,
    median: count ? count % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2 : null,
  };
}

export function performanceSummary(records, now = new Date()) {
  const {listed, sample} = collect(records, now);
  return summarize(sample, listed);
}

// Missing months are skipped on the interactive scale but retain their
// calendar distance and cause a break in the line.
export function historySeries(records, now = new Date()) {
  const {listed, sample} = collect(records, now);
  const months = new Map();
  const coverage = new Map();
  const byGain = (a,b) => b.gain - a.gain;
  sample.sort((a,b) => a.record.listingDate.localeCompare(b.record.listingDate)
    || String(a.record.symbol).localeCompare(String(b.record.symbol)));
  for (const entry of sample) {
    const {market, listingDate} = entry.record;
    const month = listingDate.slice(0,7);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(entry);
    coverage.set(market, (coverage.get(market) || 0) + 1);
  }
  const monthly = [...months].map(([date, entries]) => ({
    date, index: Number(date.slice(0,4)) * 12 + Number(date.slice(-2)),
    entries: entries.sort(byGain), ...summarize(entries, entries.length),
  }));
  const issues = sample.map(({record, gain}, index) => ({date: record.listingDate, index, record, gain}));
  return {summary: summarize(sample, listed), coverage, monthly, issues, best: sample.sort(byGain)[0]};
}

export function historyScale(points, metric) {
  if (metric === 'winRate') return {min: 0, max: 100, ticks: [0, 25, 50, 75, 100]};
  const values = points.map(point => point[metric]);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  if (low === high) return {min: -1, max: 1, ticks: [-1, 0, 1]};
  const raw = (high - low) / 4;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find(n => n * unit >= raw) || 10) * unit;
  const start = Math.floor(low / step), end = Math.ceil(high / step);
  const ticks = Array.from({length: end - start + 1}, (_, i) => Number(((start + i) * step).toPrecision(8)));
  return {min: ticks[0], max: ticks.at(-1), ticks};
}
