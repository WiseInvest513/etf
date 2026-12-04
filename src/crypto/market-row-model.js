import { isNumber } from './market-model.js';

// Only condense this known price-alert format. Other events retain their title.
export function priceAlert(title, channel) {
  if (channel !== 'pricechange' || typeof title !== 'string') return null;
  const match = title.match(/^(币安|Bybit)\s*合约监测[：:]\s*([^\s()（）]+USDT)(?:\s*[（(]([^）)]+)[）)])?\s*在过去\s*(\d+(?:\.\d+)?)\s*(秒|分钟|小时)内(上涨|下跌)了?\s*(\d+(?:\.\d+)?)%[，。]/u);
  if (!match) return null;
  const [, exchange, pair, name, duration, unit, direction, change] = match;
  if (!Number.isFinite(Number(change)) || !Number.isFinite(Number(duration)) || Number(duration) <= 0) return null;
  return { exchange, pair, symbol: name || pair.slice(0, -4), window: `${duration}${unit}内`, change: Number(change) * (direction === '下跌' ? -1 : 1) };
}

export function liquidationAmount(value) {
  if (!isNumber(value) || value < 0) return '—';
  const amount = value / 10000;
  if (amount > 0 && amount < .01) return '<0.01';
  return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
