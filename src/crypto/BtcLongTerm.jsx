import { useEffect, useMemo, useRef, useState } from 'react';
import { Panel } from '../platform/PlatformUI.jsx';
import { useCryptoResource } from './useCryptoResource.js';
import { HISTORY_REFRESH_MS } from './crypto-client.js';
import { historyModel, lineSegments, HALVINGS, dayTime } from './btc-history-model.js';
import { priceText } from './crypto-model.js';
import { formatPercent } from '../data/model.js';
import { changeClass } from './market-model.js';

const CYCLE_COLORS = ['#bac3d1', '#a593c2', '#569b97', '#4962e8'];
const BAND_COLORS = ['#b6c9ec', '#9acbd8', '#acd8c8', '#d0dfb8', '#ece1b6', '#edcca8', '#eab5a9', '#d69ca7'];
const H = 270, L = 58, R = 16, TOP = 18, BOTTOM = 30;

function LongChart({ model, mode }) {
  const cycle = mode === 'cycles';
  const [cursor, setCursor] = useState(null);
  const wrap = useRef(null), [W, setWidth] = useState(1000);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(640, Math.round(entry.contentRect.width))));
    observer.observe(wrap.current);
    return () => observer.disconnect();
  }, []);
  const end = model.last.time, start = model.points[0].time;
  const cycles = model.cycles;
  const maxDays = Math.max(1460, ...cycles.map(c => c.points.at(-1).day));
  const minLog = cycle ? Math.floor(Math.min(...cycles.flatMap(c => c.points.map(p => Math.log10(p.multiple))))) : Math.floor(Math.min(...model.points.map(p => Math.min(Math.log10(p.price), model.fitted(p.time) - 2 * model.sigma))));
  const maxLog = cycle ? Math.ceil(Math.max(...cycles.flatMap(c => c.points.map(p => Math.log10(p.multiple))))) : Math.ceil(Math.max(...model.points.map(p => Math.max(Math.log10(p.price), model.fitted(p.time) + 2 * model.sigma))));
  const x = value => L + value * (W - L - R);
  const y = value => TOP + (maxLog - value) / (maxLog - minLog || 1) * (H - TOP - BOTTOM);
  const ticks = Array.from({ length: maxLog - minLog + 1 }, (_, i) => i + minLog);
  const selected = cursor === null ? null : cycle ? cycles.map(c => ({ cycle: c, point: c.points.find(p => p.day === Math.round(cursor * maxDays)) })) : model.points.reduce((nearest, p) => Math.abs(p.time - (start + cursor * (end - start))) < Math.abs(nearest.time - (start + cursor * (end - start))) ? p : nearest, model.points[0]);
  const fitPoints = model.points.filter((_, i) => i % 20 === 0 || i === model.points.length - 1);
  const bandPath = (low, high) => [...fitPoints.map(p => [x((p.time - start) / (end - start)), y(model.fitted(p.time) + high * model.sigma)]), ...[...fitPoints].reverse().map(p => [x((p.time - start) / (end - start)), y(model.fitted(p.time) + low * model.sigma)])].map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)},${b.toFixed(2)}`).join('') + 'Z';
  return <>
    <div className="cl-chart-wrap" ref={wrap}><svg className="cl-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={cycle ? '以减半当日价格为1倍的历史周期对照，对数纵轴' : 'BTC每日价格与自定义对数回归色带，对数纵轴'} onPointerMove={event => { const rect = event.currentTarget.getBoundingClientRect(); setCursor(Math.max(0, Math.min(1, (event.clientX - rect.left - L / W * rect.width) / ((W - L - R) / W * rect.width)))); }} onPointerLeave={() => setCursor(null)}>
      {ticks.map(n => <g key={n}><line x1={L} x2={W - R} y1={y(n)} y2={y(n)} className="cl-grid"/><text x={L - 8} y={y(n) + 4} textAnchor="end">{cycle ? `${10 ** n}×` : 10 ** n >= 1000000 ? `$${10 ** n / 1000000}m` : 10 ** n >= 1000 ? `$${10 ** n / 1000}k` : `$${10 ** n}`}</text></g>)}
      {!cycle && BAND_COLORS.map((color, i) => <path key={color} d={bandPath(-2 + i * .5, -1.5 + i * .5)} fill={color} opacity=".65" />)}
      {!cycle && HALVINGS.map(event => <g key={event.date}><line x1={x((dayTime(event.date) - start) / (end - start))} x2={x((dayTime(event.date) - start) / (end - start))} y1={TOP} y2={H - BOTTOM} className="cl-halving-line"/><text x={x((dayTime(event.date) - start) / (end - start)) + 4} y={TOP + 12}>{event.date.slice(0, 4)} 减半</text></g>)}
      {cycle ? cycles.map((c, i) => <path key={c.date} d={lineSegments(c.points, p => x(p.day / maxDays), p => y(Math.log10(p.multiple)))} fill="none" stroke={CYCLE_COLORS[i]} strokeWidth={c.current ? 2.6 : 1.6} />) : <path d={lineSegments(model.points, p => x((p.time - start) / (end - start)), p => y(Math.log10(p.price)))} fill="none" stroke="#253249" strokeWidth="1.6" />}
      {(cycle ? [0, 365, 730, 1095, 1460] : [2012, 2016, 2020, 2024, Number(model.last.date.slice(0, 4))]).map((value, i) => <text key={`${i}-${value}`} x={x(cycle ? value / maxDays : (dayTime(`${value}-01-01`) - start) / (end - start))} y={H - 7} textAnchor={i === 0 ? 'start' : 'middle'}>{cycle ? `${value} 天` : value}</text>)}
      {cursor !== null && <line x1={x(cursor)} x2={x(cursor)} y1={TOP} y2={H - BOTTOM} stroke="#617087" strokeDasharray="3 3" />}
    </svg></div>
    <p className="cl-mobile-hint">左右滑动查看完整图表，或拖动下方时间滑块</p>
    <div className="cl-legend" aria-live="polite">{cycle ? cycles.map((c, i) => <span key={c.year}><i style={{ background: CYCLE_COLORS[i] }}/>{c.year}{c.current ? ' 本轮' : ''}{selected && ` · ${selected[i]?.point ? selected[i].point.multiple.toFixed(2) + '×' : '无观测'}`}</span>) : <><span><i style={{ background: '#253249' }}/>{selected ? `${selected.date} · ${priceText(selected.price)}` : 'BTC 日价格'}</span><span>色带：拟合中线 ± 2σ，每带 0.5σ</span></>}</div>
    <label className="cl-scrub">查看{cycle ? '减半后天数' : '历史日期'}<input aria-label={cycle ? '周期观察天数' : '价格带观察日期'} type="range" min="0" max="1000" value={cursor === null ? 1000 : Math.round(cursor * 1000)} onChange={event => setCursor(Number(event.target.value) / 1000)} /><span>{cycle ? `第 ${Math.round((cursor ?? 1) * maxDays)} 天` : selected?.date || model.last.date}</span></label>
  </>;
}

export default function BtcLongTerm() {
  const resource = useCryptoResource('btc-history', { interval: HISTORY_REFRESH_MS, delay: 500 });
  const model = useMemo(() => historyModel(resource.data?.data?.rows), [resource.data]);
  const [mode, setMode] = useState('cycles');
  return <Panel title="BTC 长期观察" className="cl-panel" action={<div className="cm-controls" role="group" aria-label="长期观察图表"><button aria-pressed={mode === 'cycles'} onClick={() => setMode('cycles')}>四年周期</button><button aria-pressed={mode === 'rainbow'} onClick={() => setMode('rainbow')}>彩虹价格带</button></div>}>
    {model ? <><dl className="cl-metrics"><div><dt>距最近一次减半</dt><dd>{model.daysSinceHalving} <small>天</small></dd></div><div><dt>距 200 日均线</dt><dd className={changeClass(model.maDistance)}>{formatPercent(model.maDistance)}</dd></div><div><dt>距样本历史高点</dt><dd className={changeClass(model.drawdown)}>{formatPercent(model.drawdown)}</dd></div><div><dt>每日价格观测</dt><dd>{priceText(model.last.price)}</dd></div></dl>
      <div className="cl-chart-heading"><b>{mode === 'cycles' ? '把每轮减半放在同一起点' : '用长期价格带观察波动位置'}</b><span>{mode === 'cycles' ? '减半当日 = 1 倍 · 纵轴为对数刻度' : 'Wise 历史拟合 · 纵轴为对数美元'}</span></div>
      <LongChart key={mode} model={model} mode={mode}/>
      <div className="cl-foot"><span>数据截至 {model.last.date} · UTC · 每日更新{resource.error || resource.data?.status === 'stale' ? ' · 更新延迟，保留历史' : ''}</span><details className="cm-data-details"><summary>计算与周期说明</summary><p>每日价格观测并非实时成交价或统一收盘价。200 日均线要求最近 200 个自然日完整；历史高点按本图自 2012 年起的日值计算。缺失日不补价格。</p><p>减半发生在每 210,000 个区块，并非固定四个日历年；历史日期为 2012-11-28、2016-07-09、2020-05-11、2024-04-20（UTC）。下一次高度为 1,050,000，日期预计在 2028 年，尚未确定。曲线到下一次减半前一日为止，本轮仅展示已发生的部分。</p><p>彩虹价格带为本站自定义的历史拟合，非原版彩虹估值模型。公式 log₁₀(价格) = a + b × log₁₀(创世块后天数)，使用本图全部日值最小二乘拟合；σ 是对数残差的均方根，色带每 0.5σ 分层。历史数据增加会改变拟合；色带不是置信区间、价格边界或买卖信号，周期也不保证重演。</p></details></div>
    </> : <div className="cl-pending" role="status"><b>{resource.loading ? '正在读取长期历史…' : '长期历史暂未更新'}</b><p>历史图表每日更新，获取成功后展示周期与价格带。</p>{!resource.loading && <button className="wt-text-button" onClick={resource.refresh}>重试历史数据</button>}</div>}
  </Panel>;
}
