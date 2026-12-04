import { useEffect, useMemo, useRef, useState } from 'react';
import { Arrow, Panel } from './PlatformUI.jsx';
import { useCryptoResource } from '../crypto/useCryptoResource.js';
import { HISTORY_REFRESH_MS } from '../crypto/crypto-client.js';
import { historyModel, lineSegments } from '../crypto/btc-history-model.js';
import { HistoryChart, SentimentGauge } from '../crypto/CryptoCharts.jsx';
import { beijingTime, compactUsd, priceText } from '../crypto/crypto-model.js';
import { freshAt, sentimentName } from '../crypto/market-model.js';

function RainbowChart() {
  const resource = useCryptoResource('btc-history', { interval: HISTORY_REFRESH_MS });
  const model = useMemo(() => historyModel(resource.data?.data?.rows), [resource.data]);
  if (!model) return <div className="wh-chart-empty">{resource.loading ? '正在读取 BTC 历史价格…' : '历史价格暂不可用'}<a href="/crypto?view=market">查看加密行情<Arrow/></a></div>;
  const points = model.points, start = points[0].time, end = model.last.time;
  const lo = Math.floor(Math.min(...points.map(p => Math.min(Math.log10(p.price), model.fitted(p.time) - 2 * model.sigma))));
  const hi = Math.ceil(Math.max(...points.map(p => Math.max(Math.log10(p.price), model.fitted(p.time) + 2 * model.sigma))));
  const x = t => 48 + (t - start) / (end - start) * 580, y = v => 190 - (v - lo) / (hi - lo) * 174;
  const fitted = points.filter((_, i) => i % 20 === 0 || i === points.length - 1);
  const band = (low, high) => [...fitted.map(p => [x(p.time), y(model.fitted(p.time) + high * model.sigma)]),
    ...[...fitted].reverse().map(p => [x(p.time), y(model.fitted(p.time) + low * model.sigma)])]
    .map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)},${b.toFixed(2)}`).join('') + 'Z';
  return <>
    <div className="wh-chart-value"><strong>{priceText(model.last.price)}</strong><span>日价格 · {model.last.date}</span></div>
    <div className="wh-rainbow-scroll" tabIndex={0} role="region" aria-label="BTC 彩虹价格带，可横向滚动">
      <svg viewBox="0 0 640 220" className="wh-rainbow" role="img" aria-label="BTC 历史日价格与自定义对数回归色带">
        {Array.from({length: hi - lo + 1}, (_, i) => lo + i).map(n => <g key={n}><line x1="48" x2="628" y1={y(n)} y2={y(n)} stroke="#e1e7f1" strokeDasharray="3 4"/><text x="42" y={y(n) + 4} textAnchor="end">{n >= 6 ? `$${10 ** n / 1e6}m` : n >= 3 ? `$${10 ** n / 1000}k` : `$${10 ** n}`}</text></g>)}
        {['#a9c6eb','#97cdd7','#a7d6c3','#cbdeb0','#ece0ad','#ecc89e','#e9af9e','#d795a5'].map((color, i) => <path key={color} d={band(-2 + i * .5, -1.5 + i * .5)} fill={color} opacity=".8"/>)}
        <path d={lineSegments(points, p => x(p.time), p => y(Math.log10(p.price)))} fill="none" stroke="#24334b" strokeWidth="1.6"/>
        {[2012, 2016, 2020, 2024].filter(year => Date.parse(`${year}-01-01`) >= start && Date.parse(`${year}-01-01`) <= end).map(year => <text key={year} x={x(Date.parse(`${year}-01-01`))} y="212" textAnchor="middle">{year}</text>)}
        <circle cx={x(end)} cy={y(Math.log10(model.last.price))} r="3" fill="#24334b"><title>{model.last.date} · {priceText(model.last.price)}</title></circle>
      </svg>
    </div>
    <p className="wh-note">历史价格与自定义回归色带 · 对数坐标 · 非价格预测{resource.error || resource.data?.status === 'stale' ? ' · 上次快照' : ''}</p>
  </>;
}

// Load the daily history only as this lower section approaches the viewport.
function VisibleRainbow() {
  const ref = useRef(null), [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, {rootMargin: '300px'});
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref}>{visible ? <RainbowChart/> : <div className="wh-chart-empty">BTC 历史价格与回归色带</div>}</div>;
}

export default function HomeVisuals({ resource }) {
  const data = resource.data?.data, liquidation = data?.liquidation;
  const [period, setPeriod] = useState('24h');
  const day = liquidation?.periods?.[period], current = data?.sentiment?.at(-1);
  const validSplit = Number.isFinite(day?.long_usd) && Number.isFinite(day?.short_usd) && day.long_usd + day.short_usd > 0;
  const longShare = validSplit ? day.long_usd / (day.long_usd + day.short_usd) * 100 : null;
  return <div className="wh-visual-grid">
    <Panel title="BTC 彩虹价格带" icon="🌈" tone="purple" action={<a href="/crypto?view=market">长期观察<Arrow/></a>}><VisibleRainbow/></Panel>
    <Panel title="清算与杠杆" icon="⚡" tone="teal" action={<div className="wh-mini-tabs" role="group" aria-label="首页清算周期">{['1h','4h','24h'].map(p => <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p}</button>)}</div>}>
      <div className="wh-chart-value"><strong>{compactUsd(day?.total_usd)}</strong><span>{period} 清算</span></div>
      <div className="wh-liquidation-split" role="img" aria-label={validSplit ? `多单 ${longShare.toFixed(1)}%，空单 ${(100 - longShare).toFixed(1)}%` : '暂无清算占比'}>{validSplit && <><i style={{width: `${longShare}%`}}/><i style={{width: `${100 - longShare}%`}}/></>}</div>
      <div className="wh-liquidation-labels"><span>多单 <b className="wh-down">{compactUsd(day?.long_usd)}</b></span><span>空单 <b className="wh-up">{compactUsd(day?.short_usd)}</b></span></div>
      <HistoryChart rows={liquidation?.history || []} type="liquidation"/>
      <p className="wh-note">{beijingTime(liquidation?.as_of)}{resource.error || resource.data?.status === 'stale' || !freshAt(liquidation?.as_of, 900) ? ' · 快照待更新' : ''}</p>
    </Panel>
    <Panel title="恐惧与贪婪" icon="🌡️" tone="amber" action={<a href="/crypto?view=market">市场观察<Arrow/></a>}>
      <div className="wh-sentiment"><SentimentGauge value={current?.value}/><strong>{current?.value ?? '—'}<small>/ 100</small></strong><span>{Number.isFinite(current?.value) ? sentimentName(current.value) : '暂无情绪日值'}</span></div>
      <div className="wh-sentiment-range"><span>极度恐惧</span><span>极度贪婪</span></div>
      <p className="wh-note">日值 · {beijingTime(current?.as_of)}{resource.error || resource.data?.status === 'stale' || !freshAt(current?.as_of, 172800) ? ' · 快照待更新' : ''}</p>
      <a className="wh-bottom-link" href="/crypto?view=market">结合市值、涨跌与清算观察<Arrow/></a>
    </Panel>
  </div>;
}
