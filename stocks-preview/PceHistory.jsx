import {useState} from 'react';
import {useReadingEvents} from '../src/tools/useReadingEvents.js';
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {macroPeriod,macroTimestamp} from './macro-model.js';
import {humanPoint} from './macro-insights.js';
import {pceTicks} from './macro-pce.js';
import {MACRO_PAGES} from './macro-pages.js';
import {buildIndicator,indicatorPeriod,indicatorValue} from './macro-indicators.js';
import './macro-pce.css';

const colors = ['var(--cn-blue)','var(--pce-core)'];

function Comparison({rows,mode,page,unit,wide}) {
  const policy=page.metric==='fomc';
  const values=rows.flatMap(r=>mode.fields.map(([key])=>r[key])).filter(Number.isFinite);
  if(!mode.fields.some(([key])=>rows.filter(r=>Number.isFinite(r[key])).length>=2)){
    return <p className="mi-empty">同口径数据不足两期，暂不绘制走势。</p>;
  }
  const ticks=pceTicks(values);
  const tick={fontSize:12,fill:'var(--cn-muted)'};
  const height=wide?332:228;
  const points=rows.map(r=>({...r,stamp:Date.parse(r.period)}));
  const label=stamp=>indicatorPeriod(page,new Date(stamp).toISOString().slice(0,10));
  const axisDate=stamp=>label(stamp).slice(2,7).replace('-','/');
  return <div className="mi-pce-chart" style={{height}} role="img" aria-label={page.label+' '+mode.name+'趋势，数值见分期记录'}>
    <ResponsiveContainer width="100%" height={height} minWidth={0} initialDimension={{width:640,height}}>
      <LineChart data={points} margin={{top:12,right:20,left:0,bottom:0}} accessibilityLayer>
        <CartesianGrid vertical={false} stroke="var(--cn-line)" strokeDasharray="4 4"/>
        <XAxis dataKey="stamp" type="number" scale="time" domain={['dataMin','dataMax']} ticks={points.map(p=>p.stamp)}
          tickFormatter={axisDate} interval="preserveStartEnd" minTickGap={32} tickMargin={8} tick={tick} axisLine={false} tickLine={false}/>
        <YAxis domain={[ticks[0],ticks.at(-1)]} ticks={ticks} width={unit==='%'?50:62}
          tickFormatter={value=>unit==='%'?value.toFixed(1)+'%':value+'万'} tick={tick} tickLine={false} axisLine={false}/>
        <Tooltip labelFormatter={stamp=>label(stamp)+' · '+mode.name} formatter={value=>indicatorValue(page,value)}
          contentStyle={{background:'var(--wt-ui-surface)',borderColor:'var(--cn-line)',borderRadius:10,fontSize:14}}/>
        {mode.fields.map(([key,name],i)=><Line key={key} type={policy?'stepAfter':'linear'} dataKey={key} name={name}
          stroke={colors[i]} strokeWidth={2.5} strokeDasharray={i?'6 3':undefined}
          dot={{r:rows.length>20?2:3,strokeWidth:rows.length>20?1:1.5,stroke:'var(--wt-ui-surface)',fill:colors[i]}}
          connectNulls={false} isAnimationActive={false}/>)}
      </LineChart>
    </ResponsiveContainer>
  </div>;
}

function Forecast({page,model,zone}){
  const f=model.forecast;
  if(!f)return <p>{model.reason}</p>;
  const last=f.history.at(-1);
  const value=point=>humanPoint(point,page.metric);
  return <div className="mi-forecast">
    <p><strong>{f.edition||page.label} · 公布前预期 {value(last.consensus)}</strong>
      {f.actual?' · 日历公布值 '+value(f.actual):' · 同次日历结果未收录'}
      {page.metric==='fomc'?'（日历单值）':''}</p>
    <p><a href="https://www.nasdaq.com/market-activity/economic-calendar" target="_blank" rel="noreferrer">Nasdaq ↗</a>
      {' '}留档 {macroTimestamp(last.recorded_at,zone)} · 公布 {macroTimestamp(f.release.at,zone)}</p>
    {f.history.length>1&&<details><summary>查看预期变化</summary>
      {f.history.map(obs=><p key={obs.recorded_at}>{macroTimestamp(obs.recorded_at,zone)} · {value(obs.consensus)}</p>)}
    </details>}
  </div>;
}

export default function IndicatorHistory({data,now,zone,indicator}) {
  const trackRead=useReadingEvents();
  const page=indicator||MACRO_PAGES[0];
  const [choice,setChoice]=useState('');
  const [expanded,setExpanded]=useState(false);
  const [short,setShort]=useState(false);
  const [wide,setWide]=useState(false);
  const model=buildIndicator(page,data,now,zone,Boolean(indicator));
  const {rows,checkedAt,archive,next,modes}=model;
  const mode=modes.find(m=>m.name===choice)||modes[0];
  const latest=rows.at(-1);
  const history=[...rows].reverse();
  const visible=short?rows.slice(-6):rows;
  const hasGaps=mode&&visible.some(r=>mode.fields.some(([key])=>!Number.isFinite(r[key])));
  const period=day=>indicatorPeriod(page,day);
  const value=n=>indicatorValue(page,n);
  const policy=page.metric==='fomc',quarter=page.metric==='gdp';
  const unit=policy?'次调整':quarter?'个季度':'个月';
  const Heading=indicator?'h1':'h2';
  return <section className={'mi-pce'+(wide?' is-wide':'')} aria-labelledby="pce-title">
    <header>
      <Heading id="pce-title"><span aria-hidden="true">{page.icon}</span> {indicator?page.heading:'美国 PCE 价格指数'}</Heading>
      <a href={next?.url||page.source} target="_blank" rel="noreferrer">{model.nextLabel} ↗</a>
    </header>
    {latest&&mode?<div className="mi-pce-grid">
      <div className="mi-pce-trend">
        <div className="mi-pce-summary">
          <time dateTime={quarter||policy?latest.period:macroPeriod(latest.period)}>{period(latest.period)} · {mode.name}</time>
          {modes.length>1&&<div role="group" aria-label={page.label+' 比较口径'}>{modes.map(m=>
            <button key={m.name} aria-pressed={mode===m} onClick={event=>{
              if(mode!==m)trackRead(event,'macro_basis');
              setChoice(m.name);
            }}>{m.name}</button>)}</div>}
        </div>
        <div className="mi-pce-key">{mode.fields.map(([key,name],i)=>
          <div key={key} style={{'--series':colors[i]}}><span>{name}</span><strong>{value(latest[key])}</strong></div>)}</div>
        <Comparison rows={visible} mode={mode} page={page} unit={model.unit} wide={wide}/>
        <div className="mi-plot-controls" aria-label="图表范围" role="group">
          {rows.length>6&&<><button aria-pressed={short} onClick={event=>{if(!short)trackRead(event,'macro_range');setShort(true)}}>近 6 期</button>
            <button aria-pressed={!short} onClick={event=>{if(short)trackRead(event,'macro_range');setShort(false)}}>全部 {rows.length} 期</button></>}
          <button aria-pressed={wide} onClick={()=>setWide(v=>!v)}>{wide?'还原图表':'放大图表'}</button>
        </div>
        <p>{model.note}{hasGaps?' 缺少对应月份时曲线留空。':''}</p>
      </div>
      <div className="mi-pce-records">
        <h3>{policy?'历次调整':quarter?'季度记录':'逐月记录'} · {mode.name}</h3>
        <table aria-label={page.label+mode.name+'变化'}>
          <thead><tr><th scope="col">{policy?'生效日':quarter?'季度':'数据月份'}</th>
            {mode.fields.map(([key,name])=><th key={key} scope="col">{name}</th>)}
            {policy&&<th scope="col">调整</th>}</tr></thead>
          <tbody>{history.slice(0,expanded?history.length:6).map(row=>
            <tr key={row.period}><th scope="row">{period(row.period)}</th>
              {mode.fields.map(([key])=><td key={key}>{value(row[key])}</td>)}
              {policy&&<td>{row.bps>0?'+':''}{row.bps}bp</td>}</tr>)}</tbody>
        </table>
        {rows.length>6&&<button className="wt-text-button" aria-expanded={expanded} onClick={event=>{
          if(!expanded)trackRead(event,'macro_table');
          setExpanded(e=>!e);
        }}>{expanded?'收起记录 ↑':'查看全部 '+rows.length+' '+unit+' ↓'}</button>}
      </div>
    </div>:<p className="mi-empty">暂未取得可核对的历史序列。</p>}
    <footer>
      <Forecast page={page} model={model} zone={zone}/>
      <p><a href={page.source} target="_blank" rel="noreferrer">{page.agency} 原始资料 ↗</a>
        {model.ids.length>0&&' · FRED'}{model.ids.map(id=><a key={id} href={'https://fred.stlouisfed.org/series/'+id} target="_blank" rel="noreferrer">{id} ↗</a>)}</p>
      <p>{checkedAt&&<>{archive?'存档核对':policy?'日程核对':'数据采集'} <time dateTime={checkedAt}>{policy?checkedAt:macroTimestamp(checkedAt,zone)}</time> · </>}{policy?'下次会议与政策生效日分开记录。':'历史数据含修订，与首次公布值可能有差异。'}</p>
      {model.matchedAt&&<p>与 {macroTimestamp(model.matchedAt,zone)} 采集数据的重叠期一致。</p>}
      {next?.checkedOn&&<p>日程核对 {next.checkedOn} · {next.source} 安排可能调整。</p>}
      {!indicator&&<p><a href={page.path}>打开 PCE 独立数据页 →</a></p>}
    </footer>
  </section>;
}
