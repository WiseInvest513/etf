import { subscriptionState } from '../product/product-detail-model.js';

export function isCoreIndexProduct(row, index) {
  if (!['nasdaq', 'sp500'].includes(index)) return false;
  if (row.product_type === 'fund') return row.categories?.includes(`${index}_passive`) || false;
  const tracked = String(row.tracking_index || row.name || '').replace(/\s/g, '');
  return index === 'nasdaq' ? /(?:纳斯达克|纳指|NASDAQ(?:-)?)[-]?100|\bNDX\b/i.test(tracked) : /标普500|S&P500|\bSPX\b/i.test(tracked);
}

export function feeDifference(products) {
  if (products.length < 2 || products.some(row => !Number.isFinite(row.fee_rate) || row.fee_rate < 0)) return null;
  const rates = products.map(row => row.fee_rate);
  const low = Math.min(...rates), high = Math.max(...rates);
  return { low, high, points: high - low, annualDifference: 10000 * (high - low) / 100 };
}

export function quotaView(row) {
  const state = subscriptionState(row);
  const value = state === 'suspended' ? '暂停申购' : row.daily_limit || (state === 'open' ? '未提供明确限额' : '—');
  if (row.subscription_snapshot_status === 'unavailable' || state === 'unknown' || !row.subscription_as_of) {
    return { value: '—', label: '待确认', fresh: false };
  }
  if (row.subscription_snapshot_status !== 'fresh') return { value, label: '历史 / 待更新', fresh: false };
  return { value, label: { open: '开放申购', limited: '限额申购', suspended: '暂停申购' }[state], fresh: true };
}

export function premiumView(row) {
  const quoteDate = row.premium_quote_as_of || row.quote_as_of;
  const navDate = row.premium_nav_as_of || row.nav_as_of || row.nav_date;
  const crossDate = Boolean(quoteDate && navDate && String(quoteDate).slice(0, 10) !== String(navDate).slice(0, 10));
  if (!Number.isFinite(row.premium) || row.premium_snapshot_status === 'unavailable') return { value: null, label: '待确认', quoteDate, navDate, crossDate };
  const historical = row.premium_snapshot_status !== 'fresh' || row.premium_alignment === 'misaligned' || row.premium_status === 'misaligned' || !quoteDate || !navDate;
  return { value: row.premium, fresh: !historical, label: historical ? '历史参考' : crossDate ? '跨日对照' : '价格 / 净值对照', quoteDate, navDate, crossDate };
}
