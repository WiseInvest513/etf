import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountMetric, flattenAccountFunds, groupAccountProducts, orderedFavorites } from './user-center-model.js';

test('account catalog includes array-based fund categories and ETF detail routes', () => {
  const { products } = JSON.parse(readFileSync(new URL('../../catalog/products.v1.json', import.meta.url)));
  const groups = groupAccountProducts(products);
  for (const key of ['nasdaq', 'sp500', 'active', 'etfs']) assert.ok(groups[key].length > 0, key);
  const funds = flattenAccountFunds(groups);
  assert.equal(new Set(funds.map(fund => fund.code)).size, funds.length);
  assert.equal(funds.find(fund => fund.code === '000834').href, '/fund/000834');
  assert.equal(funds.find(fund => fund.code === '159501').href, '/etf/159501');
  assert.equal(funds.find(fund => fund.code === '000834').subscription_status, 'unknown');
});

test('recent favorites follow addition order without deleting unresolved saved codes', () => {
  const favorites = ['b', 'missing', 'a'];
  assert.deepEqual(orderedFavorites([{ code: 'a' }, { code: 'b' }], favorites).map(fund => fund.code), ['a', 'b']);
  assert.deepEqual(favorites, ['b', 'missing', 'a']);
});

test('metric keeps zero, rejects missing values, and uses each field date', () => {
  assert.deepEqual(accountMetric({ scale: null }, 'scale'), { text: '—', date: '暂无数据' });
  assert.deepEqual(accountMetric({ rolling_1y: 0, metadata_as_of: '2026-01-01' }, 'rolling_1y', '%'), { text: '0%', date: '日期待确认' });
  assert.deepEqual(accountMetric({ fee_rate: 0.6, metadata_as_of: '2026-09-30' }, 'fee_rate', '%'), { text: '0.6%', date: '2026-09-30' });
  assert.deepEqual(accountMetric({ scale: 10, scale_as_of: '2026-06-30', metadata_as_of: '2026-09-30' }, 'scale', ' 亿元'), { text: '10 亿元', date: '2026-06-30' });
});
