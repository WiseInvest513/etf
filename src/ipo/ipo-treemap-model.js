import { usdTerms } from './us-offering-model.js';
import { firstDayReturn, localDate, numberValue } from './ipo-model.js';
import { ipoDate, ipoDetailPath, ipoRecordStatus, ipoSourceUrl } from './ipo-seo.js';

const SAMPLE_SIZE = 30;

function sizeOf(record, market) {
  const expectedCurrency = market === 'hk' ? 'HKD' : market === 'us' ? 'USD' : 'CNY';
  if (record.currency && record.currency !== expectedCurrency) return null;
  const price = numberValue(record.price);
  const shares = numberValue(record.sharesOffered);
  const size = market === 'hk' ? numberValue(record.offerAmount) : price > 0 && shares > 0 ? price * shares : null;
  return Number.isFinite(size) && size > 0 ? size : null;
}

function quoteDateOf(record, today) {
  const asOf = ipoDate(record.latestPriceAsOf);
  return asOf && asOf >= record.listingDate && asOf <= today && numberValue(record.latestPrice) > 0 && numberValue(record.price) > 0 && ipoSourceUrl(record.latestPriceSourceUrl)
    ? asOf : null;
}

// Individual pages use the same quote rules as the comparative map, without
// requiring another issuer to have a close on that date.
export function issuePerformance(record, now = new Date()) {
  const listed = ipoRecordStatus(record.market, record, now) === 'listed';
  const asOf = listed ? quoteDateOf(record, localDate(record.market, now)) : null;
  return {
    first: firstDayReturn(record,now),
    close: asOf ? record.latestPrice : null,
    asOf,
    gain: asOf ? (record.latestPrice / record.price - 1) * 100 : null,
  };
}

// US pricing documents can predate listing confirmation by days or months.
// Compare priced offers by exchange, never by an inferred opening return.
function usPricingSample(records, now) {
  const rows = [];
  const seen = new Set();
  for (const record of records) {
    if (record.market !== 'us' || seen.has(record.id) || !['priced','listed'].includes(ipoRecordStatus('us',record,now))) continue;
    const href = ipoDetailPath('us',record,now);
    const terms = usdTerms(record);
    const size = terms?.gross?.[0];
    const date = ipoDate(record.pricingDate) || ipoDate(record.filingDate) || ipoDate(record.prospectusDate) || ipoDate(record.expectedDate) || ipoDate(record.listingDate);
    if (!href || !date || !(size > 0) || !(numberValue(record.price) > 0)) continue;
    const label = record.pricingDate ? '定价' : record.filingDate || record.prospectusDate ? '文件' : record.expectedDate ? '原预计' : '上市';
    const tone = /nasdaq/i.test(record.exchange) ? 'nasdaq' : /nyse|new york stock exchange/i.test(record.exchange) ? 'nyse' : 'other';
    rows.push({ record, date, label, size, gain:null, tone, href });
    seen.add(record.id);
  }
  rows.sort((a,b) => b.date.localeCompare(a.date) || b.size-a.size);
  const sample = rows.slice(0,SAMPLE_SIZE);
  return { rows:sample, quoteDate:null, total:sample.reduce((sum,row)=>sum+row.size,0), dates:[sample.at(-1)?.date,sample[0]?.date] };
}

export function buildIssuanceSample(records, market, metric, now = new Date()) {
  if (market === 'us' && metric !== 'listed-day') return usPricingSample(records,now);
  const today = localDate(market, now);
  const recent = records.filter(record => record.market === market && ipoRecordStatus(market, record, now) === 'listed')
    .sort((a,b) => b.listingDate.localeCompare(a.listingDate) || String(a.symbol ?? '').localeCompare(String(b.symbol ?? ''))).slice(0, SAMPLE_SIZE);
  const quoteDate = market === 'hk' ? recent.map(record => quoteDateOf(record, today)).filter(Boolean).sort().at(-1) ?? null : null;
  const rows = recent.map(record => {
    let gain = null;
    if (market === 'hk' && metric === 'since-issue') {
      if (quoteDate && quoteDateOf(record, today) === quoteDate) gain = (record.latestPrice / record.price - 1) * 100;
    } else {
      gain = firstDayReturn(record,now);
    }
    const tone = gain === null ? 'missing' : gain > 0 ? 'up' : gain < 0 ? 'down' : 'flat';
    return { record, size: sizeOf(record, market), gain, tone, href: ipoDetailPath(market, record, now) };
  });
  return { rows, quoteDate, total: rows.reduce((sum,row) => sum + (row.size ?? 0), 0), dates: [recent.at(-1)?.listingDate, recent[0]?.listingDate] };
}

// Squarify the rectangles into strips, preserving each issue's share of the total amount.
function worstAspect(row, side) {
  const areas = row.map(item => item.area);
  const sum = areas.reduce((total,area) => total + area, 0);
  return Math.max(side * side * Math.max(...areas) / (sum * sum), sum * sum / (side * side * Math.min(...areas)));
}

export function layoutIssuanceTiles(rows, width, height) {
  const eligible = rows.filter(row => row.size > 0).sort((a,b) => b.size - a.size);
  const total = eligible.reduce((sum,row) => sum + row.size, 0);
  if (!Number.isFinite(total) || !total || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return [];
  const pending = eligible.map(row => ({ ...row, area: row.size / total * width * height }));
  const result = [];
  let x = 0, y = 0, w = width, h = height;
  while (pending.length) {
    const row = [pending.shift()];
    const side = Math.min(w,h);
    while (pending.length && worstAspect([...row,pending[0]], side) <= worstAspect(row, side)) row.push(pending.shift());
    const area = row.reduce((sum,item) => sum + item.area, 0);
    if (w >= h) {
      const stripWidth = area / h;
      let cursor = y;
      for (const item of row) {
        const itemHeight = item.area / stripWidth;
        result.push({ ...item, x, y: cursor, w: stripWidth, h: itemHeight });
        cursor += itemHeight;
      }
      x += stripWidth;
      w -= stripWidth;
    } else {
      const stripHeight = area / w;
      let cursor = x;
      for (const item of row) {
        const itemWidth = item.area / stripHeight;
        result.push({ ...item, x: cursor, y, w: itemWidth, h: stripHeight });
        cursor += itemWidth;
      }
      y += stripHeight;
      h -= stripHeight;
    }
  }
  return result;
}

const RETURN_KEY = 'wiseticks-ipo-map-return';
export function rememberMapReturn(selection) {
  try { sessionStorage.setItem(RETURN_KEY, JSON.stringify(selection)); } catch { /* optional in private browsing */ }
}

export function readMapReturn() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(RETURN_KEY));
    if (!saved || !['hk','cn','us'].includes(saved.market) ||
      !['/ipo','/ipo/history','/ipo/'+saved.market].includes(saved.origin) ||
      typeof saved.detail !== 'string' || !saved.detail.startsWith('/ipo/'+saved.market+'/') ||
      !(saved.market === 'us' && saved.metric!=='listed-day' ? ['all','nasdaq','nyse','other'] : ['all','up','down','flat','missing']).includes(saved.filter) ||
      !['first-day','since-issue','listed-day'].includes(saved.metric)) return null;
    return saved;
  } catch { return null; }
}
