import {useState,useSyncExternalStore} from 'react';
import {BrandIcon,Dialog} from './PlatformUI.jsx';
import {usePublicSnapshot} from '../data/usePublicSnapshot.js';
import {formatPercent} from '../data/model.js';
import {beijingTime,priceText} from '../crypto/crypto-model.js';
import {getCryptoAssetPage} from '../crypto/crypto-seo.js';

const PERIODS=[['1h','1小时'],['4h','4小时'],['1d','日线'],['1w','周线']];
const fmt=value=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:2}):'—';
const subscribeViewport=callback=>{window.addEventListener('resize',callback);return()=>window.removeEventListener('resize',callback);};
const narrowViewport=()=>window.innerWidth<=760;

export function CandlestickChart({candles=[],period='1d',large=false}){
  const [selected,setSelected]=useState(null);
  const narrow=useSyncExternalStore(subscribeViewport,narrowViewport,()=>false);
  if(candles.length<2)return <div className="wt-candle-empty">暂无可核验的开高低收数据</div>;
  const width=narrow?360:720,height=large?330:narrow?210:170,left=9,right=narrow?57:62,top=8,bottom=27;
  const plotWidth=width-left-right,priceHeight=height-bottom-35-top;
  const low=Math.min(...candles.map(row=>row.low)),high=Math.max(...candles.map(row=>row.high));
  const padding=(high-low||high*.01)*.08,minimum=low-padding,maximum=high+padding,span=maximum-minimum;
  const maxVolume=Math.max(1,...candles.map(row=>row.volume||0));
  const step=plotWidth/candles.length,body=Math.max(2,step*.56),y=price=>top+(maximum-price)/span*priceHeight;
  const ticks=[0,.25,.5,.75,1],dateIndices=[0,Math.floor(candles.length/3),Math.floor(candles.length*2/3),candles.length-1];
  const selection=selected!==null?candles[selected]:null;
  return <div className="wt-candle-plot"><svg role="img" aria-label={`${candles.length}根${PERIODS.find(row=>row[0]===period)?.[1]||''}K线，时间为UTC`} viewBox={`0 0 ${width} ${height}`}>
    {ticks.map(ratio=><g key={ratio}><line x1={left} x2={width-right} y1={top+ratio*priceHeight} y2={top+ratio*priceHeight} stroke="#e6edf7" strokeDasharray="3 3"/><text x={width-right+9} y={top+ratio*priceHeight+4} fill="#667d9e" fontSize="11">{fmt(maximum-ratio*span)}</text></g>)}
    {dateIndices.map(index=><g key={index}><line x1={left+(index+.5)*step} x2={left+(index+.5)*step} y1={top} y2={height-bottom} stroke="#edf2f9"/><text x={left+(index+.5)*step} y={height-8} textAnchor={index===0?'start':index===candles.length-1?'end':'middle'} fill="#657b9b" fontSize="11">{new Date(candles[index].time*1000).toISOString().slice(period==='1h'?11:5,period==='1h'?16:10)}</text></g>)}
    {candles.map((row,index)=>{const x=left+(index+.5)*step,color=row.close>=row.open?'#169963':'#dc5460';return <g key={row.time} tabIndex={0} role="img" aria-label={`${new Date(row.time*1000).toISOString()} 开${fmt(row.open)} 高${fmt(row.high)} 低${fmt(row.low)} 收${fmt(row.close)}`} onMouseEnter={()=>setSelected(index)} onMouseLeave={()=>setSelected(null)} onFocus={()=>setSelected(index)} onBlur={()=>setSelected(null)}><title>{`开 ${fmt(row.open)} · 高 ${fmt(row.high)} · 低 ${fmt(row.low)} · 收 ${fmt(row.close)}`}</title><line x1={x} x2={x} y1={y(row.high)} y2={y(row.low)} stroke={color} strokeWidth="1.2"/><rect x={x-body/2} width={body} y={Math.min(y(row.open),y(row.close))} height={Math.max(1.2,Math.abs(y(row.open)-y(row.close)))} fill={color} rx=".5"/>{row.volume!==null&&<rect x={x-body/2} width={body} y={height-bottom-26*(row.volume/maxVolume)} height={26*(row.volume/maxVolume)} fill={color} opacity=".24"/>}</g>;})}
  </svg>{selection&&<div className="wt-candle-tooltip">开 {fmt(selection.open)} 高 {fmt(selection.high)} 低 {fmt(selection.low)} 收 {fmt(selection.close)}</div>}</div>;
}

export default function CryptoCandles({symbol}){
  const [period,setPeriod]=useState('1d'),[expanded,setExpanded]=useState(false);
  const resource=usePublicSnapshot(`/api/market/charts/${symbol}?period=${period}`,{interval:60000});
  const data=resource.data;
  const dates=data?.as_of?beijingTime(data.as_of,{full:true}):'等待有效行情';
  const toolbar=<div className="wt-candle-periods" role="group" aria-label={`${symbol}K线周期`}>{PERIODS.map(([key,label])=><button key={key} aria-pressed={period===key} onClick={()=>setPeriod(key)}>{label}</button>)}</div>;
  const chart=<>{data?<CandlestickChart candles={data.candles} period={period} large={expanded}/>:<div className="wt-candle-empty" role="status">{resource.loading?'正在读取真实K线…':'K线暂时无法读取'}{!resource.loading&&<button onClick={resource.refresh}>重新读取</button>}</div>}<div className="wt-candle-source"><span>{data?.source||'行情'} · {dates}{resource.error||resource.meta?.status==='stale'?' · 上次快照':''}</span><span>K线时区 UTC{data?.change_pct!=null?' · 涨跌较前收':''}</span></div></>;
  return <section className={`wt-crypto-chart wt-tone-${symbol==='BTC'?'amber':'purple'}`} aria-label={`${symbol}行情及K线`}><header><div className="wt-candle-identity"><BrandIcon symbol={symbol}/><div><a href={getCryptoAssetPage(symbol)?.path || '/crypto?view=market'} className="wh-asset-analysis-link" aria-label={`打开 ${symbol} 深入分析`}><b>{symbol==='BTC'?'比特币':'以太坊'} · {symbol}</b></a><div className="wt-candle-value"><strong>{priceText(data?.price,{currency:true})}</strong><span className={`wt-change ${data?.change_pct>=0?'is-up':'is-down'}`}>{formatPercent(data?.change_pct)}</span></div></div></div><div className="wt-candle-actions">{toolbar}<button className="wt-text-action" onClick={()=>setExpanded(true)}>查看完整K线 ↗</button></div></header>{chart}{expanded&&<Dialog className="wt-chart-dialog" title={`${symbol==='BTC'?'比特币':'以太坊'} · ${symbol} K线`} onClose={()=>setExpanded(false)}><div className="wt-chart-dialog-tools">{toolbar}</div>{chart}</Dialog>}</section>;
}
