import { ipoRecordStatus, ipoDate, ipoSourceUrl } from './ipo-seo.js';

export const IPO_MARKETS = [
  { id: 'us', label: '美股', currency: 'USD', timeZone: 'America/New_York' },
  { id: 'hk', label: '港股', currency: 'HKD', timeZone: 'Asia/Hong_Kong' },
  { id: 'cn', label: 'A 股', currency: 'CNY', timeZone: 'Asia/Shanghai' },
];

export const IPO_STATUS = {
  upcoming: '预计安排',
  subscription: '申购安排',
  priced: '已定价',
  listed: '已上市',
  unconfirmed: '待核实',
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const marketMap = new Map(IPO_MARKETS.map(market => [market.id, market]));
const dateFormats = new Map(IPO_MARKETS.map(market => [market.id, new Intl.DateTimeFormat('sv-SE', { timeZone: market.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })]));

export function ipoRoute(path) {
  const parts = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (parts[0] !== 'ipo' || parts.length > 3) return null;
  if (parts.length === 1) return { kind: 'overview' };
  if (parts.length === 2 && parts[1] === 'history') return { kind: 'history' };
  if (!marketMap.has(parts[1])) return null;
  return parts.length === 2 ? { kind: 'market', market: parts[1] } : { kind: 'detail', market: parts[1], id: parts[2] };
}

export function ipoMarket(id) {
  return marketMap.get(id);
}

export function formatDate(value) {
  return typeof value === 'string' && DATE_PATTERN.test(value) ? value : '—';
}

export function localDate(market, date = new Date()) {
  return (dateFormats.get(market) || dateFormats.get('cn')).format(date);
}

export function formatTimestamp(value, market) {
  if (!value) return '日期未收录';
  if (DATE_PATTERN.test(value)) return value;
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('zh-CN', { timeZone: ipoMarket(market)?.timeZone ?? 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
    : '日期未收录';
}

export function numberValue(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function money(value, currency, maximumFractionDigits = 3) {
  if (numberValue(value) === null) return '—';
  return `${currency ?? ''} ${value.toLocaleString('en-US', { maximumFractionDigits })}`.trim();
}

export function amount(value, currency) {
  if (numberValue(value) === null) return '—';
  if (Math.abs(value) >= 100_000_000) return `${currency ?? ''} ${(value / 100_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })} 亿`.trim();
  if (Math.abs(value) >= 10_000) return `${currency ?? ''} ${(value / 10_000).toLocaleString('en-US', { maximumFractionDigits: 2 })} 万`.trim();
  return money(value, currency);
}

export function percent(value) {
  return numberValue(value) === null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function offerPrice(record) {
  const currency = record.currency ?? ipoMarket(record.market)?.currency;
  if (numberValue(record.price) !== null) return money(record.price, currency);
  if (numberValue(record.priceLow) !== null && numberValue(record.priceHigh) !== null) {
    return record.priceLow === record.priceHigh
      ? money(record.priceLow, currency)
      : `${money(record.priceLow, currency)} – ${money(record.priceHigh)}`;
  }
  return '—';
}

export function minimumApplicationPrincipal(record) {
  if (record.market !== 'hk') return null;
  const shares = numberValue(record.minApplicationShares ?? (record.lotSizeBasis?.includes('最低申请') ? record.lotSize : null));
  const price = numberValue(record.price);
  const low = price ?? numberValue(record.priceLow);
  const high = price ?? numberValue(record.priceHigh);
  if (!(shares > 0 && low > 0 && high >= low)) return null;
  return { shares, low: shares * low, high: shares * high, isRange: low !== high };
}

export function recordStatus(record, now = new Date()) {
  return ipoRecordStatus(record.market, record, now);
}

export function recordEvents(record) {
  const singleDay = record.applyDate && record.applyDate === record.applyEndDate;
  const actualListing = recordStatus(record) === 'listed';
  const today = localDate(record.market);
  const expired = record.expectedDate && record.expectedDate < today;
  const expectedType = record.expectedDateKind === 'pricing' ? '定价' : record.expectedDateKind === 'listing' ? '上市' : '日程';
  const expectedDate = [record.listingDate, record.pricingDate, record.expectedPricingDate].includes(record.expectedDate) ? null : record.expectedDate;
  const expectedPricingDate = record.expectedPricingDate === record.pricingDate ? null : record.expectedPricingDate;
  const candidates = [
    [record.filingDate, '提交招股书', 'filed'],
    [record.prospectusDate !== record.filingDate ? record.prospectusDate : null, '招股书日期', 'filed'],
    [record.applyDate, singleDay ? '申购日' : '申购开始', 'subscription'],
    [singleDay ? null : record.applyEndDate, '申购截止', 'subscription'],
    [record.pricingDate, '定价', 'priced'],
    [record.listingDate, actualListing ? '上市' : '原上市日程', actualListing ? 'listed' : 'upcoming'],
    [expectedPricingDate, `${expectedPricingDate < today ? '原预计' : '预计'}定价`, 'upcoming'],
    [expectedDate, `${expired ? '原预计' : '预计'}${expectedType}`, 'upcoming'],
  ];
  return candidates.filter(([date]) => DATE_PATTERN.test(date ?? ''))
    .map(([date, label, type]) => ({ date, label, type, record }));
}

// Expand only the days visible in the month or exported week, even for a
// subscription that started in the preceding month. Milestones come first.
export function calendarEvents(events, dates) {
  const visible = new Set(dates.filter(Boolean));
  const result = events.filter(event => visible.has(event.date));
  for (const {record, type, date: start} of events) {
    if (type !== 'subscription' || start !== record.applyDate || !record.applyEndDate) continue;
    for (const date of visible) {
      if (start < date && date < record.applyEndDate) result.push({record,date,label:'申购中',type});
    }
  }
  return result.sort((a,b) => a.date.localeCompare(b.date));
}

const rowDate = record => record.listingDate || record.expectedDate || record.pricingDate || record.applyDate || record.expectedPricingDate || record.filingDate || record.prospectusDate || '';

export function isCurrentIssuance(record, now = new Date()) {
  const status = recordStatus(record, now);
  const today = localDate(record.market, now);
  return status === 'upcoming' || status === 'subscription' || (status === 'priced' && record.expectedDateKind === 'listing' && record.expectedDate >= today);
}

// A later quote, an old proposed listing date or a missing return cannot enter the denominator.
export function firstDayReturn(record, now = new Date()) {
  if (recordStatus(record, now) !== 'listed') return null;
  if (record.market === 'hk' && (ipoDate(record.firstDayAsOf) !== record.listingDate || !ipoSourceUrl(record.firstDaySourceUrl))) return null;
  return numberValue(record.firstDayGain);
}

export function marketStats(records, now = new Date()) {
  const today = localDate(records[0]?.market, now);
  const counts = { records: records.length, upcoming: 0, listed: 0, priced: 0, unconfirmed: 0, recent: 0, firstDaySamples: 0, positiveDay: 0 };
  const recentStart = new Date(`${today}T00:00:00Z`);
  recentStart.setUTCDate(recentStart.getUTCDate() - 29);
  const start = recentStart.toISOString().slice(0, 10);
  for (const record of records) {
    const status = recordStatus(record, now);
    if (status === 'listed') {
      counts.listed++;
      if (record.listingDate >= start && record.listingDate <= today) counts.recent++;
      if (firstDayReturn(record, now) !== null) {
        counts.firstDaySamples++;
        if (record.firstDayGain > 0) counts.positiveDay++;
      }
    } else if (isCurrentIssuance(record, now)) counts.upcoming++;
    else if (status === 'priced') counts.priced++;
    else counts.unconfirmed++;
  }
  return counts;
}

export function selectRecords(records, { search = '', status = 'all', market = '', order = 'latest', history = false, performance = 'all', days = 0, month = '', to = '' } = {}, now = new Date()) {
  const query = search.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const hkCode = /^(?:hk[.:]?)?\d{1,5}(?:\.hk)?$/.test(query) ? query.replace(/\D/g,'').padStart(5,'0') : '';
  const [textKey, direction] = order.split('-');
  const cutoff = new Map();
  if (days > 0) for (const {id} of IPO_MARKETS) {
    const date = new Date((ipoDate(to) || localDate(id,now))+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - days + 1);
    cutoff.set(id,date.toISOString().slice(0,10));
  }
  const byGain = order === 'gain-desc' || order === 'gain-asc';
  const gains = new Map();
  return records.filter(record => {
    const current = recordStatus(record, now);
    if (history && to && record.listingDate > to) return false;
    if (history && days > 0 && record.listingDate < cutoff.get(record.market)) return false;
    if (history && month && !record.listingDate?.startsWith(month+'-')) return false;
    if (history && current !== 'listed') return false;
    if (market && market !== record.market) return false;
    if (status === 'pipeline' && !isCurrentIssuance(record, now)) return false;
    if (status === 'issuance' && (!['priced','listed'].includes(current) || !(record.price>0))) return false;
    if (!['all', 'pipeline', 'issuance'].includes(status) && current !== status) return false;
    if (byGain) gains.set(record,firstDayReturn(record,now));
    if (performance !== 'all') {
      if (current !== 'listed') return false;
      const gain = firstDayReturn(record,now);
      const outcome = gain === null ? 'missing' : gain > 0 ? 'positive' : gain < 0 ? 'negative' : 'flat';
      if (outcome !== performance) return false;
    }
    return !query || (record.market === 'hk' && hkCode === record.symbol) ||
      [record.name, record.symbol, ...(record.aliases || []), record.industry, record.exchange, record.board, record.securityType, record.fullName, record.applyCode, record.underwriter, record.mainBusiness].some(value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g,'').includes(query));
  }).sort((a,b) => {
    if (textKey==='market' || textKey==='name') {
      const comparison = String(a[textKey] || '').localeCompare(String(b[textKey] || ''),'zh-CN');
      if (comparison) return direction==='asc' ? comparison : -comparison;
    }
    if (byGain) {
      const left = gains.get(a), right = gains.get(b);
      if (left !== right) {
        if (left === null || right === null) return left === null ? 1 : -1;
        return order === 'gain-desc' ? right-left : left-right;
      }
    }
    if (order !== 'oldest') return rowDate(b).localeCompare(rowDate(a)) || String(a.name).localeCompare(String(b.name));
    return rowDate(a).localeCompare(rowDate(b)) || String(a.name).localeCompare(String(b.name));
  });
}

export function normaliseSnapshot(snapshot, market) {
  if (snapshot?.market !== market || !Array.isArray(snapshot.records)) throw new Error('快照格式无效');
  return { ...snapshot, records: snapshot.records.filter(row => row && typeof row.id === 'string' && typeof row.name === 'string').map(row => ({ ...row, market, currency: row.currency ?? ipoMarket(market).currency })) };
}

export function monthCells(month) {
  const date = new Date(`${month}-01T00:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2,'0')}`)];
}

export function shiftMonth(month, delta) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function calculateHkCost({ price, lotSize, lots, financing, annualRate, days, fees }) {
  if ([price, lotSize, lots, financing, annualRate, days, fees].some(value => value === '' || value === null || value === undefined)) return null;
  const [p, shares, quantity, margin, rate, duration, other] = [price, lotSize, lots, financing, annualRate, days, fees].map(Number);
  if (![p,shares,quantity,margin,rate,duration,other].every(Number.isFinite) || p <= 0 || shares <= 0 || !Number.isInteger(shares) || quantity <= 0 || !Number.isInteger(quantity) || margin < 0 || margin > 100 || rate < 0 || duration < 0 || !Number.isInteger(duration) || other < 0) return null;
  const principal = p * shares * quantity;
  const loan = principal * margin / 100;
  const interest = loan * rate / 100 * duration / 365;
  const cash = principal - loan + interest + other;
  if (![principal, loan, interest, cash].every(Number.isFinite)) return null;
  return { principal, loan, interest, other, cash };
}
