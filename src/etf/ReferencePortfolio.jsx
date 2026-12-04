import {useState} from 'react';
import {BrandIcon} from '../platform/PlatformUI.jsx';
import {INDEX_CONTENT,INDEX_COLORS,indexContent,encyclopediaHref} from './index-content.js';
import {useReferencePortfolios} from './useReferencePortfolios.js';
import './etf-v2.css';

export function PortfolioGraphic({resource,compact=false}){
  const [expanded,setExpanded]=useState(false);
  const data=resource?.data,rows=data?.holdings||[];
  const total=rows.reduce((sum,row)=>sum+row.weight,0);
  const stops=rows.reduce((state,row,index)=>({end:state.end+row.weight,parts:[...state.parts,`${INDEX_COLORS[index%INDEX_COLORS.length]} ${state.end}% ${state.end+row.weight}%`]}),{end:0,parts:[]});
  const gradient=rows.length?`conic-gradient(${stops.parts.join(',')},#e4eaf5 ${total}% 100%)`:'#e8eef6';
  if(!rows.length)return <div className="etf-data-empty" role="status">{resource?.loading?'正在读取发行方披露持仓…':'持仓数据暂时无法更新'}{!resource?.loading&&<button onClick={resource?.refresh}>重新读取</button>}</div>;
  return <><p className="etf-source-line">参考ETF：{data.ticker} · 披露日 {data.as_of} · <a href={data.source_url} target="_blank" rel="noopener noreferrer">{data.source} ↗</a>{resource.error||resource.meta?.status==='stale'?' · 上次有效披露':''}</p><div className={`etf-portfolio-graphic ${compact?'is-compact':''}`}><div className="etf-portfolio-breakdown"><div className="etf-donut-area"><div className="etf-reference-donut" style={{background:gradient}} role="img" aria-label={`前十大合计${total.toFixed(2)}%，其余${(100-total).toFixed(2)}%`}><div><small>前十大占比</small><strong>{total.toFixed(2)}%</strong></div></div><small className="etf-donut-note">其余成分 {(100-total).toFixed(2)}%</small></div>{!compact&&<ul className="etf-portfolio-legend">{rows.map((row,index)=><li key={row.symbol||row.name}><i style={{background:INDEX_COLORS[index%INDEX_COLORS.length]}}/><span title={row.name}>{row.name}</span><b>{row.weight.toFixed(2)}%</b></li>)}<li><i style={{background:"#e4eaf5"}}/><span>前十以外</span><b>{(100-total).toFixed(2)}%</b></li></ul>}</div><div className="etf-holdings-bars">{(expanded||compact?rows:rows.slice(0,6)).map((row,index)=><div key={row.symbol||row.issuer_name}><div><b>{row.name}</b><span>{row.symbol}</span><strong>{row.weight.toFixed(2)}%</strong></div><i><i style={{width:`${row.weight/Math.max(...rows.map(item=>item.weight))*100}%`,background:INDEX_COLORS[index%INDEX_COLORS.length]}}/></i></div>)}{!compact&&<button className="wt-text-action" onClick={()=>setExpanded(value=>!value)}>{expanded?'收起持仓 ↑':`展开全部 ${rows.length} 项持仓 ↓`}</button>}</div></div><p className="etf-portfolio-note">{data.ticker} 的披露持仓用于理解指数，不等同于具体QDII基金的实际持仓。</p></>;
}

export function ReferenceHoldingsCard({indexKey,compact=true}){
  const refs=useReferencePortfolios({keys:[indexKey]});
  const index=indexContent(indexKey);
  return <section className="etf-reference-card"><h3><BrandIcon symbol={index.symbol}/>{index.name} · 核心持仓</h3><PortfolioGraphic resource={refs[indexKey]} compact={compact}/><a className="wt-text-action" href={encyclopediaHref(indexKey)}>了解指数及编制方式 →</a></section>;
}

export function IndexSelector({selected,onChange}){
  return <div className="etf-index-selector" role="group" aria-label="选择指数">{INDEX_CONTENT.map(item=><button key={item.key} aria-pressed={item.key===selected} onClick={()=>onChange(item.key)}>{item.name}</button>)}</div>;
}

