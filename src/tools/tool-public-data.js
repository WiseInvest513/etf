import { referenceReading } from '../product/premium-reference.js';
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
  if (row.subscription_snapshot_status === 'unavailable' || row.subscription_status_status === 'unavailable' ||
      (row.subscription_caliber && row.subscription_caliber !== 'eastmoney_agency') ||
      state === 'unknown' || !row.subscription_as_of) {
    return { value: '—', label: '待确认', fresh: false, group:'unknown' };
  }
  if (row.subscription_snapshot_status !== 'fresh') return { value, label: '历史 / 待更新', fresh: false, group:'stale' };
  return { value, label: { open: '开放申购', limited: '限额申购', suspended: '暂停申购' }[state], fresh: true, group:state };
}

// The category endpoint may omit the board-only subscription_snapshot_status.
// NAV dates and the age of other fields say nothing about the quota's date.
export function fundListQuota(row, today, stale = false) {
  const date = row.subscription_as_of;
  const snapshot = row.subscription_snapshot_status ?? row.subscription_status_status;
  const current = !stale && date === today && snapshot === 'fresh' &&
    row.subscription_status_status === 'fresh' && row.subscription_snapshot_source !== 'lkg';
  const view = quotaView({...row, subscription_snapshot_status: !current && snapshot === 'fresh' ? 'stale' : snapshot});
  const label = view.group === 'stale'
    ? {limited:'历史限额',open:'历史开放',suspended:'历史暂停'}[subscriptionState(row)] : view.label;
  return {...view, date, label};
}

export function premiumView(row) {
  // The export and tools table explicitly compare with official NAV, never IOPV.
  const ref=referenceReading({...row,iopv_premium_status:null});
  const crossDate=Boolean(ref.quote && ref.ref && ref.quote!==ref.ref);
  return {value:ref.value,fresh:ref.available && ref.label===ref.basis,label:ref.label,
    quoteDate:ref.quote,navDate:ref.ref,crossDate};
}
