import { issueUnit } from './ipo-security.js';
import { numberValue, recordStatus } from './ipo-model.js';
import { ipoDetailPath, ipoSourceUrl } from './ipo-seo.js';

function positive(value) {
  return numberValue(value) > 0 ? value : null;
}

export function usdTerms(record) {
  if (record.market !== 'us' || record.currency !== 'USD') return null;
  const price = positive(record.price);
  const low = price ?? positive(record.priceLow);
  const high = price ?? positive(record.priceHigh);
  const prices = low && high >= low ? [low, high] : null;
  const quantity = positive(record.sharesOffered);
  const amount = positive(record.offerAmount);
  const gross = amount ? [amount, amount] : prices && quantity ? prices.map(p => p * quantity) : null;
  return {
    prices, quantity,
    gross: gross?.every(Number.isFinite) ? gross : null,
    estimated: !amount,
    unit: issueUnit(record),
  };
}

export function allocationCost(terms, input) {
  const n = Number(input);
  if (!terms?.prices || !/^[0-9]+$/.test(input) || !Number.isSafeInteger(n) || n <= 0 ||
    (terms.quantity && n > terms.quantity) || terms.prices[1] * n > Number.MAX_SAFE_INTEGER) return null;
  return terms.prices.map(p => p * n);
}

// In a raw SEC filing URL the archive directory identifies the issuer.
// The accession number may instead begin with a filing agent's CIK.
export function filingReference(url) {
  const match = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d+)\/(\d{10}-\d{2}-\d{6})\.txt$/i.exec(ipoSourceUrl(url));
  return match ? { cik: match[1], accession: match[2] } : null;
}

function boardOf(record) {
  return (record.exchange || '').trim().toUpperCase()
    .replace(/^NEW YORK STOCK EXCHANGE$/, 'NYSE')
    .replace(/^NASDAQ (CAPITAL|GLOBAL|GLOBAL SELECT) MARKET$/, 'NASDAQ $1');
}

function exchangeOf(record) {
  const board = boardOf(record);
  return board.startsWith('NASDAQ ') ? 'NASDAQ' : board;
}

export function usScopes(record) {
  const exchange = exchangeOf(record);
  return [
    ...(exchange !== boardOf(record) ? [{ id: 'board', label: '同板块', matches: r => boardOf(r) === boardOf(record) }] : []),
    ...(exchange ? [{ id: 'exchange', label: '同交易所', matches: r => exchangeOf(r) === exchange }] : []),
    { id: 'all', label: '全美股', matches: () => true },
  ];
}

const BANDS = [
  ['不足 1,000 万', 10_000_000],
  ['1,000–5,000 万', 50_000_000],
  ['5,000 万–1 亿', 100_000_000],
  ['1 亿–5 亿', 500_000_000],
  ['5 亿及以上', Infinity],
];

export function offeringCohort(record, records, scope, now = new Date()) {
  const stage = recordStatus(record, now);
  const target = usdTerms(record)?.gross?.[0];
  if (!['priced', 'listed'].includes(stage) || !target || !(positive(record.price) || positive(record.offerAmount))) return null;
  const bands = BANDS.map(([label]) => ({ label, count: 0 }));
  const seen = new Set();
  const rows = [];
  for (const other of [record, ...records]) {
    if (other.market !== 'us' || seen.has(other.id) || !scope.matches(other) || recordStatus(other, now) !== stage) continue;
    const usd = usdTerms(other)?.gross?.[0];
    if (!usd || !(positive(other.price) || positive(other.offerAmount))) continue;
    const href = ipoDetailPath('us', other, now);
    if (!href) continue;
    seen.add(other.id);
    const band = BANDS.findIndex(([, upper]) => usd < upper);
    bands[band].count++;
    rows.push({ record: other, href, usd, band });
  }
  const current = rows.find(r => r.record.id === record.id);
  if (!current) return null;
  rows.sort((a, b) => a.usd - b.usd);
  const midpoint = Math.floor(rows.length / 2);
  const median = rows.length % 2 ? rows[midpoint].usd : (rows[midpoint - 1].usd + rows[midpoint].usd) / 2;
  const peers = rows.filter(r => r !== current).sort((a,b) => Math.abs(a.usd - target) - Math.abs(b.usd - target));
  return { bands, current, median, peers, total: rows.length, stage };
}
