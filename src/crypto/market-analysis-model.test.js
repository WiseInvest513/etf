import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMarket, compareAssets, nativeAssets, performanceGroup, RETURN_BUCKETS } from './market-analysis-model.js';
const now = Date.parse('2026-11-25T00:00:00Z');
const stamp = new Date(now).toISOString();
const row = (i, extra = {}) => ({ id: `coin-${i}`, symbol: i === 0 ? 'BTC' : `C${i}`, group: 0, market_cap_usd: 1000 - i, change_24h_pct: -2, change_7d_pct: 1, as_of: stamp, ...extra });
const payload = rows => ({ status: 'fresh', data: { as_of: stamp, universe: rows } });
test('distribution boundaries assign each valid value exactly once, including zero', () => {
  for (const change of [-10, -5, -2, -.001, 0, .001, 2, 5, 10]) assert.equal(RETURN_BUCKETS.filter(b => b.test(change)).length, 1);
});
test('missing quotes do not shift market-cap cohorts or turn into zero returns', () => {
  const rows = Array.from({ length: 110 }, (_, i) => row(i));
  rows[1].change_24h_pct = null;
  rows[20].as_of = new Date(now - 301000).toISOString();
  const result = analyzeMarket(payload(rows), { now });
  assert.equal(result.valid, 108); assert.equal(result.excluded, 2);
  assert.equal(result.cohorts[0].rows.length, 19);
  assert.equal(result.cohorts[1].rows.length, 79);
  assert.equal(result.cohorts[2].rows.length, 10);
  assert.equal(result.buckets.reduce((n, b) => n + b.rows.length, 0), 108);
  assert.equal(result.median, -2); assert.equal(result.upShare, 0);
});
test('freshness and coverage block conclusions while missing benchmark disables relative comparisons', () => {
  const rows = Array.from({ length: 30 }, (_, i) => row(i));
  assert.ok(analyzeMarket(payload(rows), { now }).available);
  assert.equal(analyzeMarket(payload(rows), { now: now + 301000 }).available, false);
  assert.equal(analyzeMarket(payload(rows), { now, failed: true }).available, false);
  rows[0].change_24h_pct = null;
  const result = analyzeMarket(payload(rows), { now });
  assert.equal(result.benchmark, null); assert.equal(result.outperformShare, null);
  assert.ok(result.rows.every(r => r.difference === null));
  rows.slice(1, 17).forEach(r => { r.change_24h_pct = null; });
  assert.equal(analyzeMarket(payload(rows), { now }).available, false);
});
test('screener distinguishes absolute gain from relative resilience and excludes ties', () => {
  assert.equal(performanceGroup(-3, 2), 'defensive');
  assert.equal(performanceGroup(2, -1), 'lagging');
  assert.equal(performanceGroup(2, 1), 'leading');
  assert.equal(performanceGroup(-2, -1), 'weak');
  assert.equal(performanceGroup(0, 2), 'other');
  assert.equal(performanceGroup(1, 0), 'other');
});
test('native cap universe deduplicates and never mutates original rows', () => {
  const rows = [row(2), row(1), row(0), row(2), row(3, { group: 1 })];
  const original = structuredClone(rows);
  assert.deepEqual(nativeAssets(rows).map(r => r.id), ['coin-0', 'coin-1', 'coin-2']);
  assert.deepEqual(rows, original);
});
test('comparison is percentage points; missing or failed data never produces a current conclusion', () => {
  const btc = row(0, { change_24h_pct: -5, volume_24h_usd: 100 });
  const eth = row(1, { change_24h_pct: -3, market_cap_usd: 500, volume_24h_usd: 250 });
  const result = compareAssets(btc, eth, btc, { now });
  assert.equal(result.difference, 2); assert.deepEqual(result.relative, [0, 2]);
  assert.deepEqual(result.turnover, [10, 50]);
  assert.equal(compareAssets(btc, { ...eth, change_24h_pct: null }, btc, { now }).difference, null);
  assert.equal(compareAssets(btc, eth, btc, { now: now + 301000 }).difference, null);
  assert.deepEqual(compareAssets(btc, eth, btc, { now, failed: true }).relative, [null, null]);
});
