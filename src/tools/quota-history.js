import { matchesProductText } from '../product/product-search.js';
import { historyEventsFromPayload } from '../data/subscription-history.js';
import { PRODUCT_DISCLOSURE_LINKS } from '../product/product-disclosure-links.js';
import { isCoreIndexProduct } from './tool-public-data.js';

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
    changes.push({row, date, kind, from, to, direction:quotaDirection(item)});
  }
  return changes.sort((a,b) => b.date.localeCompare(a.date) || a.row.code.localeCompare(b.row.code));
}
