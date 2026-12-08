import { useMemo, useState } from 'react';
import { BrandIcon } from '../../platform/PlatformUI.jsx';
import { BTC_CASES, caseSeries, historicalSeries, lessonCase } from './btc-history-model.js';
import HistoricalCandleChart from './HistoricalCandleChart.jsx';
import IndicatorPrimer, { IndicatorReading } from './IndicatorPrimer.jsx';
import { availableSwings, referenceZone } from './case-study-model.js';
import { CaseStudyControls, CaseStudyReading } from './CaseStudyPractice.jsx';
import './btc-history.css';

const number=(value,digits=1)=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
const percent=value=>`${value>0?'+':''}${number(value,2)}%`;

export default function BtcHistoricalCase({history,order}) {
  const focus=lessonCase(order);
  const [caseId,setCaseId]=useState(focus.study.id),[selectedDate,setSelectedDate]=useState(focus.date),[anchorDate,setAnchorDate]=useState(focus.date);
  const [through,setThrough]=useState(null),[ema,setEma]=useState(order<19||order>21),[bands,setBands]=useState(order===18),[note,setNote]=useState('');
  const [topic,setTopic]=useState(order===14||order===21?'volume':order===20?'fibonacci':order===19?'support':order===18?'bands':order===17?'golden':'ema');
  const [side,setSide]=useState('support'),[basis,setBasis]=useState('wick'),[swingId,setSwingId]=useState(''),[ratio,setRatio]=useState(.382);
  const series=useMemo(()=>historicalSeries(history?.candles||[]),[history]);
  if(!history||!series.length)return <p role="status">历史案例数据暂不可用，仍可切换到原理练习。</p>;
  const study=BTC_CASES.find(item=>item.id===caseId),full=caseSeries(series,study),points=caseSeries(series,study,through||study.end);
  const selected=points.find(row=>row.date===selectedDate)||points.at(-1),index=points.findIndex(row=>row.date===selected.date);
  const event=study.events.find(item=>item.date===selected.date);
  const archive=history.archives.find(item=>item.month===selected.date.slice(0,7));
  const select=date=>{setSelectedDate(date);setAnchorDate(date);};
  const chooseCase=item=>{setCaseId(item.id);select(item.focus);setThrough(null);setNote('');};
  const nextDay=()=>{const last=full.findIndex(row=>row.date===(through||selected.date)),next=full[last+1];if(next){setThrough(next.date);select(next.date);}};
  const gold=selected.ema10>selected.ema20;
  const previous=series[series.findIndex(row=>row.date===selected.date)-1];
  const zone=referenceZone(points,caseId,selected.date,side,basis),swings=availableSwings(points,caseId,selected.date);
  const swing=swings.find(item=>item.id===swingId)||swings[0];
  const overlay=topic==='support'&&zone?{type:'zone',...zone}:topic==='fibonacci'&&swing?{type:'fib',...swing,ratio}:null;
  return <section className="fl-history" aria-label="BTC 真实历史案例">
    <div className="fl-history-cases" role="group" aria-label="选择 BTC 历史片段">{BTC_CASES.map(item=><button type="button" key={item.id} aria-pressed={caseId===item.id} onClick={()=>chooseCase(item)}><span>{item.label}</span><small>{item.period}</small></button>)}</div>
    <header className="fl-history-heading"><BrandIcon symbol="BTC"/><div><h3>{study.title}</h3><p>{study.start} — {study.end} · Binance USDⓈ-M 永续合约 · 历史数据</p></div></header>
    <IndicatorPrimer topic={topic} onTopicChange={setTopic} order={order} points={points} selectedDate={selected.date} onLocate={(topic,date)=>{select(date);if(topic==='bands')setBands(true);else setEma(true);}}/>
    <CaseStudyControls topic={topic} side={side} setSide={setSide} basis={basis} setBasis={setBasis} zone={zone} swings={swings} swing={swing} setSwing={setSwingId} ratio={ratio} setRatio={setRatio} selected={selected}/>
    <div className="fl-history-toolbar"><div className="fl-history-price"><time>{selected.date} UTC</time><b>{number(selected.close)} <small>USDT</small></b><span className={selected.change>=0?'fl-positive':'fl-negative'}>{percent(selected.change)} <small>较前收</small></span></div>
      <div className="fl-history-toggles" role="group" aria-label="图表指标"><button type="button" aria-pressed={ema} onClick={()=>setEma(!ema)}><i className="fl-h-ema-key"/>EMA10 / 20</button><button type="button" aria-pressed={bands} onClick={()=>setBands(!bands)}><i className="fl-h-band-key wt-tone-teal"/>布林带 20, 2</button></div>
    </div>
    <div className="fl-history-ohlc" aria-live="polite"><span>开 <b>{number(selected.open)}</b></span><span>高 <b>{number(selected.high)}</b></span><span>低 <b>{number(selected.low)}</b></span><span>收 <b>{number(selected.close)}</b></span></div>
    <HistoricalCandleChart points={points} selectedDate={selected.date} anchorDate={anchorDate} onSelect={setSelectedDate} ema={ema} bands={bands} overlay={overlay} volumeReference={topic==='volume'?selected.volume/selected.volumeRatio:null}/>
    <div className="fl-history-legend">{ema&&<><span className="fl-h-ema-key">━ EMA10 · {number(selected.ema10)}</span><span className="fl-h-slow-key wt-tone-purple">━ EMA20 · {number(selected.ema20)}</span></>}{bands&&<span className="fl-h-band-key wt-tone-teal">━ 布林上 / 中 / 下 · {number(selected.bb.upper,0)} / {number(selected.bb.middle,0)} / {number(selected.bb.lower,0)}</span>}</div>
    <label className="fl-history-date">观察日期 <input type="range" min="0" max={points.length-1} value={index} onChange={event=>select(points[Number(event.target.value)].date)} aria-valuetext={`${selected.date} 收盘 ${number(selected.close)} USDT`}/><time>{selected.date}</time></label>
    <CaseStudyReading topic={topic} selected={selected} zone={zone} swing={swing} ratio={ratio}/>
    <IndicatorReading selected={selected} previous={previous} ema={ema} bands={bands}/>
    <div className="fl-history-task"><b>{caseId===focus.study.id?'本节观察':'对照观察'}</b><div>{caseId===focus.study.id?focus.prompt:<>比较这个片段的价量、均线与波动范围，再与本节的「{focus.study.label}」对照。同一种信号的后续表现相同吗？<button className="wt-text-button" onClick={()=>{chooseCase(focus.study);select(focus.date);}}>返回本节案例 →</button></>}</div></div>
    <div className="fl-history-replay"><div><b>{through?`回看到 ${through} 收盘`:'按当时的信息，重新看一次'}</b><p>{through?'后续 K 线与事件尚未展示。先记下判断，再揭开下一日。':'先选择一个日期，隐藏后续走势，再逐日检验自己的观察。'}</p></div><div>{through?<><button className="wt-button wt-primary" disabled={through===study.end} onClick={nextDay}>揭开下一日 →</button><button className="wt-button" onClick={()=>setThrough(null)}>显示完整片段</button></>:<button className="wt-button wt-primary" onClick={()=>{setThrough(selected.date);setAnchorDate(selected.date);}}>只看到这一天</button>}</div></div>
    <div className="fl-history-events" role="group" aria-label="定位关键日期">{study.events.filter(item=>!through||item.date<=through).map(item=><button key={item.date} type="button" aria-pressed={selected.date===item.date} onClick={()=>select(item.date)}><time>{item.date.slice(5)}</time>{item.title}</button>)}</div>
    <div className="fl-history-reading"><div><span className="fl-history-label">当日事实</span><h4>{event?.title||`${selected.date} · 读这根 K 线`}</h4><p>{event?.note||`开盘 ${number(selected.open)}，收盘 ${number(selected.close)}，全天在 ${number(selected.low)} — ${number(selected.high)} USDT 之间成交。先区分日内范围与收盘变化，再看指标。`}</p></div>
      <dl><div><dt>均线关系</dt><dd>{selected.cross?selected.cross==='golden'?'当日金叉':'当日死叉':gold?'EMA10 在 EMA20 上方':'EMA10 在 EMA20 下方'}</dd></div><div><dt>当日成交量</dt><dd>{number(selected.volume,2)} BTC</dd></div><div><dt>成交量 / 前 20 日均量</dt><dd>{number(selected.volumeRatio,2)} 倍</dd></div><div><dt>布林带宽</dt><dd>{number(selected.bb.width,2)}%</dd></div></dl></div>
    {through&&<label className="fl-history-notes">揭开下一日之前，写下你的观察<textarea value={note} maxLength={600} onChange={event=>setNote(event.target.value)} placeholder="我看到了……；还不能确认……；如果出现……，我会重新检查。"/><small>仅保留在本次案例中，不上传、不保存。</small></label>}
    <details className="fl-history-method"><summary>数据来源与指标口径</summary><p>BTCUSDT 永续合约成交价日线，UTC 00:00 开始；不是现货、指数价或标记价。这里没有 OI、资金费率或清算记录，不能由这些 K 线推算强平事件。</p><p>EMA10 / EMA20 以各自首 N 根收盘均值初始化，α = 2 / (N + 1)，从 2023-10-01 开始预热后截取案例。金叉 / 死叉指 EMA10 在日线收盘时上穿 / 下穿 EMA20，不是 SMA50 / SMA200 的交叉。</p><p>布林带中轨为含当日的 20 根收盘均值，上下轨为均值 ± 2 倍总体标准差；带宽 =（上轨 − 下轨）/ 中轨。成交量单位 BTC，比较基准为不含当日的前 20 日均量。指标由原始数据本地计算，不使用后续价格。</p><p>历史窗口为学习选例，不代表完整策略回测。真实价格与原理练习中的假设交易参数分别标识。</p><a href={archive?.url||history.sourceUrl} target="_blank" rel="noopener noreferrer">下载 {selected.date.slice(0,7)} 官方原始数据 ↗</a><a href={history.sourceUrl} target="_blank" rel="noopener noreferrer">公开数据与校验说明 ↗</a><small>11 个月数据包已校验 SHA256 · 采集于 {history.capturedAt.slice(0,10)} · 保存 336 根日线</small></details>
    <p className="fl-history-source">来源：<a href={history.sourceUrl} target="_blank" rel="noopener noreferrer">Binance Public Data ↗</a> · 真实历史行情，不是实时价格或交易信号</p>
  </section>;
}
