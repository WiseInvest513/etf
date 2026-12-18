import { ipoMarket, numberValue, recordStatus } from './ipo-model.js';
import { ipoDetailPath } from './ipo-seo.js';
import { issuePerformance } from './ipo-treemap-model.js';
import { usdTerms } from './us-offering-model.js';

export function exchangeGroup(value) {
  const exchange = String(value ?? '').trim();
  if (/^nasdaq\b/i.test(exchange)) return 'Nasdaq';
  if (/^(?:NYSE|New York Stock Exchange)$/i.test(exchange)) return 'NYSE';
  return exchange;
}

const positive = value => numberValue(value) > 0 ? value : null;

function comparisonValues(record, now) {
  const price = positive(record.price);
  if (record.market === 'us') {
    const terms = usdTerms(record);
    return { price, first:issuePerformance(record,now).first, firstClose:positive(record.firstDayClose), quantity: terms?.quantity ?? null, size: terms?.gross?.[0] ?? null };
  }

  const { first, gain, close, asOf } = issuePerformance(record, now);
  const multiple = numberValue(record.subscriptionMultiple);
  const common = { price, first, multiple: multiple >= 0 ? multiple : null };
  if (record.market === 'hk') {
    return {
      ...common, gain, close, asOf,
      firstClose: first === null ? null : positive(record.firstDayClose),
      size: positive(record.offerAmount),
    };
  }

  const issuePE = positive(record.issuePE);
  const industryPE = positive(record.industryPE);
  const ballot = numberValue(record.ballotRate);
  return {
    ...common, issuePE, industryPE,
    premium: issuePE && industryPE ? numberValue((issuePE / industryPE - 1) * 100) : null,
    ballot: ballot >= 0 && ballot <= 100 ? ballot : null,
    opening: numberValue(record.firstDayOpenPremium),
  };
}

// All comparisons use the same set of source-backed detail pages as the main table.
export function buildMarketSample(records, market, now = new Date()) {
  const currency = ipoMarket(market)?.currency;
  const rows = [];
  const counts = new Map();
  let asOf = '';
  for (const record of records) {
    if (record.market !== market || (record.currency && record.currency !== currency)) continue;
    const status = recordStatus(record, now);
    if (status !== 'listed' && !(market === 'us' && status === 'priced')) continue;
    const values = comparisonValues(record, now);
    if (market === 'us' && !values.price) continue;
    const href = ipoDetailPath(market, record, now);
    if (!href) continue;
    if (values.asOf && values.asOf > asOf) asOf = values.asOf;
    const group = (market === 'us' ? exchangeGroup(record.exchange) : record.board) || '未分类';
    rows.push({ record, href, values, group });
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  // Use one trading session for all boards, including the return beside issue size.
  if (asOf) {
    for (const { values } of rows) {
      if (values.asOf !== asOf) values.gain = values.close = null;
    }
  }
  const groups = Array.from(counts).sort((a, b) => b[1] - a[1]);
  return { rows, groups, asOf };
}

export function rankMarketRows(sample, metric, group, ascending) {
  const subset = group ? sample.rows.filter(row => row.group === group) : sample.rows;
  const rows = subset.filter(({ values }) => numberValue(values[metric]) !== null);
  rows.sort((a, b) => (ascending ? 1 : -1) * (a.values[metric] - b.values[metric])
    || String(b.record.listingDate || '').localeCompare(a.record.listingDate || '')
    || a.record.symbol.localeCompare(b.record.symbol));
  return { rows, asOf: sample.asOf, total: subset.length };
}
