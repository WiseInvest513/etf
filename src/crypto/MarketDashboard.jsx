import { useState } from 'react';
import { Arrow, Dialog, Panel } from '../platform/PlatformUI.jsx';
import { formatPercent } from '../data/model.js';
import { beijingTime, compactUsd, priceText } from './crypto-model.js';
import { changeClass, freshAt, marketBreadth, marketTiles, sentimentName, shareText } from './market-model.js';
import MarketTile from './MarketTile.jsx';
import MarketAssetTable from './MarketAssetTable.jsx';
import { sentimentColor } from './market-palette.js';
import { HistoryChart as History, SentimentGauge } from './CryptoCharts.jsx';
import { EtfNewsLinks, MarketObservationBand, RelativeStrength } from './MarketObservations.jsx';
import { AssetComparison, MarketStructure } from './MarketInsights.jsx';
import BtcLongTerm from './BtcLongTerm.jsx';
import LiquidationDistribution from './LiquidationDistribution.jsx';
import './market-row.css';
import './insights.css';

function Source({ date, seconds = 1800, label = '更新于' }) {
  return <p className="cm-source">{label} · {date ? beijingTime(date, { full: true }) : '等待数据'}{date && !freshAt(date, seconds) ? ' · 数据延迟' : ''}</p>;
}
function SplitBar({ long, short }) {
  const total = long + short;
  return <div className="cm-split" role="img" aria-label={total > 0 ? `多单清算 ${(long / total * 100).toFixed(1)}%，空单清算 ${(short / total * 100).toFixed(1)}%` : '暂无清算占比'}><i style={{ width: `${total > 0 ? long / total * 100 : 0}%` }} /><i /></div>;
}
function Stat({ label, value, className = '' }) { return <div><dt>{label}</dt><dd className={className}>{value}</dd></div>; }

export default function MarketDashboard({ resource, moves, onNews }) {
  const data = resource.data?.data, global = data?.global, sentiment = data?.sentiment || [], current = sentiment.at(-1), liquidation = data?.liquidation;
  const day = liquidation?.periods?.['24h'], breadth = marketBreadth(data?.universe);
  const [history, setHistory] = useState(null);
  const series = global?.history || [];
  const change7 = series.length > 1 && series[0].total > 0 ? (series.at(-1).total / series[0].total - 1) * 100 : null;
  const ago = days => { const date = current ? new Date(current.as_of).getTime() - days * 86400000 : NaN; return sentiment.find(row => new Date(row.as_of).getTime() === date); };
  return <>
    <div className="cm-overview-grid">
      <Panel title="总市值" action={<button className="wt-text-button" onClick={() => setHistory('cap')}>近7天<Arrow external /></button>}>
        <div className="cm-metric-line"><div className="cm-main-value">{compactUsd(global?.market_cap_usd)}</div><span className={changeClass(global?.change_24h_pct)}>{formatPercent(global?.change_24h_pct)} <small>24h</small></span></div>
        <History rows={series} type="cap" />
        <dl className="cm-stats"><Stat label="24h 成交额" value={compactUsd(global?.volume_24h_usd)} /><Stat label="7日市值变化" value={formatPercent(change7)} className={changeClass(change7)} /></dl>
        <Source date={global?.as_of} />
      </Panel>
      <Panel title="恐惧与贪婪指数" action={<button className="wt-text-button" onClick={() => setHistory('sentiment')}>历史<Arrow external /></button>}>
        <div className="cm-sentiment"><SentimentGauge value={current?.value} /><strong style={{ color: sentimentColor(current?.value) }}>{current?.value ?? '—'}</strong><div><b>{sentimentName(current?.value)}</b><small>0 恐惧 / 100 贪婪</small></div></div>
        <dl className="cm-stats cm-stats-three cm-sentiment-stats">{[[1, '昨日'], [7, '7天前'], [30, '30天前']].map(([days, label]) => <Stat key={days} label={label} value={ago(days) ? <>{ago(days).value} <small>{sentimentName(ago(days).value)}</small></> : '—'} className={ago(days)?.value <= 46 ? 'cm-down' : ago(days)?.value >= 55 ? 'cm-up' : ''} />)}</dl>
        <History rows={sentiment} type="sentiment" />
        <div className="cm-breadth-bar" role="img" aria-label={`上涨 ${breadth.up}，下跌 ${breadth.down}，持平 ${breadth.flat}`}><i style={{ width: `${breadth.valid ? breadth.up / breadth.valid * 100 : 0}%` }} /><i style={{ width: `${breadth.valid ? breadth.down / breadth.valid * 100 : 0}%` }} /></div><p className="cm-breadth"><span className="cm-up">上涨 {breadth.up}</span><span className="cm-down">下跌 {breadth.down}</span><span>持平 {breadth.flat}</span></p>
        <Source date={current?.as_of} seconds={172800} label="情绪日值" />
      </Panel>
      <Panel title="24h 清算" action={<button className="wt-text-button" onClick={() => setHistory('liquidation')}>历史<Arrow external /></button>}>
        <div className="cm-metric-line"><div className="cm-main-value">{compactUsd(day?.total_usd)}</div><span className="cm-comparison">较前24h {formatPercent(liquidation?.change_24h_pct)}</span></div>
        {day && <SplitBar long={day.long_usd} short={day.short_usd} />}
        <dl className="cm-stats cm-liquidation-stats"><Stat label="多单清算" value={<>{compactUsd(day?.long_usd)} <small>{day?.total_usd > 0 ? `${(day.long_usd / day.total_usd * 100).toFixed(1)}%` : ''}</small></>} className="cm-down" /><Stat label="空单清算" value={<>{compactUsd(day?.short_usd)} <small>{day?.total_usd > 0 ? `${(day.short_usd / day.total_usd * 100).toFixed(1)}%` : ''}</small></>} className="cm-up" /></dl>
        <History rows={liquidation?.history} type="liquidation" />
        <Source date={liquidation?.as_of} seconds={900} />
      </Panel>
    </div>
    <MarketStructure resource={resource} onNews={onNews} />
    <div className="cm-market-grid">
      <MarketMatrix rows={data?.universe || []} date={data?.as_of} />
      <LiquidationDistribution liquidation={liquidation} failed={Boolean(resource.error) || resource.data?.status !== 'fresh'} />
      {moves}
    </div>
    <MarketObservationBand resource={resource} />
    <BtcLongTerm />
    <div className="co-analysis-grid"><RelativeStrength resource={resource} /><AssetComparison resource={resource} /></div>
    <EtfNewsLinks onNews={onNews}/>
    <MarketAssetTable data={data} loading={resource.loading} />
    {history && <Dialog className="cm-history-dialog" title={history === 'cap' ? '总市值 · 近7天' : history === 'sentiment' ? '恐惧与贪婪 · 近31天' : '清算 · 近30天'} onClose={() => setHistory(null)}><History rows={history === 'cap' ? series : history === 'sentiment' ? sentiment : liquidation?.history} type={history} />{history === 'cap' && <dl className="cm-stats cm-stats-three"><Stat label="BTC 占比" value={shareText(global?.btc_dominance_pct)} /><Stat label="ETH 占比" value={shareText(global?.eth_dominance_pct)} /><Stat label="稳定币占比" value={shareText(global?.stablecoin_dominance_pct)} /></dl>}{history === 'sentiment' && <p className="cm-muted">原生资产市值前500 · 有效样本 {breadth.valid}/{breadth.total} · 滚动24h。情绪为日值：0极度恐惧，100极度贪婪。</p>}<p className="cm-muted">{history === 'liquidation' ? '多单为红色，空单为绿色。按 UTC 自然日统计，最后一日可能未完整，与滚动24h金额不同。清算反映已发生的强平，不代表未来买卖方向。' : '保留历史时点，缺失日期不补值。悬停图形可查看对应日期与数值。'}</p><a className="wt-button" href="https://eqn.news/markets" target="_blank" rel="noopener noreferrer">查看完整历史<Arrow external /></a></Dialog>}
  </>;
}

function MarketMatrix({ rows, date }) {
  const [help, setHelp] = useState(false);
  const [limit, setLimit] = useState(30), [period, setPeriod] = useState('24h'), [balanced, setBalanced] = useState(true), [exclude, setExclude] = useState(true), [selected, setSelected] = useState(null);
  const visible = rows.filter(row => !exclude || row.group === 0).slice(0, limit);
  const tiles = marketTiles(visible, balanced, 1000, 690), field = { '1h': 'change_1h_pct', '24h': 'change_24h_pct', '7d': 'change_7d_pct' }[period];
  return <Panel title="市值矩阵" className="cm-matrix-panel" tone="teal" action={<div className="cm-controls" role="group" aria-label="矩阵涨跌周期">{['1h', '24h', '7d'].map(key => <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{key}</button>)}</div>}><div className="cm-matrix-toolbar"><select className="wt-input" aria-label="矩阵资产数量" value={limit} onChange={e => setLimit(Number(e.target.value))}>{[30, 50, 100, 200].map(n => <option key={n} value={n}>前 {n}</option>)}</select><div className="cm-controls" role="group" aria-label="矩阵面积权重"><button aria-pressed={!balanced} onClick={() => setBalanced(false)}>市值</button><button aria-pressed={balanced} onClick={() => setBalanced(true)}>均衡</button></div><label><input type="checkbox" checked={exclude} onChange={e => setExclude(e.target.checked)} />仅原生资产</label></div>
    <div className="cm-matrix-note"><span>面积 = {balanced ? '√市值' : '市值'} · 颜色 = {period} 涨跌</span></div>
    <div className="cm-matrix" aria-label="加密资产市值热力图">{tiles.length ? tiles.map(row => <MarketTile key={row.id} row={row} field={field} period={period} width={1000} height={690} onClick={() => setSelected(row)} />) : <p className="cm-empty">等待有效市场数据</p>}</div><div className="cm-panel-footer"><p className="cm-source">更新 {beijingTime(date)}{date && !freshAt(date, 300) ? ' · 延迟' : ''}</p><button className="wt-text-button" onClick={() => setHelp(true)}>矩阵说明</button></div>
    {help && <Dialog title="市值矩阵 · 口径说明" className="ci-dialog" onClose={() => setHelp(false)}><p>上涨为绿，下跌为红。均衡视图按市值平方根分配面积，市值视图按实际市值分配。颜色表示当前选定周期的涨跌幅。</p><p>默认展示前30个资产，可切换到前50、100或200个。仅原生资产会排除稳定币、封装 / 质押凭证和代币化资产。较小方块不强塞文字，悬停或点击查看完整数据。</p><Source date={date} seconds={300} /></Dialog>}
    {selected && <Dialog title={`${selected.symbol} · ${selected.name}`} onClose={() => setSelected(null)}><div className="cm-main-value">{priceText(selected.price_usd)}</div><dl className="cm-stats cm-stats-three">{[['1h', 'change_1h_pct'], ['24h', 'change_24h_pct'], ['7d', 'change_7d_pct']].map(([label, key]) => <Stat key={key} label={label} value={formatPercent(selected[key])} className={changeClass(selected[key])} />)}</dl><p>市值 {compactUsd(selected.market_cap_usd)}</p><Source date={selected.as_of} seconds={300} /><a className="wt-button" href="https://eqn.news/markets" target="_blank" rel="noopener noreferrer">查看完整行情<Arrow external /></a></Dialog>}
  </Panel>;
}
