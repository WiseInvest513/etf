import assert from 'node:assert/strict';
import test from 'node:test';
import { selectMarketRows, sparklinePath, supplyText, tokenPrice } from './market-table-model.js';

const rows = [
  { id: 'btc', symbol: 'BTC', name: 'Bitcoin', group: 0, binance_flags: 3, market_cap_usd: 100, change_24h_pct: -2 },
  { id: 'usdt', symbol: 'USDT', name: 'Tether', group: 1, binance_flags: 0, market_cap_usd: 20, change_24h_pct: 0 },
  { id: 'wrapped', symbol: 'WBTC', name: 'Wrapped Bitcoin', group: 2, binance_flags: 1, market_cap_usd: 10, change_24h_pct: null },
];
test('category/search/sort share data without dropping zeros or mutating the snapshot', () => {
  const before = structuredClone(rows);
  assert.deepEqual(selectMarketRows(rows, { category: 'perp' }).map(r => r.id), ['btc']);
  assert.deepEqual(selectMarketRows(rows, { category: 'stable' }).map(r => r.id), ['usdt']);
  assert.deepEqual(selectMarketRows(rows, { query: ' bItCoIn ' }).map(r => r.id), ['btc', 'wrapped']);
  assert.deepEqual(selectMarketRows(rows, { field: 'change_24h_pct', direction: 'asc' }).map(r => r.id), ['btc', 'usdt', 'wrapped']);
  assert.deepEqual(selectMarketRows(rows, { field: 'change_24h_pct', direction: 'desc' }).map(r => r.id), ['usdt', 'btc', 'wrapped']);
  assert.deepEqual(rows, before);
});
test('compressed sparklines use the provider alphabet and reject absent/invalid series', () => {
  assert.equal(sparklinePath('0_'), 'M0.0,32.0 L110.0,2.0');
  assert.equal(sparklinePath('A'), null); assert.equal(sparklinePath('<script>'), null); assert.equal(sparklinePath(null), null);
  assert.equal(sparklinePath('00'), 'M0.0,32.0 L110.0,32.0');
});
test('small quotes retain nonzero precision and missing supply never becomes zero', () => {
  assert.equal(tokenPrice(0.0000000001234), '$0.0000000001234');
  assert.equal(tokenPrice(null), '—'); assert.equal(supplyText(null), '—'); assert.equal(supplyText(0), '0');
});
