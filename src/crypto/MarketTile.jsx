import { Arrow, BrandIcon } from '../platform/PlatformUI.jsx';
import { formatPercent } from '../data/model.js';
import { compactUsd, priceText } from './crypto-model.js';
import { heatmapColor } from './market-palette.js';

export default function MarketTile({ row, field = 'change_24h_pct', period = '24h', width, height, onClick }) {
  const value = row[field];
  return <button className={`cm-tile${row.symbol.length > 3 ? ' cm-tile-mid' : ''}${row.symbol.length > 5 ? ' cm-tile-long' : ''}${row.symbol.length > 9 ? ' cm-tile-extra-long' : ''}`} onClick={onClick}
    title={`${row.symbol} · ${row.name} · ${period} ${formatPercent(value)} · 市值 ${compactUsd(row.market_cap_usd)}`}
    aria-label={`${row.symbol} ${period} ${formatPercent(value)}，查看详情`}
    aria-haspopup="dialog"
    style={{ left: `${row.x / width * 100}%`, top: `${row.y / height * 100}%`, width: `${row.w / width * 100}%`, height: `${row.h / height * 100}%`, background: heatmapColor(value), color: Math.abs(value) >= 8 ? '#fff' : 'var(--cn-text)' }}>
    <span className="cm-tile-heading">{['BTC', 'ETH'].includes(row.symbol) && <BrandIcon symbol={row.symbol} />}<b>{row.symbol}</b></span>
    <span className="cm-tile-change">{formatPercent(value)}</span>
    <span className="cm-tile-price">{priceText(row.price_usd)}</span>
    <small className="cm-tile-caption">{row.name} · {compactUsd(row.market_cap_usd)}</small>
    <span className="cm-tile-entry" aria-hidden="true">查看详情<Arrow /></span>
  </button>;
}
