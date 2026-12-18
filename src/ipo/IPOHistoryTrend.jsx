import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { IPOArt, IPOIcon, IssuerMark } from './IPOIcons.jsx';
import { Arrow } from '../platform/PlatformUI.jsx';
import { money, offerPrice, percent } from './ipo-model.js';
import { ipoDetailPath, ipoMarketLabel } from './ipo-seo.js';
import { historyScale, historySeries } from './ipo-history-model.js';
import { IPOShare } from './IPOShare.jsx';
import { replaceView, viewUrl } from './ipo-view.js';
import './ipo-history-trend.css';

const MODES = { mean: '月均涨幅', winRate: '月度胜率', gain: '逐只新股' };
const PER_PAGE = 30;
const TREND_RETURN = 'wiseticks-ipo-trend-return';
const keyOf = point => point.record ? `${point.record.market}/${point.record.id}` : point.date;

function restoreTrend(market) {
  try {
    const params = new URLSearchParams(window.location.search);
    if (Object.hasOwn(MODES,params.get('mode'))) return {mode:params.get('mode'),selection:params.get('point')};
    if (window.location.hash !== '#ipo-history-trend') return null;
    const saved = JSON.parse(sessionStorage.getItem(TREND_RETURN));
    if (saved?.market === market && Object.hasOwn(MODES, saved.mode)) return saved;
  } catch { /* session storage is optional */ }
  return null;
}
const rate = value => `${value.toFixed(2)}%`;
const color = value => value > 0 ? 'var(--wt-ui-positive)' : value < 0 ? 'var(--wt-ui-negative)' : 'var(--wt-ui-muted)';

function IssueLink({record, children}) {
  const href = ipoDetailPath(record.market,record);
  return href
    ? <a href={href + '#from-ipo-table'} className="ipo-company-link" title={record.name}>{children}</a>
    : <span className="ipo-company-link">{children}</span>;
}

function TrendSummary({summary, best}) {
  const {winRate, mean, median, wins, losses, flat, count} = summary;
  return <div className="ipo-trend-kpis">
    <div><IPOIcon type="target" tone="blue"/>打新胜率<strong>{rate(winRate)}</strong><small>上涨 {wins} / {count}</small>
      <div className="ipo-trend-ratio" aria-hidden="true">
        {[[wins,1],[flat,0],[losses,-1]].map(([n,sign]) =>
          <i key={sign} style={{width:`${n/count*100}%`, backgroundColor:color(sign)}}/>)}
      </div>
    </div>
    <div><IPOIcon type="market" tone="teal"/>平均首日涨幅<strong style={{color:color(mean)}}>{percent(mean)}</strong></div>
    <div><IPOIcon type="funds" tone="violet"/>首日涨幅中位数<strong style={{color:color(median)}}>{percent(median)}</strong></div>
    <div>
      <IssueLink record={best.record}>
        <span><IPOIcon type="stage" tone="amber"/>首日最高 <b>{best.record.name.length > 8 && best.record.symbol ? best.record.symbol : best.record.name}</b></span>
        <strong style={{color:color(best.gain)}}>{percent(best.gain)}</strong>
      </IssueLink>
    </div>
  </div>;
}

function MonthFocus({point, onMonthClick}) {
  return <>
    <div className="ipo-trend-pair"><h3>{point.date}</h3>
      {onMonthClick && <button type="button" onClick={() => onMonthClick(point.date)}>查看当月新股 <Arrow/></button>}
    </div>
    <div className="ipo-trend-pair"><span>样本 {point.count} 只 · 上涨 {point.wins} 只</span><b>胜率 {rate(point.winRate)}</b></div>
    <div className="ipo-trend-pair"><span>平均涨幅</span><b style={{color:color(point.mean)}}>{percent(point.mean)}</b></div>
    <div className="ipo-trend-ranking">
      {point.entries.slice(0,3).map(({record,gain}) =>
        <IssueLink key={record.market + record.id} record={record}>
          <span><IssuerMark record={record} compact/>{record.market === 'hk' && record.symbol ? record.symbol + ' · ' : ''}{record.name}</span><b style={{color:color(gain)}}>{percent(gain)}</b>
        </IssueLink>)}
    </div>
  </>;
}

function IssueFocus({point}) {
  const {record, gain} = point;
  return <>
    <div className="ipo-trend-pair"><h3>{record.listingDate}</h3><span>{ipoMarketLabel(record.market)} · {record.symbol}</span></div>
    <IssueLink record={record}><IssuerMark record={record} compact/><b>{record.name}</b><Arrow/></IssueLink>
    <div className="ipo-trend-pair"><span>发行价</span><b>{offerPrice(record)}</b></div>
    {record.firstDayClose != null && <div className="ipo-trend-pair"><span>首日收盘</span><b>{money(record.firstDayClose,record.currency)}</b></div>}
    <div className="ipo-trend-pair"><span>首日涨跌幅</span><b style={{color:color(gain)}}>{percent(gain)}</b></div>
  </>;
}

function TrendPlot({points, mode, active, onSelect}) {
  const ref = useRef(null);
  const fillId = useId();
  const locked = useRef(false);
  const [width, setWidth] = useState(700);
  const [height,setHeight] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width));
      if (ref.current.closest('dialog')) setHeight(Math.max(190,Math.round(window.innerHeight*.51)));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const byIssue = mode === 'gain';
  const {min,max,ticks} = historyScale(points,mode);
  const last = points.length - 1;
  const left = Math.max(48, ...ticks.map(v => String(v).length * 9 + 24));
  const right = width - 12;
  const barWidth = byIssue ? Math.max(1, Math.min(32, (right - left) / points.length * 0.62)) : 0;
  const top = 16, bottom = height || (width > 560 ? 197 : width < 280 ? 125 : 159);
  const y = v => top + (max - v) / (max - min) * (bottom - top);
  const x = p => last ? left + barWidth / 2 + (p.index - points[0].index) / (points[last].index - points[0].index) * (right - left - barWidth) : (left + right) / 2;
  const label = p => mode === 'winRate' ? rate(p.winRate) : percent(p[mode]);
  const point = points[active];
  const labelWidth = byIssue ? 96 : 74;
  const axisLabels = [points[0]];
  for (const p of points.slice(1,-1)) {
    if (p.date !== axisLabels.at(-1).date && p.date !== points[last].date &&
        x(p) - x(axisLabels.at(-1)) > labelWidth && x(points[last]) - x(p) > labelWidth * 1.45) axisLabels.push(p);
  }
  if (last && points[0].date !== points[last].date) axisLabels.push(points[last]);

  const segments = [];
  if (!byIssue) points.forEach((p,i) => {
    if (!i || points[i-1].index + 1 !== p.index) segments.push([]);
    segments.at(-1).push(p);
  });

  function selectAt(event) {
    const cursor = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const idx = points.reduce((nearest, p, i) => Math.abs(x(p)-cursor) < Math.abs(x(points[nearest])-cursor) ? i : nearest,0);
    onSelect(idx);
  }
  function keyDown(event) {
    const next = {ArrowRight:active+1, ArrowUp:active+1, ArrowLeft:active-1, ArrowDown:active-1, Home:0, End:last}[event.key];
    if (next == null) return;
    locked.current = true;
    event.preventDefault();
    onSelect(Math.max(0,Math.min(last,next)));
  }
  const tagX = Math.max(left,Math.min(right-96,x(point)-48));
  const tagY = y(point[mode]) + (y(point[mode]) > top + 44 ? -41 : 13);
  return <div className="ipo-trend-plot" ref={ref} role="slider" tabIndex={0}
    aria-label={`${MODES[mode]}，左右方向键切换`} aria-valuemin={1} aria-valuemax={points.length}
    aria-valuenow={active+1} aria-valuetext={`${point.date} ${byIssue ? point.record.name : point.count + ' 只'} ${label(point)}`}
    onKeyDown={keyDown}
    onPointerDown={event => { locked.current = true; selectAt(event); }}
    onPointerMove={event => { if (!locked.current || event.buttons) selectAt(event); }}
    onPointerLeave={() => { locked.current = false; }}>
    <svg width="100%" height={bottom + 36} aria-hidden="true">
      <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="currentColor" stopOpacity=".22"/>
        <stop offset="1" stopColor="currentColor" stopOpacity=".02"/>
      </linearGradient></defs>
      {ticks.map(t => <g key={t} className={t === 0 ? 'is-zero' : ''}>
        <line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke="var(--wt-ui-border)" strokeDasharray={t ? '3 3' : 'none'}/>
        <text x={left-9} y={y(t)+5} textAnchor="end">{t}%</text>
      </g>)}
      {axisLabels.map(p => <text key={p.index} x={x(p)} y={bottom + 27} textAnchor={last && p === points[last] ? 'end' : 'middle'}>{p.date}</text>)}
      {segments.map(s => {
        if (s.length === 1) {
          const p = s[0];
          return <line key={p.index} x1={x(p)} x2={x(p)} y1={y(0)} y2={y(p[mode])} stroke="currentColor" strokeWidth="4" opacity=".18"/>;
        }
        const path = s.map(p => `${x(p)},${y(p[mode])}`).join(' ');
        return <g key={s[0].index}>
          <polygon points={`${x(s[0])},${y(0)} ${path} ${x(s.at(-1))},${y(0)}`} fill={`url(#${fillId})`}/>
          <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
        </g>;
      })}
      {points.map((p,i) => byIssue
        ? <rect key={p.index} x={x(p)-barWidth/2} width={barWidth} y={Math.min(y(0),y(p.gain))}
            height={Math.max(2, Math.abs(y(0)-y(p.gain)))} fill={color(p.gain)} opacity={i === active ? 1 : .74} rx="1.5"/>
        : <circle key={p.index} cx={x(p)} cy={y(p[mode])} r={points.length < 15 ? 4.5 : width > 560 ? 3 : 2}
            fill={p[mode] < 0 ? color(-1) : 'currentColor'} stroke="var(--wt-ui-surface)" strokeWidth="1"/>)}
      {!byIssue && points.length < 7 && points.every((p,i) => !i || x(p) - x(points[i-1]) >= 140) &&
        points.map((p,i) => i !== active && <text key={p.index} x={x(p)}
          y={y(p[mode]) + (y(p[mode]) > top + 24 ? -12 : 22)} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}>
          {label(p)}
        </text>)}
      <line x1={x(point)} x2={x(point)} y1={top} y2={bottom} stroke="currentColor" strokeDasharray="4 4"/>
      <circle cx={x(point)} cy={y(point[mode])} r="5" stroke="var(--wt-ui-surface)" strokeWidth="2" fill="currentColor"/>
      <rect x={tagX} y={tagY} width="96" height="28" rx="6" fill="var(--wt-ui-text)"/>
      <text x={tagX+48} y={tagY+19} textAnchor="middle" className="ipo-trend-value">{label(point)}</text>
    </svg>
  </div>;
}

function TrendExplorer({series,mode,selection,setSelection,onMonthClick}) {
  const byIssue = mode === 'gain';
  const data = byIssue ? series.issues : series.monthly;
  const cursor = data.findIndex(point => keyOf(point) === selection);
  const current = cursor === -1 ? data.length - 1 : cursor;
  const setCursor = index => setSelection(keyOf(data[index]));
  const page = byIssue ? Math.floor((data.length - 1 - current) / PER_PAGE) : 0;
  const end = data.length - page * PER_PAGE;
  const start = byIssue ? Math.max(0,end - PER_PAGE) : 0;
  const points = data.slice(start,end);
  return <div className="ipo-trend-explorer">
    <div className="ipo-trend-main">
      <TrendPlot points={points} mode={mode} active={current-start} onSelect={i => setCursor(start+i)}/>
      <div className="ipo-trend-stepper">
        <button type="button" aria-label={byIssue ? '上一只新股' : '上一个有数据的月份'} disabled={!current}
          onClick={() => setCursor(current - 1)}><Arrow/></button>
        {byIssue && data.length > PER_PAGE ?
          <select value={page} aria-label="按上市顺序选择新股范围" onChange={e => setCursor(data.length - 1 - Number(e.target.value) * PER_PAGE)}>
            {Array.from({length:Math.ceil(data.length/PER_PAGE)},(_,i) => {
              const to = data.length - i * PER_PAGE;
              return <option key={i} value={i}>{Math.max(1,to-PER_PAGE+1)}–{to} / {data.length} 只</option>;
            })}
          </select> : <span>{data[current].date} · {current+1} / {data.length}</span>}
        <button type="button" aria-label={byIssue ? '下一只新股' : '下一个有数据的月份'} disabled={current === data.length - 1}
          onClick={() => setCursor(current + 1)}><Arrow/></button>
      </div>
    </div>
    <div className="ipo-trend-inspector">
      {byIssue ? <IssueFocus point={data[current]}/>
        : <MonthFocus point={data[current]} onMonthClick={onMonthClick}/>}
    </div>
  </div>;
}

export function IPOHistoryTrend({records,market,onOpen,onMonthClick,period,pinned,onResetPeriod}) {
  const series = useMemo(() => historySeries(records),[records]);
  const {summary, coverage, best, monthly} = series;
  const {listed, count, wins, flat, losses} = summary;
  const [saved] = useState(() => restoreTrend(market));
  const [selected, setSelected] = useState(saved?.mode || 'mean');
  const [selection, setSelection] = useState(saved?.selection || null);
  const mode = monthly.length > 1 ? selected : 'gain';
  const dialog = useRef(null);
  const points = mode === 'gain' ? series.issues : series.monthly;
  const chosen = points.findIndex(p=>keyOf(p)===selection);
  const current = chosen < 0 ? points.length-1 : chosen;
  const point = points[current] ? keyOf(points[current]) : '';
  const [expanded,setExpanded] = useState(false);
  useEffect(()=>{
    const timer = window.setTimeout(()=>replaceView({mode,point:chosen < 0 ? '' : point}),120);
    return ()=>window.clearTimeout(timer);
  },[mode,point,chosen]);
  const hasGaps = mode !== 'gain' && monthly.some((p,i) => i > 0 && p.index > monthly[i-1].index + 1);
  const sample = [...coverage].map(([id,n]) => `${ipoMarketLabel(id)} ${n} 只`).join('、');
  function remember(event) {
    if (!event.target.closest('a.ipo-company-link') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    try {
      sessionStorage.setItem(TREND_RETURN, JSON.stringify({market,mode,selection}));
    } catch { /* session storage is optional */ }
    onOpen?.(event);
  }
  const controls = monthly.length > 1 && <div className="ipo-trend-modes" role="group" aria-label="首日表现图表">
    {Object.entries(MODES).map(([key,label]) =>
      <button type="button" key={key} aria-pressed={mode === key} onClick={() => setSelected(key)}><IPOIcon type={{mean:'market',winRate:'percent',gain:'companies'}[key]}/>{label}</button>)}
  </div>;
  const explorer = <TrendExplorer series={series} mode={mode} selection={selection} setSelection={setSelection}
    onMonthClick={date=>{dialog.current?.close();onMonthClick(date);}}/>;
  return <section id="ipo-history-trend" className="ipo-panel ipo-trend" onClickCapture={remember}>
    <div className="ipo-panel-heading">
      <div>
        <h2><IPOArt kind="chart"/>历史首日涨幅趋势</h2>
        {count > 0 && <p><span className="ipo-large-stat">已上市 {listed} 只 · </span>首日样本 {count} 只{market === 'all' && <span>（{sample}）</span>}</p>}
      </div>
      {count>0 && <div className="ipo-trend-actions">
        {count>1 && <button type="button" onClick={()=>{setExpanded(true);dialog.current.showModal();}}><IPOIcon type="expand"/>全屏</button>}
        <IPOShare kind="history" mode={mode} records={records} market={market==='all' ? '' : market}
          month="" period={period.label} point={current}
          path={()=>viewUrl({mode,point,from:period.from,to:period.to},'ipo-history-trend').href}/>
      </div>}
      {controls}
    </div>
    {pinned && <button type="button" onClick={onResetPeriod}>{period.label} · 恢复滚动日期 ×</button>}
    <dialog ref={dialog} className="ipo-chart-dialog" aria-label="首日表现全屏图表" onClose={()=>setExpanded(false)}>
      {expanded && count>0 && <><header><h2><IPOArt kind="chart"/>{ipoMarketLabel(market) || '跨市场'} · {MODES[mode]}</h2>
        <button type="button" onClick={()=>dialog.current.close()}>退出全屏 ×</button></header>
        <p>{period.label} · 首日样本 {count} 只</p>{controls}{explorer}</>}
    </dialog>
    {count ? <>
      <TrendSummary summary={summary} best={best}/>
      {count > 1 ? explorer
        : <div className="ipo-trend-single"><IssueFocus point={best}/></div>}
      {mode!=='gain' && point && <div className="ipo-month-export"><span>{point} · {points[current].count} 只</span>
        <IPOShare kind="history" buttonLabel="分享当月" mode={mode} records={records} market={market==='all'?'':market}
          month={point} period={period.label} point={current}
          path={()=>viewUrl({mode,point,month:point,page:'',group:'',performance:'',thousand:'',from:period.from,to:period.to},'ipo-history-trend').href}/>
      </div>}
      <details className="ipo-summary-months"><summary>月度明细 · {monthly.length} 个月</summary>
        <div className="ipo-table-scroll" role="region" tabIndex={0} aria-label="按上市月份汇总首日涨幅">
          <table className="ipo-table"><thead><tr>{['月份','样本','月均涨幅','中位数','上涨','胜率','破发'].map(s=><th scope="col" key={s}>{s}</th>)}</tr></thead>
            <tbody>{monthly.slice().reverse().map(m=><tr key={m.date}>
              <td><button type="button" onClick={()=>{setSelection(m.date);onMonthClick(m.date);}}>{m.date} →</button></td>
              <td>{m.count}</td><td>{percent(m.mean)}</td><td>{percent(m.median)}</td><td>{m.wins}</td><td>{rate(m.winRate)}</td><td>{m.losses}</td>
            </tr>)}</tbody></table>
        </div>
      </details>
      <p className="ipo-caption"><span className="ipo-cohort-note">上市 {listed} 只 · {sample}。首日涨幅中位数 {percent(summary.median)}，最高 <IssueLink record={best.record}>{best.record.name} {percent(best.gain)}</IssueLink>。</span><b>上涨 {wins} 只 · 平盘 {flat} 只 · 破发 {losses} 只</b> 打新胜率为首日收盘高于发行价的比例。平盘计入样本，缺失数据不计。未计中签率和费用。{hasGaps && '没有首日样本的月份留空。'}</p>
    </> : <p className="ipo-caption">{listed ? `已上市 ${listed} 只，暂无可核实的首日涨跌幅，暂不计算胜率。`
      : '当前筛选范围内还没有确认上市的新股，定价和预计上市记录不计入胜率。'}</p>}
  </section>;
}
