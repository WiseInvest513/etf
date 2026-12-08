import test from 'node:test';
import assert from 'node:assert/strict';
import { assetNewsFilter, selectAssetNews, assetEventThread } from './asset-detail-model.js';

const btc = { symbol: 'BTC', name: 'Bitcoin' };
test('news filters stay within the supported API; fallback uses the asset name', () => {
  assert.deepEqual(assetNewsFilter(btc), { coin: 'BTC' });
  assert.deepEqual(assetNewsFilter({ symbol: 'SOL', name: 'Solana' }), { query: 'Solana' });
});

test('news matching excludes ticker substrings, invalid times and duplicates', () => {
  const story = (id, title, published_at = '2026-12-05T10:00:00Z') => ({ id, title, published_at });
  const items = [story('wrapped', 'WBTC update'), story('btc', 'BTC update'), story('btc', 'BTC duplicate'), story('name', 'Bitcoin update', '2026-12-05T11:00:00Z'), story('bad', 'BTC', 'invalid'), { ...story('tag', '市场公告'), coins: ['BTC'] }];
  assert.deepEqual(selectAssetNews(items, btc).map(item => item.id), ['name', 'btc', 'tag']);
  assert.deepEqual(selectAssetNews(items, { symbol: 'ETH', name: 'Ethereum' }), []);
});

const reports = [
  { id: '20359', url: 'https://eqn.news/main/20359', title: '区块30,178的地址：Satoshi 标签可能有误', published_at: '2026-12-05T10:56:18Z' },
  { id: '20365', url: 'https://eqn.news/main/20365', title: 'ARKHAM：6,550 BTC可能与矿工有关', published_at: '2026-12-05T11:22:40Z' },
];
const now = Date.parse('2026-12-06T00:00:00Z');
test('event thread requires both exact source records and chronological dates', () => {
  const thread = assetEventThread(reports, 'BTC', now);
  assert.equal(thread.steps.length, 2);
  assert.equal(thread.steps[0].story, reports[0]);
  assert.equal(assetEventThread(reports.slice(0, 1), 'BTC', now), null);
  assert.equal(assetEventThread(reports, 'ETH', now), null);
  assert.equal(assetEventThread([{ ...reports[0], url: 'https://example.com' }, reports[1]], 'BTC', now), null);
  assert.equal(assetEventThread([{ ...reports[0], title: '另一件 BTC 新闻' }, reports[1]], 'BTC', now), null);
  assert.equal(assetEventThread([{ ...reports[0], published_at: '2026-12-05T12:00:00Z' }, reports[1]], 'BTC', now), null);
});

test('expired, future and invalid reports never become an active event thread', () => {
  assert.equal(assetEventThread(reports, 'BTC', now + 8 * 86400000), null);
  assert.equal(assetEventThread(reports, 'BTC', now - 86400000), null);
  assert.equal(assetEventThread([{ ...reports[0], published_at: 'invalid' }, reports[1]], 'BTC', now), null);
});
