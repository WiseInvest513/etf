import test from 'node:test';
import assert from 'node:assert/strict';
import { applySecurity, issueUnit } from './ipo-security.js';
import { ipoDetailPath } from './ipo-seo.js';
import { offerPrice } from './ipo-model.js';
import { usdTerms } from './us-offering-model.js';

const us = (id, symbol) => ({ market: 'us', id, symbol, currency: 'USD' });

test('PS remains indexable without the price or size of the combined PSUS offer', () => {
  const row = {
    ...us('1299328-117295', 'PS'), name: 'PERSHING SQUARE INC.', status: 'priced',
    source: 'Nasdaq IPO Calendar', sourceUrl: 'https://www.nasdaq.com/market-activity/ipos',
    price: 50, priceLow: 50, priceHigh: 50, sharesOffered: 40_516_960, offerAmount: 2_025_848_000,
    expectedDate: '2026-04-29', expectedDateKind: 'pricing', pricingConfirmedByCategory: true,
    legacyDateUnverified: true, firstDayGain: -51.6,
  };
  applySecurity(row);
  assert.equal(offerPrice(row), '—');
  assert.equal(usdTerms(row).gross, null);
  assert.equal(row.sharesOffered, 8_103_392);
  assert.equal(row.firstDayGain, undefined);
  assert.equal(row.listingDate, '2026-04-29');
  assert.match(row.securityNote, /PSUS/);
  assert.match(row.securitySourceUrl, /424b4/);
  assert.equal(issueUnit(row), '股');
  assert.equal(ipoDetailPath('us', row, new Date('2026-05-01T15:00:00Z')), '/ipo/us/1299328-117295');
});

test('the ADS security is the price basis even for non-1:1 depositary ratios', () => {
  const rows = [
    ['1391441-118480', 'SKHY'], ['1296149-110137', 'AERO'], ['1308720-111481', 'YB'],
    ['1311277-117171', 'GMTL'], ['1367884-117013', 'PAYP'], ['1363982-116724', 'AGMB'],
    ['1370912-117258', 'MWC'], ['1317469-112271', 'LFS'], ['1324913-112960', 'LAWR'],
    ['1338224-114249', 'YMT'], ['1328412-113303', 'POM'],
  ];
  for (const [id, symbol] of rows) {
    const row = us(id, symbol);
    applySecurity(row);
    assert.equal(issueUnit(row), '份 ADS');
    assert.match(row.securitySourceUrl, /^https:\/\/www\.sec\.gov\/Archives\//);
    assert.match(row.securityNote, /ADS/);
  }
  const sk = { ...us(...rows[0]), price: 149, sharesOffered: 177_900_000 };
  applySecurity(sk);
  assert.match(sk.securityNote, /10 份 ADS 对应 1 股/);
  assert.equal(usdTerms(sk).gross[0], 149 * 177_900_000);
});

test('two AACIU offerings use their own filings, not just their shared symbol', () => {
  const rows = [us('1353693-115759', 'AACIU'), us('1330102-113426', 'AACIU'),
    us('sec-0001104659-26-137940', 'KACQU'), us('1382534-117724', 'EWAVU')];
  for (const row of rows) {
    applySecurity(row);
    assert.equal(issueUnit(row), '单位');
    assert.match(row.securitySourceUrl, /^https:\/\/www\.sec\.gov\//);
    assert.ok(row.securityNote);
  }
  assert.notEqual(rows[0].securitySourceUrl, rows[1].securitySourceUrl);
  assert.match(rows[0].securityNote, /Armada III/);
  assert.match(rows[1].securityNote, /Armada II/);
});

test('NYSE unit quotes must match the full issuer, offering and traded ticker', () => {
  const raw = { ...us('1390194-118368', "AAC'U"), exchange: 'NYSE', name: 'Ares Acquisition Corp III',
    price: 10, legacyDateUnverified: true, expectedDate: '2026-06-30' };
  const url = 'https://query1.finance.yahoo.com/v8/finance/chart/AAC-UN?range=2y';
  const quote = { ...raw, listingSourceUrl: url, listingDate: raw.expectedDate,
    milestones: { 1: { date: raw.expectedDate, sourceUrl: url, close: 10.01 } } };
  const matched = { ...raw };
  applySecurity(matched, quote);
  assert.equal(issueUnit(matched), '单位');
  assert.equal(matched.securitySourceUrl, url);
  for (const mismatch of [{ id: 'other' }, { name: 'Ares Acquisition Corp II' }, { price: 20 },
    { currency: 'CAD' }, { listingDate: '2025-01-03' }, { milestones: {} },
    { listingSourceUrl: url.replace('AAC-UN', 'AAC') }, { listingSourceUrl: 'javascript:unsafe' }]) {
    const row = { ...raw };
    applySecurity(row, { ...quote, ...mismatch });
    assert.deepEqual(row, raw);
  }
});

test('a ticker suffix, issuer name or round price alone does not establish the security type', () => {
  for (const row of [
    { ...us('other', 'AACIU'), price: 10, name: 'Acquisition Corp' },
    us('other', 'SKHY'), us('1391441-118480', 'OTHER'), us('other', 'PS'),
  ]) {
    applySecurity(row);
    assert.equal(issueUnit(row), '份');
    assert.equal(row.securityType, undefined);
  }
  const lis = us('sec-0001493152-26-057152', 'LIS');
  applySecurity(lis);
  assert.equal(issueUnit(lis), '股');
  assert.equal(issueUnit({ market: 'us', securityType: 'Class A common stock' }), '股');
  assert.equal(issueUnit({ market: 'cn' }), '股');
  assert.equal(issueUnit({ market: 'hk', securityType: 'ADS' }), '股');
});
