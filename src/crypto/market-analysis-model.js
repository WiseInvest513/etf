import { freshAt, isNumber } from './market-model.js';

export const PERFORMANCE_GROUPS = [
  { key: 'leading', label: '上涨且跑赢', description: '涨幅 > 0，且高于 BTC' },
  { key: 'defensive', label: '下跌但抗跌', description: '跌幅 < 0，但表现高于 BTC' },
  { key: 'lagging', label: '上涨但落后', description: '涨幅 > 0，但表现低于 BTC' },
  { key: 'weak', label: '下跌且跑输', description: '跌幅 < 0，且表现低于 BTC' },
];
export const RETURN_BUCKETS = [
  { key: 'loss-large', label: '≤ −5%', tone: 'down', test: n => n <= -5 },
  { key: 'loss-medium', label: '−5～−2%', tone: 'down', test: n => n > -5 && n <= -2 },
  { key: 'loss-small', label: '−2～0%', tone: 'down', test: n => n > -2 && n < 0 },
  { key: 'flat', label: '持平', tone: 'neutral', test: n => n === 0 },
  { key: 'gain-small', label: '0～2%', tone: 'up', test: n => n > 0 && n < 2 },
  { key: 'gain-medium', label: '2～5%', tone: 'up', test: n => n >= 2 && n < 5 },
  { key: 'gain-large', label: '≥ 5%', tone: 'up', test: n => n >= 5 },
];

export function nativeAssets(rows = []) {
  const seen = new Set();
  return rows.filter(row => {
    if (!row?.id || seen.has(row.id) || row.group !== 0 || !isNumber(row.market_cap_usd) || row.market_cap_usd <= 0) return false;
    seen.add(row.id); return true;
  }).sort((a, b) => b.market_cap_usd - a.market_cap_usd);
}
export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}
export function performanceGroup(change, difference) {
  if (!isNumber(change) || !isNumber(difference) || change === 0 || difference === 0) return 'other';
  return change > 0 ? difference > 0 ? 'leading' : 'lagging' : difference > 0 ? 'defensive' : 'weak';
}
function statistics(rows) {
  const relative = rows.filter(row => isNumber(row.difference) && row.symbol !== 'BTC');
  return {
    median: median(rows.map(row => row.change)),
    upShare: rows.length ? rows.filter(row => row.change > 0).length / rows.length * 100 : null,
    outperformShare: relative.length ? relative.filter(row => row.difference > 0).length / relative.length * 100 : null,
  };
}

// Fix cap-ranked cohorts before excluding missing/expired quotes, so incomplete
// data cannot quietly move assets between cohorts. All views share one snapshot.
export function analyzeMarket(payload, { period = '24h', limit = 500, now = Date.now(), failed = false } = {}) {
  const field = period === '7d' ? 'change_7d_pct' : 'change_24h_pct';
  const data = payload?.data, assets = nativeAssets(data?.universe);
  const sample = assets.slice(0, limit);
  const btc = assets.find(row => row.symbol === 'BTC');
  const benchmark = isNumber(btc?.[field]) && freshAt(btc.as_of, 300, now) ? btc[field] : null;
  const rows = sample.flatMap((row, index) => {
    if (!isNumber(row[field]) || !freshAt(row.as_of, 300, now)) return [];
    const difference = isNumber(benchmark) ? row[field] - benchmark : null;
    return [{ ...row, sampleRank: index + 1, change: row[field], difference, performance: performanceGroup(row[field], difference) }];
  });
  const coverage = sample.length ? rows.length / sample.length : 0;
  const available = !failed && payload?.status === 'fresh' && freshAt(data?.as_of, 300, now) && rows.length >= 20 && coverage >= .5;
  const cohorts = [[1, 20, '头部'], [21, 100, '中段'], [101, 500, '长尾']].map(([start, end, label]) => {
    const members = rows.filter(row => row.sampleRank >= start && row.sampleRank <= end);
    return { key: `${start}-${end}`, label, start, end, rows: members, total: Math.max(0, Math.min(sample.length, end) - start + 1), ...statistics(members) };
  });
  const buckets = RETURN_BUCKETS.map(bucket => ({ ...bucket, rows: rows.filter(row => bucket.test(row.change)) }));
  return { available, coverage, total: sample.length, valid: rows.length, excluded: sample.length - rows.length, asOf: data?.as_of, benchmark, rows, cohorts, buckets, ...statistics(rows) };
}

export function compareAssets(left, right, btc, { now = Date.now(), failed = false } = {}) {
  const change = row => freshAt(row?.as_of, 300, now) && isNumber(row?.change_24h_pct) ? row.change_24h_pct : null;
  const a = change(left), b = change(right), base = change(btc);
  const difference = !failed && isNumber(a) && isNumber(b) ? b - a : null;
  const relative = row => !failed && isNumber(change(row)) && isNumber(base) ? change(row) - base : null;
  const turnover = row => isNumber(row?.volume_24h_usd) && row.volume_24h_usd >= 0 && isNumber(row?.market_cap_usd) && row.market_cap_usd > 0 ? row.volume_24h_usd / row.market_cap_usd * 100 : null;
  return { difference, relative: [relative(left), relative(right)], turnover: [turnover(left), turnover(right)] };
}
