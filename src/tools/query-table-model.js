import { nullLastComparator } from '../data/model.js';
import { subscriptionState } from '../product/product-detail-model.js';
import { premiumView, quotaView } from './tool-public-data.js';

export function querySnapshotState(row, mode) {
  if (mode === 'quota') return quotaView(row).label === '待确认' ? 'unknown' : subscriptionState(row);
  const value = premiumView(row).value;
  return value === null ? 'unknown' : value > 0 ? 'premium' : value < 0 ? 'discount' : 'par';
}

export function sortQueryRows(rows, key, direction) {
  const select = row => {
    if (key === 'subscription_status') return { open:0, limited:1, suspended:2, unknown:3 }[querySnapshotState(row, 'quota')];
    if (key === 'premium') return premiumView(row).value;
    if (key === 'daily_limit') return Number.isFinite(row.daily_limit_cny) ? row.daily_limit_cny : null;
    if (key === 'market_change_pct') return row.market_change_pct ?? row.change_pct;
    if (key === 'turnover_cny_100m') return row.turnover_cny_100m ?? row.volume;
    return row[key];
  };
  const compare = nullLastComparator(select, direction);
  return [...rows].sort((a,b) => compare(a,b) || a.code.localeCompare(b.code));
}
