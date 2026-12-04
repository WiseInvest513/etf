import assert from 'node:assert/strict';
import test from 'node:test';
import { freshAt, marketBreadth, marketStage, marketTiles, newsPath, sentimentName } from './market-model.js';

const now = Date.parse('2026-11-25T06:00:00Z');
function fixture() {
  const date = new Date(now).toISOString();
  return { status: 'fresh', data: { as_of: date, global: { as_of: date, change_24h_pct: -2 },
    sentiment: [{ value: 11, as_of: '2026-11-24T00:00:00Z' }],
    liquidation: { as_of: date, periods: { '24h': { total_usd: 500e6, long_usd: 425e6 } } },
    universe: Array.from({ length: 100 }, (_, index) => ({ group: 0, change_24h_pct: index < 70 ? -2 : 1 })) } };
}
test('phase is supported by sentiment, cap, breadth and liquidations together', () => {
  assert.equal(marketStage(fixture(), { now }).title, '恐惧 · 多头去杠杆');
  const recovery = fixture(); recovery.data.global.change_24h_pct = 2;
  recovery.data.universe.forEach(row => { row.change_24h_pct = 1; });
  assert.equal(marketStage(recovery, { now }).title, '修复观察');
  recovery.data.sentiment[0].value = 80;
  assert.equal(marketStage(recovery, { now }).title, '贪婪 · 追涨升温');
});
test('stale, future, missing or thin samples never produce a current phase', () => {
  for (const change of [p => { p.status = 'stale'; }, p => { p.data.global.as_of = '2026-11-24T00:00:00Z'; },
    p => { p.data.liquidation = null; }, p => { p.data.liquidation.periods['24h'].total_usd = 0; },
    p => { p.data.sentiment = []; }, p => { p.data.universe.length = 20; },
    p => { p.data.universe.slice(0, 30).forEach(row => { row.change_24h_pct = null; }); },
    p => { p.data.as_of = '2026-11-26T00:00:00Z'; }]) {
    const payload = fixture(); change(payload);
    assert.equal(marketStage(payload, { now }).title, '等待有效数据');
  }
  assert.equal(marketStage(fixture(), { now, failed: true }).available, undefined);
  assert.equal(freshAt(null, 300, now), false);
});
test('breadth excludes nonnative assets, missing changes and counts unchanged assets', () => {
  assert.deepEqual(marketBreadth([{ group: 1, change_24h_pct: 1 }, { group: 0, change_24h_pct: null },
    { group: 0, change_24h_pct: 0 }, { group: 0, change_24h_pct: -1 }]), { total: 3, valid: 2, up: 0, down: 1, flat: 1 });
  assert.equal(sentimentName(null), '暂无指数'); assert.equal(sentimentName(25), '极度恐惧');
});
test('matrix areas are proportional, bounded and non-overlapping in both modes', () => {
  for (const balanced of [true, false]) {
    const rows = Array.from({ length: 50 }, (_, i) => ({ id: i, market_cap_usd: 1000 / (i + 1) }));
    const tiles = marketTiles(rows, balanced);
    assert.ok(Math.abs(tiles.reduce((sum, tile) => sum + tile.w * tile.h, 0) - 440000) < .001);
    assert.ok(Math.abs(tiles[0].w * tiles[0].h / (tiles[1].w * tiles[1].h) - (balanced ? Math.sqrt(2) : 2)) < .0001);
    for (let i = 0; i < tiles.length; i++) {
      const a = tiles[i]; assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 1000.001 && a.y + a.h <= 440.001);
      for (const b of tiles.slice(i + 1)) assert.ok(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) < .0001 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) < .0001);
    }
  }
});
test('pagination and keywords retain the selected upstream channel', () => {
  const params = new URLSearchParams(newsPath({ channel: 'cz', query: '何一 & CZ', before: '123-45' }).split('?')[1]);
  assert.equal(params.get('channel'), 'cz'); assert.equal(params.get('query'), '何一 & CZ'); assert.equal(params.get('before'), '123-45');
});
