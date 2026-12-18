import { mainSiteOrigin } from '../navigation/main-site.js';
import { verifiedLogos } from './ipo-logos.js';
import { applySecurity } from './ipo-security.js';
import { ipoDate, ipoDetailPath, ipoSourceUrl } from './ipo-seo.js';
import { firstDayReturn, localDate, normaliseSnapshot, recordStatus } from './ipo-model.js';

const research = {
  'us:377538-118108': {
    aliases: ['SpaceX', '太空探索技术公司'], industry: '航空航天', mainBusiness: '开发运载火箭、航天器及星链卫星通信服务。',
    profileSourceUrl: 'https://www.spacex.com/', guide: 'buy-spacex-stock', hold: 'SPCX',
  },
  'us:1391441-118480': {
    aliases: ['SK 海力士', '海力士'], industry: '半导体', mainBusiness: '研发和生产 DRAM、NAND 闪存及高带宽存储器（HBM）。',
    profileSourceUrl: 'https://www.skhynix.com/', guide: 'sk-hynix-hbm-history',
  },
};

export const recordKey = r => r.market + ':' + r.id;
export function comparisonUrl(records) {
  return '/ipo?compare=' + [...new Set(records.map(recordKey))].slice(0,5).join(',') + '#ipo-compare';
}
// Keep the research context out of canonical and shared company URLs.
// Only reconstruct known routes, never follow arbitrary URLs from the hash.
export function researchReturn(hash, record) {
  const match = /^#from-(compare|calendar)=(all|us|hk|cn)\/(.+)$/.exec(hash);
  if (!match) return null;
  const [, kind, market, value] = match;
  if (market !== 'all' && market !== record.market) return null;
  const root = market === 'all' ? '/ipo' : '/ipo/' + market;
  if (kind === 'calendar') {
    if (ipoDate(value) !== value) return null;
    return {href:root + '?week=' + value + '#ipo-calendar', label:'返回 IPO 日历'};
  }
  const keys = value.split(',');
  if (keys.length > 5 || new Set(keys).size !== keys.length || !keys.includes(recordKey(record))) return null;
  if (keys.some(key => !/^(?:us|hk|cn):[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(key)
    || (market !== 'all' && !key.startsWith(market + ':')))) return null;
  return {href:root + '?compare=' + value + '#ipo-compare', label:'返回新股对比'};
}

export function issuerLinks(record) {
  const info = research[recordKey(record)];
  return [
    ...(info?.hold ? [['/hold/companies/' + info.hold, '查看机构持仓']] : []),
    ...(info?.guide ? [[mainSiteOrigin() + '/articles/us-stocks/' + info.guide, 'Wise Invest 公司解读']] : []),
  ];
}

function addProfile(row, profile) {
  const local = research[recordKey(row)];
  if (local) Object.assign(row,local);
  if (verifiedLogos[recordKey(row)]) row.logo = verifiedLogos[recordKey(row)];
  if (!profile || profile.symbol !== row.symbol || !ipoSourceUrl(profile.identitySourceUrl)) return;
  const match = ['listingDate','applyDate','filingDate'].some(key => ipoDate(profile[key]) && profile[key] === row[key]);
  if (!match || ['listingDate','applyDate','filingDate'].some(key => profile[key] && row[key] && profile[key] !== row[key])) return;
  if (row.market==='us' && profile.nameEn && profile.nameEn!==row.name) return;
  if (row.market==='cn' && profile.nameZh!==row.name) return;
  if (profile.englishNameSourceUrl && profile.englishNameSourceUrl!==row.sourceUrl) return;
  row.originalName = row.name;
  for (const field of ['nameZh','nameHant','nameEn','fullNameZh','profileAsOf','industrySourceUrl','industryAsOf','identitySourceUrl','identityAsOf','industry','mainBusiness','profileSourceUrl']) {
    if (typeof profile[field] === 'string' && profile[field].trim()) row[field] = profile[field];
  }
  if (row.nameZh) row.name = row.nameZh;
  if (profile.sic) {
    row.sic = profile.sic;
    row.secIndustry = profile.industry;
    if (local?.industry) row.industry = local.industry;
    // A separate prospectus filing date is useful even when the IPO calendar
    // only provides an indicative pricing date.
    if (!row.filingDate && ipoDate(profile.filingDate)) {
      row.filingDate = profile.filingDate;
      row.filingSourceUrl = profile.identitySourceUrl;
    }
  }
  row.aliases = [...new Set([...(row.aliases || []), ...(Array.isArray(profile.aliases) ? profile.aliases : []),row.originalName,row.nameHant,row.nameEn].filter(Boolean))];
  row.profileUpdatedAt = profile.updatedAt || profile.identityAsOf;
}

function addQuotes(row, quote, now) {
  if (!quote || !['id','symbol','name','price','currency'].every(k => row[k] === quote[k]) || !(row.price > 0)) return;
  const date = ipoDate(quote.listingDate);
  const today = localDate(row.market,now);
  if (row.market==='us' && row.legacyDateUnverified && row.expectedDate && date!==row.expectedDate) return;
  if (!date || date > today || (row.listingDate && row.listingDate !== date)) return;
  if (!row.listingDate && (row.market !== 'us' || row.status !== 'priced' || !ipoSourceUrl(quote.listingSourceUrl))) return;
  const points = {};
  let previous = '';
  for (const n of [1,5,30,90]) {
    const pt = quote.milestones?.[n];
    if (!ipoDate(pt?.date) || pt.date > today || (n === 1 ? pt.date !== date : pt.date <= date) || pt.date <= previous) continue;
    if (!ipoSourceUrl(pt.sourceUrl) || !Number.isFinite(pt.close) || pt.close <= 0 || !Number.isFinite(pt.gain)) continue;
    if (Math.abs((pt.close / row.price - 1) * 100 - pt.gain) > 0.011) continue;
    points[n] = pt;
    previous = pt.date;
  }
  if (!row.listingDate && !points[1]) return;
  if (row.market === 'us' && ipoSourceUrl(quote.listingSourceUrl)) {
    row.status = 'listed';
    row.listingDate = date;
    row.listingSourceUrl = quote.listingSourceUrl;
  }
  if (recordStatus(row,now) !== 'listed') return;
  if (points[1] && firstDayReturn(row,now) === null) {
    row.firstDayGain = points[1].gain;
    row.firstDayClose = points[1].close;
    row.firstDayAsOf = date;
    row.firstDaySourceUrl = points[1].sourceUrl;
  }
  if (points[1] && Math.abs(firstDayReturn(row,now) - points[1].gain) > .011) delete points[1];
  row.milestones = points;
  row.quotesUpdatedAt = quote.updatedAt;
}

// Match against the original issuer before replacing display names. Neither sidecar
// can make a raw row disappear or replace the original filing/offer price.
export function withSupplements(snapshot, identity, enrichment, now = new Date()) {
  const data = normaliseSnapshot(snapshot,snapshot.market);
  const market = data.market;
  const profiles = identity?.version === 1 && identity.records?.[market];
  const quotes = enrichment?.version === 1 && enrichment.markets?.[market];
  data.quoteStats = quotes?.stats || null;
  data.hasIdentities = !!profiles;
  for (const row of data.records) {
    const profile = profiles?.[row.id];
    applySecurity(row,quotes?.records?.[row.id]);
    addQuotes(row,quotes?.records?.[row.id],now);
    addProfile(row,profile);
    const dates = [row.materialUpdatedAt || row.updatedAt,row.profileUpdatedAt,row.quotesUpdatedAt].filter(v=>v && Number.isFinite(Date.parse(v)));
    if (dates.length > 1) row.materialUpdatedAt = dates.sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
  }
  return data;
}

export const issueDate = r => r.listingDate || r.expectedDate || r.applyDate || r.pricingDate || r.filingDate || '';
export function grossRange(row) {
  const count = row.sharesOffered;
  if (row.offerAmount > 0) return [row.offerAmount, row.offerAmount];
  const low = (row.price || row.priceLow) * count, high = (row.price || row.priceHigh) * count;
  return low > 0 && high >= low ? [low,high] : null;
}

export function comparableIssues(record, records) {
  const same = records.filter(r => r.id !== record.id && (r.market || record.market) === record.market && ipoDetailPath(record.market,r));
  const group = ['industry','board','exchange'].find(k => record[k] && same.filter(r=>r[k]===record[k]).length >= 3);
  const pool = group ? same.filter(r=>r[group]===record[group]) : same;
  const amount = grossRange(record)?.[1];
  const sized = amount && pool.filter(r=>grossRange(r));
  const bySize = sized?.length >= 3;
  const distance = row => bySize ? Math.abs(grossRange(row)[1]-amount) : Math.abs(Date.parse(issueDate(row)) - Date.parse(issueDate(record))) || 0;
  const peers = (bySize ? sized : pool).sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id)).slice(0,3);
  return { peers, reason: [group ? record[group] : '同一市场',bySize ? '发行规模相近，区间按上限估算' : '发行或上市日期相近'].join(' · ') };
}

export function scheduleGroups(records, now = new Date()) {
  const groups = ['今日申购','本周截止','即将上市'].map(label=>({label,items:[]}));
  for (const row of records) {
    const today = localDate(row.market,now);
    const status = recordStatus(row,now);
    if (!['subscription','upcoming','priced'].includes(status)) continue;
    const sunday = new Date(today);
    sunday.setUTCDate(sunday.getUTCDate() + (7-sunday.getUTCDay())%7);
    const end = row.applyEndDate || row.applyDate;
    if (row.applyDate && row.applyDate <= today && end >= today) groups[0].items.push({row,date:today,label:'申购中'});
    if (end >= today && end <= sunday.toISOString().slice(0,10)) groups[1].items.push({row,date:end,label:'截止'});
    if (row.expectedDateKind === 'listing' && row.expectedDate >= today) groups[2].items.push({row,date:row.expectedDate,label:'预计上市'});
  }
  for (const group of groups) group.items.sort((a,b)=>a.date.localeCompare(b.date));
  return groups;
}
