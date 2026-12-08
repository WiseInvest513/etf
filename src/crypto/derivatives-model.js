export const finiteNumber = value => typeof value === 'number' && Number.isFinite(value);

export function fundingText(rate) {
  if (!finiteNumber(rate)) return '—';
  return `${rate > 0 ? '+' : ''}${(rate * 100).toFixed(4)}%`;
}

export function fundingDirection(rate) {
  if (!finiteNumber(rate)) return '暂无费率';
  return rate > 0 ? '多方付给空方' : rate < 0 ? '空方付给多方' : '当前费率为零';
}

export function interestText(value) {
  if (!finiteNumber(value) || value < 0) return '—';
  const [unit, scale] = value >= 1e8 ? ['亿', 1e8] : value >= 1e4 ? ['万', 1e4] : ['', 1];
  return `${(value / scale).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}${unit}`;
}

export function coinLiquidation(liquidation, symbol) {
  const matches = (liquidation?.periods?.['24h']?.rows || []).filter(row => row.symbol === symbol);
  if (matches.length !== 1) return null;
  const row = matches[0];
  if (![row.long_usd, row.short_usd].every(value => finiteNumber(value) && value >= 0)) return null;
  return { ...row, total_usd: row.long_usd + row.short_usd, as_of: liquidation.as_of };
}
