import test from 'node:test';
import assert from 'node:assert/strict';
import { marketObservation, recentEvents, relativeStrength } from './observation-model.js';

test('relative strength is a percentage-point difference, preserves zero and excludes nonnative assets', () => {
  const rows = [
    { id: 'btc', symbol: 'BTC', group: 0, market_cap_usd: 100, change_24h_pct: -5, change_7d_pct: 0 },
    { id: 'eth', symbol: 'ETH', group: 0, market_cap_usd: 50, change_24h_pct: -3, change_7d_pct: -2 },
    { id: 'stable', symbol: 'USDT', group: 1, market_cap_usd: 70, change_24h_pct: 1 },
    { id: 'sol', symbol: 'SOL', group: 0, market_cap_usd: 25, change_24h_pct: 0, change_7d_pct: null },
  ];
  const before = structuredClone(rows);
  assert.deepEqual(relativeStrength(rows).rows.map(row => [row.symbol, row.difference]), [['SOL', 5], ['ETH', 2]]);
  assert.deepEqual(relativeStrength(rows, '7d').rows.map(row => [row.symbol, row.difference]), [['ETH', -2]]);
  assert.deepEqual(rows, before);
  assert.deepEqual(relativeStrength(rows.slice(1)).rows, []);
  assert.deepEqual(relativeStrength([{ ...rows[0], change_24h_pct: null }, rows[1]]).rows, []);
});
test('relative sample is selected by capitalization, not by largest gain', () => {
  const rows = [{ id: 'btc', symbol: 'BTC', group: 0, change_24h_pct: 0 }, ...Array.from({ length: 7 }, (_, i) => ({ id: `${i}`, symbol: `COIN${i}`, group: 0, market_cap_usd: 7 - i, change_24h_pct: i === 6 ? 500 : i }))];
  assert.equal(relativeStrength(rows).rows.length, 6);
  assert.ok(!relativeStrength(rows).rows.some(row => row.symbol === 'COIN6'));
});
test('unavailable market inputs never create a current observation headline', () => {
  for (const payload of [null, { status: 'stale', data: {} }, { status: 'fresh', data: {} }]) {
    const result = marketObservation(payload);
    assert.equal(result.headline, '等待有效数据，再作判断');
    assert.ok(!result.available);
  }
});
test('event tracking uses dated source events and excludes old, invalid and future items', () => {
  const now = Date.parse('2026-11-25T00:00:00Z');
  const event = (id, offset) => ({ id, published_at: new Date(now + offset).toISOString() });
  const older = event('older', -86400000), latest = event('latest', -60000);
  assert.deepEqual(recentEvents([older, event('future', 3600000), { id: 'invalid' }, event('expired', -8 * 86400000), latest, latest], { now }), [latest, older]);
});
