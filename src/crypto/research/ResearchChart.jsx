import {useEffect,useRef,useState} from 'react';
import {liveEmaDefinitions} from './live-chart.js';

import {EMA_COLORS} from './chart-options.js';
const number=value=>value.toLocaleString('zh-CN',{maximumFractionDigits:2});
const stamp=value=>new Intl.DateTimeFormat('zh-CN',{timeZone:'UTC',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));

export default function ResearchChart({points,selectedKeys,symbol,stale=false,region=null}) {
 const host=useRef(null),[width,setWidth]=useState(800),[count,setCount]=useState(90),[offset,setOffset]=useState(0),[cursor,setCursor]=useState(null);
 useEffect(()=>{const observer=new ResizeObserver(entries=>setWidth(Math.max(280,entries[0].contentRect.width)));observer.observe(host.current);return()=>observer.disconnect();},[]);
 const mobile=width<600,visibleCount=Math.min(count,mobile?60:count),end=Math.max(visibleCount,points.length-offset),visible=points.slice(Math.max(0,end-visibleCount),end);
 const displayedRegion=offset===0?region:null;
 const values=[...visible.flatMap(p=>[p.high,p.low,...selectedKeys.map(key=>p[key]).filter(v=>v!==null)]),...(displayedRegion?[displayedRegion.lower,displayedRegion.upper]:[])],min=Math.min(...values),max=Math.max(...values),padding=(max-min||max*.01)*.08;
 const left=8,right=mobile?66:78,top=12,bottom=244,height=318,plotWidth=width-left-right,span=max-min+2*padding;
 const x=i=>left+(i+.5)*plotWidth/visible.length,y=v=>top+(max+padding-v)/span*(bottom-top),bar=Math.max(1,plotWidth/visible.length*.62),maxVolume=Math.max(...visible.map(p=>p.volume),1);
 const current=visible[Math.min(cursor??visible.length-1,visible.length-1)];
 const choose=e=>{const box=e.currentTarget.getBoundingClientRect();setCursor(Math.max(0,Math.min(visible.length-1,Math.floor(((e.clientX-box.left)/box.width*width-left)/plotWidth*visible.length))));};
 return <div className="cr-chart" ref={host}>
  <div className="cr-candle-readout" aria-live="polite">
   <div className="cr-candle-time"><b>{stamp(current.openedAt)} UTC</b><span>{current.state==='forming'?(stale?'采集时未收盘':'本根尚未收盘'):'已收盘'}</span></div>
   <div className="cr-candle-values">
    {[["开",current.open],["高",current.high],["低",current.low],["收",current.close]].map(([label,value])=><span key={label}>{label} <strong>{number(value)}</strong></span>)}
    <span>量 <strong>{number(current.volume)}</strong> {symbol}</span>
   </div>
  </div>
  <svg viewBox={`0 0 ${width} ${height}`} role="img" tabIndex="0" aria-label={`${symbol} 现货 K 线与成交量。左右方向键逐根查看，图下可调整历史区间。`} onPointerMove={choose} onPointerLeave={()=>setCursor(null)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setCursor(i=>Math.max(0,Math.min(visible.length-1,(i??visible.length-1)+(e.key==='ArrowLeft'?-1:1))));}}}>
   {[0,1,2,3,4].map(i=>{const value=max+padding-i*span/4;return <g key={i}><line x1={left} x2={width-right} y1={y(value)} y2={y(value)} className="cr-grid"/><text x={width-right+8} y={y(value)+4}>{number(value)}</text></g>;})}
   {displayedRegion&&<g className="cr-region-overlay"><rect x={left} y={y(displayedRegion.upper)} width={plotWidth} height={Math.max(2,y(displayedRegion.lower)-y(displayedRegion.upper))} fill="var(--wt-ui-accent)" opacity=".14"/><line x1={left} x2={width-right} y1={y(displayedRegion.price)} y2={y(displayedRegion.price)} stroke="var(--wt-ui-accent)" strokeDasharray="6 3"/></g>}
   {visible.map((p,i)=>{const color=p.close>=p.open?'var(--wt-ui-positive)':'var(--wt-ui-negative)';return <g key={p.openedAt} opacity={p.state==='forming'?.65:1}><line x1={x(i)} x2={x(i)} y1={y(p.high)} y2={y(p.low)} stroke={color}/><rect x={x(i)-bar/2} y={y(Math.max(p.open,p.close))} width={bar} height={Math.max(1,Math.abs(y(p.open)-y(p.close)))} fill={color}/><rect x={x(i)-bar/2} y={291-p.volume/maxVolume*32} width={bar} height={p.volume/maxVolume*32} fill={color} opacity=".35"/></g>;})}
   {selectedKeys.map(key=><path key={key} d={visible.map((p,i)=>p[key]===null?'':`${i===0||visible[i-1][key]===null?'M':'L'}${x(i)},${y(p[key])}`).join(' ')} fill="none" stroke={EMA_COLORS[key]} strokeWidth="1.6"/>)}
   {cursor!==null&&<line x1={x(Math.min(cursor,visible.length-1))} x2={x(Math.min(cursor,visible.length-1))} y1={top} y2={291} className="cr-crosshair"/>}
   {[0,Math.floor(visible.length/2),visible.length-1].map((i,index)=><text key={i} x={index===0?left:index===2?width-right:x(i)} y={313} textAnchor={index===0?'start':index===2?'end':'middle'}>{stamp(visible[i].openedAt)}</text>)}
  </svg>
  <div className="cr-chart-controls"><label>查看历史<input type="range" aria-label="查看 K 线历史区间" min="0" max={Math.max(0,points.length-visibleCount)} value={Math.max(0,points.length-visibleCount-offset)} onChange={e=>{setOffset(points.length-visibleCount-Number(e.target.value));setCursor(null);}}/></label><label className="cr-chart-density">显示<select aria-label="K 线显示密度" value={count} onChange={e=>{setCount(Number(e.target.value));setCursor(null);}}>{[60,90,180].map(v=><option key={v} value={v}>{v} 根</option>)}</select></label><button className="wt-text-button" onClick={()=>{setOffset(0);setCursor(null);}}>回到快照末端</button></div>
  <p className="cr-caption">成交量以 {symbol} 计；K 线按 UTC 划分。{selectedKeys.length>0&&`${selectedKeys.map(key=>liveEmaDefinitions[key].label).join(' / ')} 为当前周期的指数移动平均线。`}</p>
  {region&&<p className="cr-caption">所选区域 {number(region.lower)} – {number(region.upper)} USDT，依据截至 {stamp(region.confirmedAt)} UTC 的完整样本计算。{offset===0?'只作当前快照参考，非逐日回测。':'查看历史期间隐藏区域；回到快照末端可显示。'}</p>}
 </div>;
}
