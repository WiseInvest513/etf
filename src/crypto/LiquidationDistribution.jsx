import { useState } from 'react';
import { Panel } from '../platform/PlatformUI.jsx';
import { beijingTime, compactUsd } from './crypto-model.js';
import { freshAt, isNumber } from './market-model.js';
import { liquidationAmount } from './market-row-model.js';
import { LiquidationReading } from './MarketInsights.jsx';

function Balance({ long, short, mini = false }) {
  const total = isNumber(long) && isNumber(short) && long >= 0 && short >= 0 ? long + short : 0;
  return <div className={`cm-split${mini ? ' cm-split-mini' : ''}`} role="img" aria-label={total > 0 ? `多单 ${(long / total * 100).toFixed(1)}%，空单 ${(short / total * 100).toFixed(1)}%` : '暂无清算占比'}>{total > 0 && <><i style={{ width: `${long / total * 100}%` }} /><i /></>}</div>;
}
const exactAmount = value => isNumber(value) ? `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} 美元` : '数据缺失';

export default function LiquidationDistribution({ liquidation, failed }) {
  const [period, setPeriod] = useState('24h');
  const liq = liquidation?.periods?.[period];
  const share = value => liq?.total_usd > 0 && isNumber(value) ? `${(value / liq.total_usd * 100).toFixed(1)}%` : '—';
  return <Panel title="清算分布" className="cm-distribution" action={<div className="cm-controls" role="group" aria-label="清算时间范围">{['1h', '4h', '24h'].map(key => <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{key}</button>)}</div>}>
    <div className="cm-liq-total"><strong>{compactUsd(liq?.total_usd)}</strong><span className="cm-muted">{period} 合计</span><small className="cm-liq-unit">明细 · 万美元</small></div>
    {liq ? <>
      <div className="cm-liq-legend"><span><i />多单 <b>{share(liq.long_usd)}</b></span><span><i />空单 <b>{share(liq.short_usd)}</b></span></div>
      <Balance long={liq.long_usd} short={liq.short_usd} />
      <div className="cm-table-wrap" role="region" aria-label="清算分布明细，金额单位为万美元，可横向滚动" tabIndex={0}><table className="cm-table cm-liq-table">
        <thead><tr><th scope="col">资产 / 合约</th><th scope="col">多单</th><th scope="col">空单</th><th scope="col">合计</th></tr></thead>
        <tbody>{liq.rows.slice(0, 8).map((row, index) => <tr key={`${row.symbol}:${index}`}><th scope="row" title={row.name}>{row.symbol}</th><td title={exactAmount(row.long_usd)}>{liquidationAmount(row.long_usd)}</td><td title={exactAmount(row.short_usd)}>{liquidationAmount(row.short_usd)}</td><td title={exactAmount(row.long_usd + row.short_usd)}><span>{liquidationAmount(row.long_usd + row.short_usd)}</span><Balance long={row.long_usd} short={row.short_usd} mini /></td></tr>)}</tbody>
      </table></div>
    </> : <p className="cm-empty">暂无该时间窗口的清算数据</p>}
    <div className="cm-panel-footer"><p className="cm-source">更新 {beijingTime(liquidation?.as_of)}{liquidation?.as_of && !freshAt(liquidation.as_of, 900) ? ' · 延迟' : ''}</p><LiquidationReading liquidation={liquidation} failed={failed} /></div>
  </Panel>;
}
