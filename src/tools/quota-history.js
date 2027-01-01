import { matchesProductText } from '../product/product-search.js';
import { historyEventsFromPayload } from '../data/subscription-history.js';
import { PRODUCT_DISCLOSURE_LINKS } from '../product/product-disclosure-links.js';
import { isCoreIndexProduct, quotaView } from './tool-public-data.js';

export function announcementFor(code) {
  if (!/^[0-9]{6}$/.test(code)) return null;
  const link = PRODUCT_DISCLOSURE_LINKS[code];
  if (link?.label.includes('公告')) return link;
  return { label: '天天基金公告列表', href: 'https://fundf10.eastmoney.com/jjgg_' + code + '.html' };
}

export function matchesProduct(row, index, search) {
  const matchesIndex = index === 'us_active' ? row.categories?.includes(index)
    : index === 'all' || isCoreIndexProduct(row, index);
  return matchesIndex && matchesProductText(row, search);
}

// The board's legacy code_c is a related code, sometimes the A share of a C row.
// Only the catalog identifies shares. Never copy a quote across this relationship.
export function quotaProduct(row, identity) {
  const product = identity?.code === row.code ? identity : null;
  const share = product?.share_class;
  const related = product?.related_share_codes?.includes(row.code_c) ? row.code_c : null;
  return {
    ...product, ...row, product_type: 'fund',
    shareLabel: share === 'A' || share === 'C' ? share + '类' : '',
    code_c: related,
    relatedLabel: !related ? '' : share === 'A' ? 'C类' : product.master_code === related ? 'A类' : '',
  };
}

export function missingQuotaShare(products, index, search) {
  const code = search.normalize('NFKC').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code) || products.some(row => row.code === code)) return null;
  const match = products.find(row => row.code_c === code && matchesProduct(row, index, ''));
  return match ? {code, label:match.relatedLabel, otherCode:match.code} : null;
}

export function historicalQuotaDates(rows) {
  if (!rows.length || !rows.every(row => quotaView(row).group === 'stale')) return '';
  const dates = new Set(rows.map(row => row.subscription_as_of));
  return dates.size === 1 && rows[0].subscription_as_of ? rows[0].subscription_as_of : '日期见各行';
}

function describe(state, amount) {
  if (state === 'suspended') return '暂停申购';
  if (state === 'open') return '开放申购';
  if (state === 'limited') return amount ? '限额 ' + amount : '限额待核实';
  return null;
}

// Only classify amounts expressed unambiguously in yuan on both sides.
export function quotaDirection(event) {
  if (event.kind !== 'limit_change') return event.kind;
  if (event.from_status !== 'limited' || event.status !== 'limited') return event.kind;
  const amount = raw => {
    const match = String(raw || '').trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(万?)元$/);
    return match ? Number(match[1]) * (match[2] ? 10000 : 1) : NaN;
  };
  const a = amount(event.from_daily_limit), b = amount(event.daily_limit);
  if (!(a > 0 && b > 0 && Number.isFinite(a+b)) || a === b) return event.kind;
  return b > a ? 'raise' : 'lower';
}

// Dates are observation dates from the same sales channel. A first observation is not a reopening.
export function quotaHistory(payload, identities, index, search) {
  const events = historyEventsFromPayload({events:Array.isArray(payload?.events) ? payload.events.filter(Boolean) : []}, {channel:'agency', includeRecorded:false});
  const changes = [];
  for (const item of events) {
    const {code, date, kind, status, from_status: before} = item;
    const row = identities.get(code);
    if (row?.product_type !== 'fund' || !matchesProduct(row, index, search)) continue;
    const stamp = Date.parse(date);
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,10) !== date) continue;
    const from = describe(before, item.from_daily_limit);
    const to = describe(status, item.daily_limit);
    if (!from || !to || from === to) continue;
    const expected = before === 'suspended' ? 'resume' : status === 'suspended' ? 'pause' : 'limit_change';
    if (kind !== expected) continue;
    changes.push({row, date, kind, from, to, direction:quotaDirection(item),event:item});
  }
  return changes.sort((a,b) => b.date.localeCompare(a.date) || a.row.code.localeCompare(b.row.code));
}

export const chinaDay = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10);

export function retryOldQuotas(board, today = chinaDay()) {
  const day=new Date(today).getUTCDay();
  return day>=1 && day<=5 && !quotaRows(board,today).some(row=>row.subscription_snapshot_status==='fresh');
}

// A response may contain yesterday's saved rows alongside today's observations.
// Never promote those fallback fields on the strength of the board header.
export function quotaRows(board, today, failed = false) {
  const data = board?.funds?.data;
  if (!Array.isArray(data)) return [];
  return data.map(row => {
    if (row.subscription_snapshot_status !== 'fresh') return row;
    if (!failed && board.expected?.fund_subscription_date === today &&
        row.subscription_as_of === today && row.subscription_snapshot_source !== 'lkg' &&
        board.funds.source?.[row.daily_board_category] !== 'lkg' &&
        row.subscription_status_status === 'fresh') return row;
    return {...row,subscription_snapshot_status:row.subscription_as_of?'stale':'unavailable'};
  });
}

// The live read is an observation only. Never extend the archive or infer
// a transition across a missing business day, an unknown amount or a channel change.
export function pendingQuotaChanges(history, rows, today) {
  const day = new Date(today);
  const changes = [];
  let compared = 0, recorded = 0;
  if (!Number.isFinite(day.valueOf()) || ![1,2,3,4,5].includes(day.getUTCDay())) return {changes,compared,recorded};
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() === 1 ? 3 : 1));
  const previous = day.toISOString().slice(0,10);
  const valid = point => ['open','limited','suspended'].includes(point.status) &&
    (point.status !== 'limited' || (Number.isFinite(point.daily_limit_cny) && point.daily_limit_cny>0));
  for (const row of rows) {
    const data = history?.data?.[row.code]?.data;
    if (!Array.isArray(data)) continue;
    const points = data.filter(point=>point?.channel==='agency');
    if (points.some(point=>point.date===today && valid(point))) { recorded++; continue; }
    const current = row.subscription_channels?.agency;
    const prior = points.find(point=>point.date===previous);
    if (!prior || !valid(prior) || !prior.source || current?.source!==prior.source ||
        row.subscription_caliber!=='eastmoney_agency' || row.subscription_snapshot_status!=='fresh' ||
        current.channel!=='agency' || current.snapshot_status!=='fresh' || current.as_of!==today ||
        row.subscription_as_of!==today || current.status!==row.subscription_status || !valid(current)) continue;
    compared++;
    if (current.status===prior.status &&
        (current.status!=='limited'||prior.daily_limit_cny===current.daily_limit_cny)) continue;
    const kind=prior.status==='suspended'?'resume':current.status==='suspended'?'pause':'limit_change';
    const direction=kind!=='limit_change' || prior.status!=='limited' || current.status!=='limited'
      ? kind : current.daily_limit_cny>prior.daily_limit_cny?'raise':'lower';
    const label = point=>describe(point.status,point.status==='limited'?point.daily_limit_cny+'元':null);
    changes.push({row,date:today,kind,direction,from:label(prior),to:label(current)});
  }
  return {changes,compared,recorded,previous};
}
