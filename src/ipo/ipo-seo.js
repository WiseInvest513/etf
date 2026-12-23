import { issueUnit } from './ipo-security.js';
// Shared route and indexability rules for the browser, prerenderer and sitemap.
export const IPO_PAGE_META = [
  { path: '/ipo', heading: 'IPO 日历与新股研究', title: '美股、港股、A 股 IPO 日历与新股研究 - WiseTicks', description: '查看三大市场 IPO 日历、发行条款、申购与上市安排，按市场检索已收录新股和历史数据，核对信息来源及披露时间。' },
  { path: '/ipo/us', heading: '美股 IPO 日历与发行资料', title: '美股 IPO 日历、定价与发行规模对比 - WiseTicks', description: '按交易所比较美股新股发行价格、发行数量与美元发行规模。查看定价文件和上市进度，按获配数量试算金额。' },
  { path: '/ipo/hk', heading: '港股 IPO 日历与申购资料', title: '港股 IPO 日历：新股申购、上市与发行资料 - WiseTicks', description: '查看香港市场 IPO 申购及上市安排，查询最低申请股数、公开认购倍数、首日涨跌及有日期的后续收盘价，按融资条件试算申购成本。' },
  { path: '/ipo/cn', heading: 'A 股 IPO 日历与发行资料', title: 'A 股 IPO 日历：新股申购、上市与发行资料 - WiseTicks', description: '查看上海、深圳和北京市场已收录新股的申购日、上市日、发行价和板块，对照网上中签率、申购倍数、发行市盈率与行业市盈率。' },
  { path: '/ipo/history', heading: 'IPO 历史与上市后跟踪', title: 'IPO 历史首日涨幅趋势、打新胜率与破发统计 - WiseTicks', description: '按市场和上市时间看新股首日涨幅趋势、打新胜率与破发家数，逐月或逐只对照。胜率按有首日数据的新股中收盘高于发行价的比例计算。' },
];

export const IPO_SEO_MARKETS = ['us', 'hk', 'cn'];
const MARKET_LABELS = { us: '美股', hk: '港股', cn: 'A 股' };
const TIME_ZONES = { us: 'America/New_York', hk: 'Asia/Hong_Kong', cn: 'Asia/Shanghai' };
const DATE_FORMATTERS = Object.fromEntries(Object.entries(TIME_ZONES).map(([market, timeZone]) => [market, new Intl.DateTimeFormat('sv-SE', { timeZone })]));

export function ipoDate(value) {
  if (typeof value !== 'string') return null;
  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const instant = new Date(date);
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === date ? date : null;
}

export function ipoSourceUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function ipoMarketLabel(market) {
  return MARKET_LABELS[market] || '';
}

export function ipoNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// Keep expired indicative schedules distinct from confirmed listing events.
export function ipoRecordStatus(market, record, now = new Date()) {
  if (!IPO_SEO_MARKETS.includes(market)) return 'unconfirmed';
  const today = DATE_FORMATTERS[market].format(now);
  const listingDate = ipoDate(record?.listingDate);
  const expectedDate = ipoDate(record?.expectedDate);
  const applyDate = ipoDate(record?.applyDate);
  const endDate = ipoDate(record?.applyEndDate) || applyDate;
  const futureSchedule = [expectedDate, applyDate, listingDate, ipoDate(record?.expectedPricingDate)].some(date => date && date >= today);
  switch (record?.status) {
    case 'listed': return listingDate && listingDate <= today ? 'listed' : 'unconfirmed';
    case 'priced': return 'priced';
    case 'subscription': return endDate && endDate >= today ? 'subscription' : futureSchedule ? 'upcoming' : 'unconfirmed';
    case 'upcoming': return futureSchedule ? 'upcoming' : 'unconfirmed';
    default: return 'unconfirmed';
  }
}

export function ipoStatusLabel(market, record, now = new Date()) {
  const status = ipoRecordStatus(market, record, now);
  if (status === 'priced' && record.legacyDateUnverified) return '定价分类记录（实际日期待核实）';
  if (status === 'unconfirmed' && ipoDate(record.applyEndDate) && ipoDate(record.applyEndDate) < DATE_FORMATTERS[market].format(now)) {
    return '申购已截止，上市待确认';
  }
  if (status === 'upcoming') {
    const today = DATE_FORMATTERS[market].format(now);
    const endDate = ipoDate(record.applyEndDate);
    const expectedDate = ipoDate(record.expectedDate);
    const expectedPricing = ipoDate(record.expectedPricingDate);
    if (endDate && endDate < today) {
      if (expectedDate && expectedDate >= today && record.expectedDateKind === 'listing') return '申购已截止，预计上市';
      if ((expectedPricing && expectedPricing >= today) || (expectedDate && expectedDate >= today && record.expectedDateKind === 'pricing')) return '申购已截止，预计定价';
    }
  }
  const labels = { listed: '已确认上市', upcoming: '预计安排', subscription: '申购安排', priced: '已定价', unconfirmed: '状态待确认' };
  return labels[status];
}

function knownIpoSymbol(market, value) {
  if (typeof value !== 'string') return false;
  const symbol = value.trim().toUpperCase();
  if (market === 'hk') return /^\d{5}$/.test(symbol) && symbol !== '00000';
  if (market === 'cn') return /^\d{6}$/.test(symbol) && symbol !== '000000';
  return /^[A-Z][A-Z0-9.'-]{0,14}$/.test(symbol) && !['TBD', 'TBA', 'UNKNOWN', 'PENDING', 'NONE', 'NULL', 'N.A.', 'NAN'].includes(symbol);
}

export function isIndexableIpoRecord(market, record) {
  if (!IPO_SEO_MARKETS.includes(market) || !record || typeof record.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(record.id)) return false;
  if (typeof record.name !== 'string' || !record.name.trim() || !knownIpoSymbol(market, record.symbol)) return false;
  if (!record.source || !ipoSourceUrl(record.sourceUrl)) return false;
  // A permanent route describes the issuance. Only the display status depends on today's date.
  const dated = [record.expectedDate, record.applyDate, record.applyEndDate, record.pricingDate,
    record.expectedPricingDate, record.filingDate, record.prospectusDate, record.listingDate].some(ipoDate);
  const terms = [record.price, record.priceLow, record.priceHigh, record.sharesOffered,
    record.offerAmount, record.lotSize, record.minApplicationShares].some(value => ipoNumber(value) > 0);
  const results = ipoDate(record.listingDate) && (
    [record.firstDayGain, record.subscriptionMultiple, record.ballotRate].some(value => ipoNumber(value) !== null)
    || (ipoNumber(record.latestPrice) > 0 && ipoDate(record.latestPriceAsOf))
  );
  return dated && Boolean(terms || results);
}

export function ipoDetailPath(market, record) {
  return isIndexableIpoRecord(market, record) ? `/ipo/${market}/${record.id}` : null;
}

export function listIpoSnapshots(snapshots = {}) {
  return (Array.isArray(snapshots) ? snapshots : IPO_SEO_MARKETS.map(market => snapshots[market]))
    .filter(snapshot => snapshot && IPO_SEO_MARKETS.includes(snapshot.market) && Array.isArray(snapshot.records));
}

function ipoRecordMeta(market, record, now) {
  const path = ipoDetailPath(market, record, now);
  if (!path) return null;
  const heading = `${record.name}（${record.symbol}）IPO 发行资料`;
  const today = DATE_FORMATTERS[market].format(now);
  const expectedKind = record.expectedDateKind === 'pricing' ? '定价' : record.expectedDateKind === 'listing' ? '上市' : '日程';
  const expectedLabel = `${record.expectedDate < today ? '原预计' : '预计'}${expectedKind}`;
  const expectedPricingLabel = `${record.expectedPricingDate < today ? '原预计' : '预计'}定价`;
  const schedule = [
    [record.listingDate, ipoRecordStatus(market, record, now) === 'listed' ? '上市日期' : '原上市日程'],
    [record.expectedDate, expectedLabel], [record.applyDate, '申购开始'], [record.pricingDate, '定价日期'],
    [record.filingDate, '提交招股书'], [record.prospectusDate, '招股书日期'], [record.expectedPricingDate, expectedPricingLabel],
  ].find(([value]) => ipoDate(value));
  const date = schedule ? `${schedule[1]} ${ipoDate(schedule[0])}` : '';
  const marketName = ipoMarketLabel(market);
  const status = ipoRecordStatus(market, record, now);
  const listed = status === 'listed';
  const code = record.currency || {hk:'HKD',us:'USD',cn:'CNY'}[market];
  const fmt = n => n.toLocaleString('zh-CN',{maximumFractionDigits:3});
  const low = record.price || record.priceLow, high = record.price || record.priceHigh;
  const price = low && high ? code+' '+fmt(low)+(high!==low?'–'+fmt(high):'') : '';
  const unit = record.securityType==='SPAC unit' ? 'SPAC 单位' : issueUnit({...record,market});
  const first = listed && (market!=='hk' || (record.firstDayAsOf===record.listingDate && ipoSourceUrl(record.firstDaySourceUrl))) ? ipoNumber(record.firstDayGain) : null;
  const result = first===null ? '' : '首日'+(first>0 ? '上涨' : first<0 ? '下跌' : '平盘')+(first===0?'':Math.abs(first).toFixed(2)+'%');
  const terms = record.symbol==='PS' && record.securityNote ? ['PS 随 PSUS 获配，无独立发行价'] : [];
  const pending = status === 'unconfirmed' ? ipoStatusLabel(market, record, now) : '';
  const closed = pending && ipoDate(record.applyEndDate) && record.applyEndDate < today;
  if (pending) terms.push(closed ? record.applyEndDate + ' 申购已截止，上市待确认' : pending);
  if (price) terms.push((record.price?'发行价 ':market==='us' ? '拟发行价 ' : '招股价 ')+price+(unit==='SPAC 单位'?' / SPAC 单位':''));
  if (market==='us' && record.sharesOffered>0) {
    terms.push('发行 '+fmt(record.sharesOffered)+' '+unit);
    const estimate = record.price * record.sharesOffered;
    if (estimate>0) terms.push('估算发行规模 USD '+(estimate>=1e8 ? fmt(estimate/1e8)+' 亿' : fmt(estimate/1e4)+' 万'));
  }
  if (!listed && !closed && record.applyEndDate) terms.push('申购截止 '+record.applyEndDate);
  if (market==='hk' && !listed && record.minApplicationShares && high) {
    terms.push('最低申请 '+fmt(record.minApplicationShares)+' 股，按'+(low===high?'招股价':'上限价')+'计算本金 '+code+' '+fmt(record.minApplicationShares*high)+'（未含费用）');
  }
  if (market==='cn' && ipoNumber(record.ballotRate)!==null) terms.push('网上中签率 '+record.ballotRate.toFixed(4)+'%');
  if (listed) terms.push('首个交易日 '+record.listingDate,result);
  else {
    if (date && !(closed && record.applyDate === record.applyEndDate && date.startsWith('申购开始'))) terms.push(date);
    if (market==='us' && !closed) terms.push('实际上市日待核实');
  }
  const summary = (terms.filter(Boolean).join('，') || ipoStatusLabel(market,record,now))+'。';
  const description = record.name+'（'+record.symbol+'）'+marketName+' IPO，'+summary;
  const highlight = listed ? [price && '发行价 '+price,result || date] :
    [price && (record.price?'发行价 ':market==='us'?'拟发行价 ':'招股价 ')+price,
      closed ? record.applyEndDate + ' 申购截止，上市待确认' : record.applyEndDate ? '申购截止 '+record.applyEndDate : date];
  if (pending && !closed) highlight.unshift(pending);
  const title = record.name+'（'+record.symbol+'）'+marketName+' IPO '+highlight.filter(Boolean).join('、')+' - WiseTicks';
  return { path, heading, title, description, summary, market, record };
}

export function getIpoDetailPages(snapshots, now = new Date()) {
  const pages = new Map();
  for (const snapshot of listIpoSnapshots(snapshots)) {
    for (const record of snapshot.records) {
      const meta = ipoRecordMeta(snapshot.market, record, now);
      if (meta && !pages.has(meta.path)) pages.set(meta.path, meta);
    }
  }
  return [...pages.values()];
}

export function getIpoPageMeta(route, snapshots, now = new Date()) {
  const normalized = typeof route === 'string' ? route.replace(/\/$/, '') : '';
  const fixed = IPO_PAGE_META.find(page => page.path === normalized);
  if (fixed) return fixed;
  const match = /^\/ipo\/(us|hk|cn)\/([a-zA-Z0-9][a-zA-Z0-9._-]{0,127})$/.exec(normalized);
  if (!match) return null;
  const [, market, id] = match;
  const snapshot = listIpoSnapshots(snapshots).find(item => item.market === market);
  const record = snapshot?.records.find(item => item.id === id);
  return record ? ipoRecordMeta(market, record, now) : null;
}
