import {useEffect,useMemo,useState} from 'react';
import catalog from '../../catalog/products.v1.json';
import {extractProductRows,mergeProductData,productRoute} from '../product/product-detail-model.js';
import {sortTodayRows} from '../seo/today-data-model.js';
import {beijingTime} from '../crypto/crypto-model.js';
import {DEFAULT_COST,entryCosts,finite,queryState,queryCsv} from './tools-model.js';
import './tools.css';

const money=value=>Number(value).toLocaleString('zh-CN',{style:'currency',currency:'CNY',minimumFractionDigits:2,maximumFractionDigits:2});
const number=(value,digits=2)=>finite(value)?Number(value).toFixed(digits):'—';
const date=value=>value?String(value).includes('T')?beijingTime(value,{full:true}):String(value):'待确认';
const pct=value=>finite(value)?`${Number(value)>0?'+':''}${Number(value).toFixed(2)}%`:'—';
const initialQuery=()=>new URLSearchParams(typeof window==='undefined'?'':window.location.search);
const CATEGORY=[['all','全部基金'],['nasdaq_passive','纳指基金'],['sp500_passive','标普基金'],['us_active','主动基金']];

function SnapshotStatus({snapshot}){
  const label={loading:'正在读取公开快照',fresh:'快照已载入',partial:'部分字段待确认',stale:'历史参考',unavailable:'快照暂不可用'}[snapshot.status]||'待确认';
  return <span className={`tw-snapshot is-${snapshot.status}`} role="status">{label}<small>数据截至 {date(snapshot.as_of||snapshot.asOf)}</small></span>;
}

function ComparisonStatus({rows,data}){
  const types=new Set(rows.filter(Boolean).map(row=>row.product_type));
  return <div className="tw-compare-states">{[['fund','funds','场外'],['etf','etfs','场内']].filter(([type])=>types.has(type)).map(([,key,label])=><div key={key}><span>{label}</span><SnapshotStatus snapshot={data[key]}/></div>)}</div>;
}

export default function ToolsWorkspace(){
  const [view,setView]=useState(()=>['query','cost','compare'].includes(initialQuery().get('view'))?initialQuery().get('view'):'compare');
  const [category,setCategory]=useState(()=>initialQuery().get('category')||'all');
  const [status,setStatus]=useState(()=>initialQuery().get('status')||'all');
  const [sort,setSort]=useState(()=>`${initialQuery().get('sort')||'status'}:${initialQuery().get('direction')||'asc'}`);
  const [search,setSearch]=useState('');
  const [cost,setCost]=useState({...DEFAULT_COST});
  const [compare,setCompare]=useState(['019172','016452']);
  const [data,setData]=useState({funds:{status:'loading',asOf:null,data:[]},etfs:{status:'loading',asOf:null,data:[]}});
  const [history,setHistory]=useState(null);

  useEffect(()=>{
    // A public workspace selector can appear in links; calculation inputs cannot.
    const url=new URL(window.location.href);
    for(const key of [...url.searchParams.keys()])if(!['view','kind','category','status','sort','direction'].includes(key))url.searchParams.delete(key);
    window.history.replaceState(window.history.state,'',`${url.pathname}${url.search}${url.hash}`);
    const controller=new AbortController();
    let active=true;
    const timer=setTimeout(()=>controller.abort(),25000);
    fetch('/api/daily-board',{signal:controller.signal}).then(response=>{if(!response.ok)throw new Error('snapshot');return response.json();}).then(payload=>{if(active)setData({funds:{...payload.funds,data:extractProductRows(payload.funds)},etfs:{...payload.etfs,data:extractProductRows(payload.etfs)}});}).catch(()=>{if(active)setData({funds:{status:'unavailable',data:[]},etfs:{status:'unavailable',data:[]}});}).finally(()=>clearTimeout(timer));
    const reset=event=>{if(event.persisted){setCost({...DEFAULT_COST});setSearch('');setCompare(['019172','016452']);}};
    window.addEventListener('pageshow',reset);
    return()=>{active=false;clearTimeout(timer);controller.abort();window.removeEventListener('pageshow',reset);};
  },[]);
  const products=useMemo(()=>{
    const live=new Map([...data.funds.data,...data.etfs.data].map(row=>[row.code,row]));
    return catalog.products.map(product=>mergeProductData(product,live.get(product.code)));
  },[data]);
  const funds=useMemo(()=>products.filter(row=>row.product_type==='fund'),[products]);
  const visible=useMemo(()=>{
    const needle=search.trim().toLowerCase();
    const selected=funds.filter(row=>(category==='all'||row.categories.includes(category))&&(status==='all'||queryState(row).key===status)&&(!needle||`${row.code} ${row.name}`.toLowerCase().includes(needle)));
    const [key,direction]=sort.split(':');
    return sortTodayRows(selected,key,direction);
  },[category,funds,search,sort,status]);
  const costs=entryCosts(cost);
  const compared=compare.map(code=>products.find(row=>row.code===code));
  const loadHistory=event=>{
    if(!event.currentTarget.open||history)return;
    setHistory({status:'loading'});
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    fetch('/api/subscription_history',{signal:controller.signal}).then(response=>{if(!response.ok)throw new Error('history');return response.json();}).then(setHistory).catch(()=>setHistory({status:'error'})).finally(()=>clearTimeout(timer));
  };
  const download=()=>{
    const blob=new Blob([queryCsv(visible)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');
    anchor.href=url;anchor.download=`基金额度-${data.funds.as_of?.slice(0,10)||'日期待确认'}.csv`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };

  return <main className="wt-main tw-page">
    <header className="tw-heading"><h1>投资工具</h1><span>公开查询与成本计算</span><a href="/guide">购买路径 →</a></header>
    <div className="tw-selector" role="group" aria-label="选择工具">{[['compare','比较基金与 ETF'],['query','查申购额度'],['cost','算买入成本']].map(([key,label])=><button key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}<a href="/etf?sort=premium&direction=desc">查场内溢价 →</a></div>

    {view==='query'&&<section aria-label="基金额度查询">
      <div className="tw-query-heading"><h2>基金申购额度</h2><SnapshotStatus snapshot={data.funds}/><span>{visible.length} 只</span><button className="tw-button" onClick={download} disabled={!visible.length}>导出 CSV</button></div>
      <div className="tw-query-controls"><input aria-label="搜索基金" placeholder="搜索名称或代码" value={search} onChange={event=>setSearch(event.target.value)}/><select aria-label="基金分类" value={category} onChange={event=>setCategory(event.target.value)}>{CATEGORY.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><select aria-label="申购状态" value={status} onChange={event=>setStatus(event.target.value)}>{[['all','全部状态'],['open','开放'],['limited','限额'],['suspended','暂停'],['stale','历史参考'],['unknown','待确认']].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><select aria-label="排序方式" value={sort} onChange={event=>setSort(event.target.value)}>{[['status:asc','状态优先'],['limit:desc','额度从高到低'],['limit:asc','额度从低到高'],['fee:asc','费率从低到高'],['name:asc','名称排序']].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>
      <div className="tw-table-scroll"><table className="tw-table tw-query-table"><thead><tr><th>代码</th><th>基金名称</th><th>代销 / 平台状态</th><th>额度</th><th>费率</th><th>净值</th><th>申购数据日期</th></tr></thead><tbody>{visible.map(row=><tr key={row.code}><td><a href={productRoute(row)}>{row.code}</a></td><td><a className="tw-product-name" title={row.name} href={productRoute(row)}>{row.name}</a></td><td><span className={`tw-state is-${queryState(row).key}`}>{queryState(row).label}</span></td><td>{row.daily_limit||'—'}</td><td>{finite(row.fee_rate)?`${row.fee_rate}%`:'—'}</td><td title={`净值日 ${date(row.nav_as_of||row.nav_date)}`}>{number(row.nav,4)}</td><td>{date(row.subscription_as_of)}</td></tr>)}</tbody></table>{!visible.length&&<p className="tw-empty">没有符合条件的基金。<button onClick={()=>{setSearch('');setCategory('all');setStatus('all');}}>清除筛选</button></p>}</div>
      <details className="tw-notes" onToggle={loadHistory}><summary>已存档的额度变化</summary>{history?.status==='loading'?<p>正在读取历史记录…</p>:history?.status==='error'?<p>历史记录暂时无法读取。</p>:history?.series?.length?<div className="tw-table-scroll"><table className="tw-table"><thead><tr><th>存档日期</th><th>开放</th><th>限额</th><th>暂停</th></tr></thead><tbody>{history.series.slice(-15).map(item=><tr key={item.date}><td>{item.date}</td><td>{item.open??'—'}</td><td>{item.limited??'—'}</td><td>{item.suspended??'—'}</td></tr>)}</tbody></table></div>:<p>暂无已存档记录，不补造历史数据。</p>}</details>
      <details className="tw-notes"><summary>数据口径</summary><p>额度来自代销 / 平台快照，不代表基金公司直销或全部渠道。历史记录不能视为今天可买；净值、申购状态各自保留日期。完整费率、风险和持仓请进入产品详情。</p></details>
    </section>}

    {view==='compare'&&<section className="tw-workspace" aria-label="产品比较"><div className="tw-parameters"><h2>选择两个产品</h2>{compare.map((code,index)=><label key={index}>产品 {index+1}<select aria-label={`产品 ${index+1}`} value={code} onChange={event=>setCompare(previous=>previous.map((value,i)=>i===index?event.target.value:value))}>{products.map(row=><option key={row.code} value={row.code}>{row.code} · {row.name}</option>)}</select></label>)}<p>选择后立即更新，完整资料可点击右侧产品代码查看。</p></div><div className="tw-result"><h2>产品资料对比</h2><ComparisonStatus rows={compared} data={data}/><div className="tw-table-scroll"><table className="tw-table tw-compare-table"><thead><tr><th>项目</th>{compared.map((row,i)=><th key={i}><a href={row?productRoute(row):'#'}>{row?.code||'待选择'}</a></th>)}</tr></thead><tbody>{[
      ['名称',row=><a href={productRoute(row)}>{row.name}</a>],['产品类别',row=>row.product_type==='etf'?'场内 ETF':'场外基金'],['运作费率',row=>finite(row.fee_rate)?`${row.fee_rate}%`:'—'],['规模（亿）',row=>number(row.scale)],['最新净值',row=>number(row.nav,4)],['净值日',row=>date(row.nav_as_of||row.nav_date)],['申购状态',row=>row.product_type==='fund'?queryState(row).label:'交易所买卖'],['代销 / 平台额度',row=>row.product_type==='fund'?row.daily_limit||'—':'—'],['额度日期',row=>row.product_type==='fund'?date(row.subscription_as_of):'—'],['最新参考溢价',row=>row.product_type==='etf'?pct(row.premium):'—'],['场内价格日期',row=>row.product_type==='etf'?date(row.quote_as_of||row.premium_quote_as_of):'—'],['溢价状态',row=>row.product_type==='etf'?row.premium_snapshot_status==='fresh'?'有效快照':'历史 / 待确认':'—'],
    ].map(([label,render])=><tr key={label}><th>{label}</th>{compared.map((row,i)=><td key={i}>{row?render(row):'—'}</td>)}</tr>)}</tbody></table></div></div></section>}

    {view==='cost'&&<section className="tw-workspace" aria-label="买入成本计算"><div className="tw-parameters"><h2>买入参数</h2><span className="tw-assumption">以下费率均为可调整示例</span>{[
      ['amount','本次总预算（含费用）','元',0,1],['subscriptionFee','场外申购费率','%',0,0.01],['premium','场内买入溢价','%',-99,0.1],['commission','场内佣金比例','%',0,0.01],['minimum','单笔最低佣金','元',0,1],
    ].map(([key,label,unit,min,step])=><label key={key}>{label}<div className="tw-number"><input type="number" aria-label={label} min={min} max={key==='subscriptionFee'?100:undefined} step={step} value={cost[key]} onChange={event=>setCost(previous=>({...previous,[key]:event.target.value}))}/><span>{unit}</span></div></label>)}<button className="tw-button" onClick={()=>setCost({...DEFAULT_COST})}>重置示例</button></div><div className="tw-result"><h2>这次买入，多付多少成本？</h2><p className="tw-assumption">同样投入 {money(costs.amount)}，只计算买入环节。</p><div className="tw-cost-summary"><div><span>场外申购成本</span><strong>{money(costs.subscription)}</strong></div><div><span>场内买入成本</span><strong>{money(costs.etf)}</strong></div></div><p className="tw-difference">按当前假设，场内比场外{costs.difference>=0?'多付':'少付'} <b>{money(Math.abs(costs.difference))}</b>。</p><table className="tw-table"><thead><tr><th>成本组成</th><th>场外基金</th><th>场内 ETF</th></tr></thead><tbody><tr><td>申购费</td><td>{money(costs.subscription)}</td><td>—</td></tr><tr><td>佣金</td><td>—</td><td>{money(costs.commission)}</td></tr><tr><td>溢价 / 折价影响</td><td>—</td><td>{money(costs.premium)}</td></tr></tbody></table><p className="tw-footnote">按金额估算，未计交易单位取整、卖出费用、价差、税费和持有期间运作费。不读取历史溢价充当实时买入价格，不预测收益，也不根据此结果推荐产品。</p><details className="tw-notes"><summary>计算口径</summary><p>总预算包含买入费用。场外按外扣法计算：申购费 = 总预算 − 总预算 ÷（1 + 申购费率）。场内先扣佣金，再按输入溢价换算参考资产价值；实际成交与费用以渠道规则为准。<a href="https://www.99fund.com/service/help_detail/10596077.html" target="_blank" rel="noopener noreferrer">基金公司计算说明 ↗</a></p></details><p className="tw-footnote">参数只在本页使用，离开或刷新后清空。</p></div></section>}
  </main>;
}
