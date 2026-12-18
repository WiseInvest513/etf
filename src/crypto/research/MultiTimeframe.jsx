import {useEffect,useRef,useState} from 'react';
import {Arrow,Panel} from '../../platform/PlatformUI.jsx';
import {cryptoClient} from '../crypto-client.js';
import {analyzeMultiTimeframeCandles,MULTI_TIMEFRAME_INTERVALS} from './multi-timeframe.js';
import {chartIntervalLabels} from './live-chart.js';

const number=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{maximumFractionDigits:d}):'—';
const stamp=value=>value?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)):'—';
export default function MultiTimeframe({symbol,interval,onInterval}) {
 const [open,setOpen]=useState(false),[rows,setRows]=useState({}),[loading,setLoading]=useState(false);
 const request=useRef(0);
 useEffect(()=>()=>{request.current+=1;},[]);
 async function load() {
  const id=++request.current;
  setOpen(true);setLoading(true);
  // Sequential, on-demand reads reuse the same client/backend cache as the chart.
  // No extra polling or upstream fan-out; abandoned views stop scheduling reads.
  for(const key of MULTI_TIMEFRAME_INTERVALS) {
   if(id!==request.current)return;
   const path=`analysis?symbol=${symbol}&interval=${key}`;
   let data,error=false,analysis=null;
   try{data=await cryptoClient.fetch(path);}catch{error=true;data=cryptoClient.peek(path)?.data;}
   try{if(data?.data?.candles?.length)analysis=analyzeMultiTimeframeCandles(data.data.candles);}catch{error=true;}
   if(id!==request.current)return;
   setRows(previous=>({...previous,[key]:{analysis,checkedAt:data?.checked_at,stale:error||data?.status!=='fresh'}}));
  }
  if(id===request.current)setLoading(false);
 }
 return <Panel title="把四个周期放在一起看" tone="teal" className="cr-mtf" action={<button className="wt-text-button" disabled={loading} onClick={load}>{loading?'读取周期中…':open?'更新对照':'展开周期对照'}<Arrow/></button>}>
  <p className="cr-caption">同一标的在短线与日线中可能处于不同位置。对照均线、近 20 根区间和成交量，再点周期回到主图。</p>
  {open&&<><div className="cr-table-scroll" role="region" aria-label={`${symbol} 多周期对照表，可横向滚动`} tabIndex="0"><table className="cr-mtf-table"><thead><tr><th>周期 / 收盘时间（北京）</th><th>最近收盘价 · USDT</th><th>EMA10 / 20 / 50 / 200</th><th>20 根区间位置</th><th>量比 · 前 20 根均量</th></tr></thead><tbody>{MULTI_TIMEFRAME_INTERVALS.map(key=>{
   const row=rows[key],a=row?.analysis;
   return <tr key={key} aria-current={key===interval?'true':undefined}><th><button className="wt-text-button" aria-pressed={key===interval} onClick={()=>onInterval(key)}>{chartIntervalLabels[key]}<Arrow/></button><small>{a?stamp(a.latestClosedAt):row?'暂不可用':'待读取'}</small></th>{a?<><td>{number(a.latestClose)}<small>{row.stale?'历史快照 · ':''}检查 {stamp(row.checkedAt)}</small></td><td>{a.ordering?.state==='short_above_long'?'短期均线依次高于长期':a.ordering?.state==='short_below_long'?'短期均线依次低于长期':'均线交错 / 相等'}<small>收盘相对 EMA20 {number(a.comparisons.find(c=>c.key==='ema20')?.distancePercent)}%</small></td><td>{a.window.latestCloseRangePositionPercent===null?'平价区间':`${number(a.window.latestCloseRangePositionPercent,1)}%`}<small>{number(a.window.lowestPrice)} – {number(a.window.highestPrice)}</small></td><td>{a.window.latestVolumeRatioToAverage===null?'均量为零':`${number(a.window.latestVolumeRatioToAverage)} 倍`}<small>{a.sampleCount} 根已收盘</small></td></>:<td colSpan="4">{row?'数据缺失或不足 200 根连续已收盘 K 线；其他周期仍可查看。':'按需读取共享行情…'}</td>}</tr>;
  })}</tbody></table></div><details className="cr-method"><summary>对照口径与指标含义</summary><p>Binance Spot 的 {symbol}/USDT。每行单独保留收盘与检查时间，不保证同一采集时刻；最新未收盘 K 线不参与。20 根分别相当于 5 小时、20 小时、80 小时、20 日，不能当作同一时长。</p><p>区间位置 =（收盘 − 20 根最低）÷（20 根最高 − 最低）。量比 = 最近收盘根成交量 ÷ 前 20 根均量，不含本根。EMA 排列描述位置，不等于刚出现金叉或死叉，也不生成交易信号。</p></details><button className="wt-text-button" onClick={()=>setOpen(false)}>收起对照</button></>}
 </Panel>;
}
