import {HoldPosterShare} from './HoldShare.jsx';
import {filteredShareUrl} from './hold-poster-model.js';
import {SITE_ORIGIN} from '../seo/seo-content.js';
import {Arrow} from '../platform/PlatformUI.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import {EquityMark} from './EquityMark.jsx';
import {csvTable,downloadCsv,companyHref} from './hold-utils.js';
import {quantityChange} from './hold-view-model.js';
export function Loading({state,children}){return state.error?<div className="hold-empty" role="alert">{state.error.message} <button className="wt-button" onClick={state.retry}>重试</button></div>:!state.data?<p className="hold-empty" role="status">正在读取公开披露…</p>:children(state.data);}
export function External({href,children}){return href?<a href={href} target="_blank" rel="noopener noreferrer">{children}<Arrow external/></a>:null;}
export function Avatar({person}){return <span className="hold-avatar" aria-hidden="true">{person.avatar?<img src={person.avatar} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true;}}/>:null}<span>{person.initials||person.name?.slice(0,1)}</span></span>;}
export function Metric({label,value,detail}){return <div className="hold-metric"><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>;}
export function Empty({children='当前筛选没有记录。'}){return <p className="hold-empty">{children}</p>;}
export function Search({value,onChange,placeholder='搜索机构、人物或股票代码'}){return <label className="hold-search"><PlatformIcon type="search"/><input className="wt-input" value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}/></label>;}
export function Export({name,headers,rows,body}){return <button className="wt-button" onClick={()=>downloadCsv(name+'.csv',body||csvTable(headers,rows))}>导出 CSV</button>;}
export function Sources({sources}){return <div className="hold-sources">{sources?.map((s,i)=><External key={s.url||i} href={s.url}>{s.label||`${s.form||'SEC'} · ${s.filed||'原始披露'}`}</External>)}</div>;}
export function Method(){return <details className="hold-method"><summary>如何阅读公开持仓与变动</summary><p>13F 是报告期末的申报证券快照，存在披露滞后，不等于当前持仓、完整资产或个人净资产。季度变动按同一证券的数量比较，市值变化同时受价格影响。新建仓与清仓仅指两份完整公开表之间的变化；保密处理显示“新披露 / 未再披露”。</p><p>股票 / ETF、CALL、PUT、认股权证与本金类分开统计；期权申报价值不是权利金或净风险敞口。缺少整季报告时显示“待对比”，不按零计算。共同持仓仅比较同一报告期内、已映射股票代码的普通证券；多家机构可能有不同策略和重复受托账户，不汇总为市场占有率。</p><a href="/hold/methodology">完整口径与更新方式 <Arrow/></a></details>;}

export function Pagination({page,pages,total,setPage}){return <div className="hold-pagination"><span>{total} 条 · 第 {page} / {pages} 页</span><button className="wt-button" disabled={page===1} onClick={()=>setPage(page-1)}>上一页</button><button className="wt-button" disabled={page===pages} onClick={()=>setPage(page+1)}>下一页</button></div>;}

export function StockMark(props){return <EquityMark {...props}/>;}
export function Security({row,linked=true}){
  const content=<><StockMark symbol={row.ticker} name={row.displayName}/><span title={`${row.name||row.displayName} · ${row.cusip||row.ticker||''}`}><strong>{row.ticker||row.displayName||row.name}</strong><small>{row.ticker?row.displayName:`CUSIP ${row.cusip}`}</small></span></>;
  return row.ticker&&linked?<a className="hold-security" href={companyHref(row.ticker)}>{content}</a>:<span className="hold-security">{content}</span>;
}
export function Change({row}){return <span className={`hold-state is-${row.state}`}>{quantityChange(row)}</span>;}
export function ChartExport({title,subtitle,rows,source,fileName,sharePath,label='导出图片'}){
  if(!rows.length)return null;
  const path=sharePath||filteredShareUrl(new URL(location.pathname,SITE_ORIGIN),location.search);
  async function renderCanvas(){
    const {renderHoldChart}=await import('./hold-chart-export.js');
    return renderHoldChart({title,subtitle,rows,source,path});
  }
  return <HoldPosterShare title={title} path={path} filename={fileName} renderCanvas={renderCanvas} description={subtitle} buttonLabel={label}/>;
}
