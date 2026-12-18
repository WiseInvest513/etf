import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMarketSample, rankMarketRows } from './ipo-market-model.js';

const now = new Date('2026-10-10T12:00:00Z');
const base = { status: 'listed', price: 8, name: 'Issuer', listingDate: '2026-10-01', source: 'Example', sourceUrl: 'https://example.com/' };
function entry(market, symbol, extra = {}) {
  return { ...base, market, id: symbol, symbol, ...extra };
}

test('Hong Kong subscriptions and first-day comparisons retain separate source coverage and zeroes', () => {
  const sample = buildMarketSample([
    entry('hk', '01234', { board: 'GEM', subscriptionMultiple: 3000, firstDayGain: 23, firstDayAsOf: '2026-10-02', firstDaySourceUrl: base.sourceUrl }),
    entry('hk', '01235', { board: '主板', firstDayGain: 0, firstDayClose: 8, firstDayAsOf: base.listingDate, firstDaySourceUrl: base.sourceUrl }),
    entry('hk', '01236', { board: '主板', firstDayGain: 10, firstDayAsOf: base.listingDate, offerAmount: 100_000 }),
    entry('hk', '01237', { sourceUrl: '', subscriptionMultiple: 3500 }),
    entry('hk', '01238', { listingDate: '2026-10-30', subscriptionMultiple: 3500 }),
  ], 'hk', now);
  const ranking = rankMarketRows(sample, 'multiple');
  assert.equal(ranking.total, 3);
  assert.deepEqual(ranking.rows.map(row => row.href), ['/ipo/hk/01234']);
  assert.equal(rankMarketRows(sample, 'multiple', '主板').rows.length, 0);
  const first = rankMarketRows(sample, 'first', '主板');
  assert.equal(first.total, 2);
  assert.deepEqual(first.rows.map(row => row.values.first), [0]);
  assert.equal(first.rows[0].values.firstClose, 8);
  assert.equal(rankMarketRows(sample, 'size').rows[0].values.size, 100_000);
});

test('Hong Kong price returns share a trading date and exclude invalid quotes', () => {
  const latest = { board: '主板', offerAmount: 5000, latestPrice: 10, latestPriceAsOf: '2026-10-09', latestPriceSourceUrl: base.sourceUrl };
  const sample = buildMarketSample([
    entry('hk', '01231', latest),
    entry('hk', '01232', { ...latest, board: 'GEM', latestPriceAsOf: '2026-10-08' }),
    entry('hk', '01233', { ...latest, latestPriceSourceUrl: null }),
    entry('hk', '01234', { ...latest, latestPriceAsOf: '2026-10-11' }),
    entry('hk', '01235', { ...latest, latestPrice: 6 }),
  ], 'hk', now);
  const ranking = rankMarketRows(sample, 'gain');
  assert.equal(ranking.asOf, '2026-10-09');
  assert.deepEqual(ranking.rows.map(row => row.values.gain), [25, -25]);
  assert.equal(rankMarketRows(sample, 'gain', 'GEM').rows.length, 0);
  assert.equal(rankMarketRows(sample, 'size', 'GEM').rows[0].values.gain, null);
});

test('A share premiums require two positive PE ratios, ballot rates are already percentages', () => {
  const sample = buildMarketSample([
    entry('cn', '688001', { board: '科创板', issuePE: 20, industryPE: 40, ballotRate: 0.015 }),
    entry('cn', '688002', { board: '科创板', issuePE: 15, industryPE: 10, ballotRate: 105 }),
    entry('cn', '688003', { board: '科创板', issuePE: 0, industryPE: 50 }),
    entry('cn', '688004', { board: '科创板', issuePE: 20, industryPE: -50 }),
    entry('cn', '300001', { board: '创业板', issuePE: 20, industryPE: 10 }),
    entry('cn', '300002', { board: '创业板', issuePE: null, industryPE: 10 }),
  ], 'cn', now);
  const premium = rankMarketRows(sample, 'premium', '科创板', true);
  assert.equal(premium.total, 4);
  assert.deepEqual(premium.rows.map(row => row.values.premium), [-50, 50]);
  assert.deepEqual(premium.rows.map(row => row.values.ballot), [0.015, null]);
  assert.deepEqual(rankMarketRows(sample, 'premium').rows.map(row => row.values.premium), [100, 50, -50]);
});

test('US pricing excludes ranges, non-USD terms and unconfirmed offers, and keeps unit issuance distinct', () => {
  const priced = { status: 'priced', expectedDate: '2026-09-01', listingDate: null, legacyDateUnverified: true, currency: 'USD', sharesOffered: 10000, exchange: 'NASDAQ Global' };
  const sample = buildMarketSample([
    entry('us', 'AAA', priced),
    entry('us', 'BBB', { ...priced, exchange: 'Nasdaq Capital Market', price: 12 }),
    entry('us', 'CCCU', { ...priced, exchange: 'New York Stock Exchange', securityType: 'SPAC unit' }),
    entry('us', 'DDD', { ...priced, exchange: 'NYSE MKT', sharesOffered: null }),
    entry('us', 'EEE', { ...priced, price: null, priceLow: 9, priceHigh: 11 }),
    entry('us', 'FFF', { ...priced, currency: 'CNY' }),
    entry('us', 'GGG', { ...priced, status: 'unconfirmed' }),
    entry('cn', '300001', { ...priced }),
  ], 'us', now);
  assert.deepEqual(sample.groups, [['Nasdaq', 2], ['NYSE', 1], ['NYSE MKT', 1]]);
  assert.deepEqual(rankMarketRows(sample, 'size', 'Nasdaq').rows.map(row => row.values.size), [120000, 80000]);
  assert.equal(rankMarketRows(sample, 'quantity', 'NYSE').rows[0].record.securityType, 'SPAC unit');
  assert.equal(rankMarketRows(sample, 'price').rows.length, 4);
  assert.equal(rankMarketRows(sample, 'size').rows.length, 3);
});
