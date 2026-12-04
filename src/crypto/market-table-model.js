import { isNumber } from './market-model.js';
import { priceText } from './crypto-model.js';

export const ASSET_FILTERS = [['all', '全部'], ['native', '原生资产'], ['spot', '币安现货'], ['perp', '币安合约'], ['stable', '稳定币'], ['wrapped', '代币化 / 封装']];
const SORT_FIELDS = new Set(['rank', 'price_usd', 'change_1h_pct', 'change_24h_pct', 'change_7d_pct', 'market_cap_usd', 'volume_24h_usd', 'circulating_supply']);
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

export function selectMarketRows(rows, { category = 'all', query = '', field = 'market_cap_usd', direction = 'desc' } = {}) {
  const term = query.trim().toLowerCase();
  const key = SORT_FIELDS.has(field) ? field : 'market_cap_usd';
  return rows.filter(row => {
    const matches = category === 'native' ? row.group === 0 : category === 'stable' ? row.group === 1
      : category === 'wrapped' ? row.group >= 2 : category === 'spot' ? row.binance_flags & 1 : category === 'perp' ? row.binance_flags & 2 : true;
    return matches && (!term || `${row.symbol} ${row.name}`.toLowerCase().includes(term));
  }).sort((a, b) => {
    const left = a[key], right = b[key];
    if (!isNumber(left)) return isNumber(right) ? 1 : a.id.localeCompare(b.id);
    if (!isNumber(right)) return -1;
    return (direction === 'asc' ? left - right : right - left) || a.id.localeCompare(b.id);
  });
}

export function sparklinePath(encoded, width = 110, height = 34) {
  if (typeof encoded !== 'string' || !/^[0-9A-Za-z_-]{2,200}$/.test(encoded)) return null;
  return Array.from(encoded, (letter, index) => `${index ? 'L' : 'M'}${(index / (encoded.length - 1) * width).toFixed(1)},${(height - 2 - alphabet.indexOf(letter) / 63 * (height - 4)).toFixed(1)}`).join(' ');
}

export function tokenPrice(value) {
  if (!isNumber(value)) return '—';
  return value > 0 && value < .000001 ? `$${value.toLocaleString('en-US', { maximumSignificantDigits: 4 })}` : priceText(value);
}

export function supplyText(value) {
  return isNumber(value) ? value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 }) : '—';
}
