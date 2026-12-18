import {useEffect,useState} from 'react';
import {Panel,Arrow} from '../platform/PlatformUI.jsx';
import {money,quarter} from './holdings-model.js';
import {HoldPosterShare} from './HoldShare.jsx';
import {commonPosterData,commonSharePath,commonCsvRows,commonHeaders} from './common-poster-model.js';
import './common-share.css';
import {commonPositions,companyHref,num,csvTable,downloadCsv} from './hold-utils.js';
import {commonTopPositions,weightText,quantityChange} from './hold-view-model.js';
import {Avatar,StockMark,Search,Empty,Export,External,Change,Method,ChartExport} from './HoldVisuals.jsx';

function CommonShare({mode,view}){
  const {active,rows,sort,scope,ids,index}=view;
  const ranking=mode==='ranking';
  if(!rows.length||!active)return null;
  const target=active.symbol||active.cusip;
  const title=ranking?(ids.length===1?'机构持仓榜':'共同持仓榜'):(active.symbol||active.name)+' · 机构持仓明细';
  const filename=['WiseTicks','common',scope,ranking?'ranking-'+sort:target,index.currentReportDate].join('-');
  async function renderCanvas(){
    const {createCommonHoldingsPoster}=await import('./common-holdings-poster.js');
    return createCommonHoldingsPoster(commonPosterData(view,mode));
  }
  function exportCsv(){
    downloadCsv(filename+'.csv',csvTable(commonHeaders,commonCsvRows(ranking?rows:[active])));
  }
  return <HoldPosterShare title={title} buttonLabel={ranking?'分享榜单':'分享明细'}
    path={commonSharePath(view,mode)} filename={filename} renderCanvas={renderCanvas} exportCsv={exportCsv}>
    <strong>{title}</strong>
    <span>{quarter(index.currentReportDate)} · {scope==='top'?'前十共同重仓':'全部已映射持仓'}</span>
    <b>{ranking?rows.length+' 个标的':active.holderCount+' 家机构'}</b>
    <span>{ranking?'按当前排序列出前 '+Math.min(rows.length,10)+' 项，CSV 包含所有筛选结果。':'按各机构本季仓位排序，列出持仓权重和股数变化。'}</span>
  </HoldPosterShare>;
}

export default function Common({index}){
  const params=new URLSearchParams(location.search);
  const [ids,setIds]=useState(()=>[...new Set(params.getAll('fund'))].filter(id=>index.funds.some(f=>f.id===id&&f.value!=null)));
  const [scope,setScope]=useState(params.get('scope')==='all'?'all':'top'),[query,setQuery]=useState('');
  const [sort,setSort]=useState(params.get('sort')==='new'?'new':'holders'),[selected,setSelected]=useState(params.get('security'));
  const all=scope==='top'?commonTopPositions(index.funds,ids,index.currentReportDate):commonPositions(index.companies,ids,index.currentReportDate).map(c=>({...c,key:c.symbol,holders:c.holders.sort((a,b)=>b.weight-a.weight),newCount:c.holders.filter(h=>h.state==='new').length}));
  const q=query.trim().toLowerCase();
  const rows=all.filter(c=>[c.name,c.symbol,c.cusip,...c.holders.map(h=>h.name)].join(' ').toLowerCase().includes(q)).sort((a,b)=>(sort==='new'?b.newCount-a.newCount:0)||b.holderCount-a.holderCount);
  const active=rows.find(c=>c.key===selected)||rows[0];
  const security=active?.key;
  useEffect(()=>{
    const url=new URL(location.href);
    url.searchParams.delete('fund');
    ids.forEach(id=>url.searchParams.append('fund',id));
    for(const [key,value] of [['scope',scope==='all'&&scope],['sort',sort==='new'&&sort],['security',(selected||query)&&security]]){
      if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
    }
    if(url.href!==location.href)history.replaceState(history.state,'',url);
  },[ids,scope,sort,security,selected,query]);
  const view={index,ids,scope,sort,query,selected,rows,active};
  const records=commonCsvRows(rows);
  return <>
    <div className="hold-period-line"><strong>{quarter(index.currentReportDate)}</strong><span>{scope==='top'?'各机构前十股票 / ETF · 按证券标识比较':'全部已映射股票 / ETF · 按公司比较'}</span><span>{all.length} 个共同标的</span></div>
    <div className="hold-common-controls"><div className="hold-segments" role="group" aria-label="共同持仓范围"><button aria-pressed={scope==='top'} onClick={()=>{setScope('top');setSelected(null);}}>前十共同重仓</button><button aria-pressed={scope==='all'} onClick={()=>{setScope('all');setSelected(null);}}>全部已映射持仓</button></div><details className="hold-fund-picker"><summary>选择机构 · {ids.length?`${ids.length} 家`:'全部'}</summary><div className="hold-checks">{index.funds.filter(f=>f.value!=null).map(f=><label key={f.id}><input type="checkbox" aria-label={f.profile.name} checked={ids.includes(f.id)} onChange={()=>setIds(ids.includes(f.id)?ids.filter(id=>id!==f.id):[...ids,f.id])}/><Avatar person={f.profile}/>{f.profile.name}</label>)}</div><button className="wt-button" onClick={()=>setIds([])}>清除选择</button></details></div>
    {ids.length>0&&<div className="hold-selected-funds">{ids.map(id=><button key={id} onClick={()=>setIds(ids.filter(value=>value!==id))}>{index.funds.find(f=>f.id===id)?.profile.name}<span aria-label="移除">×</span></button>)}<span>显示所选 {ids.length} 家机构的交集</span></div>}
    <div className="hold-toolbar"><Search value={query} onChange={setQuery} placeholder="搜索共同持仓公司、代码或 CUSIP"/><label className="hold-inline-select"><span>排序</span><select aria-label="共同持仓排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="holders">持有机构最多</option><option value="new">新建仓最多</option></select></label><Export name={`hold-common-${scope}`} headers={commonHeaders} rows={records}/></div>
    <div className="hold-common-layout"><Panel title={ids.length?`${ids.length} 家机构的交集`:'共同持仓榜'} className="hold-common-ranking" action={<div className="hold-common-share-actions"><small>{rows.length} 个</small><CommonShare mode="ranking" view={view}/></div>}><div className="hold-ranking-list">{rows.map((c,i)=><button key={c.key} aria-pressed={active?.key===c.key} onClick={()=>setSelected(c.key)}><span className="hold-rank">{String(i+1).padStart(2,'0')}</span><StockMark symbol={c.symbol} name={c.name}/><span><strong>{c.symbol||c.name}</strong><small>{c.symbol?c.name:`CUSIP ${c.cusip}`}</small></span><b>{c.holderCount}<small>家机构</small></b></button>)}</div>{!rows.length&&<Empty>没有匹配的共同持仓。</Empty>}</Panel>
      <Panel className="hold-common-detail">{active?<><div className="hold-common-security"><StockMark symbol={active.symbol} name={active.name}/><div><h2>{active.symbol||active.name} <span>{active.symbol?active.name:''}</span></h2><small>{scope==='top'?`CUSIP ${active.cusip} · ${active.issuerName}`:'按股票代码汇总，各证券类别仍在下方分列'}</small></div>{active.symbol&&<a href={companyHref(active.symbol)}>公司反查 <Arrow/></a>}</div><div className="hold-common-summary"><strong>{active.holderCount} 家机构</strong><span>{active.newCount} 项新建仓 · 仓位按各自申报组合计算</span></div>
      <div className="hold-common-share-actions"><CommonShare mode="stock" view={view}/><ChartExport title={`${active.symbol||active.name} · 共同持仓`} subtitle={`${index.currentReportDate} · ${scope==='top'?'各机构前十重仓':'已核对代码的全部持仓'} · ${active.holderCount} 家机构`} rows={active.holders.map(h=>({label:h.fundName,detail:`${h.cusip} · ${h.filingDate} 提交`,weight:h.weight,priorWeight:h.priorWeight,value:money(h.value),change:quantityChange(h),direction:['increase','new'].includes(h.state)?'up':['decrease','exit'].includes(h.state)?'down':''}))} source="SEC 13F · 各机构原件、申报主体与证券类别见公司反查 / 机构详情" fileName={`hold-common-${active.symbol||active.cusip}-${index.currentReportDate}`} label="导出机构对比图"/></div>
      <div className="hold-common-holders">{active.holders.map(h=>{const profile=index.funds.find(f=>f.id===h.fundId)?.profile;return <article key={h.fundId+h.key}><div className="hold-holder-identity"><Avatar person={profile||{name:h.fundName}}/><a href={`/hold/institutions/${h.fundId}`}><strong>{h.fundName}</strong><small>{h.filingDate} 提交</small></a><div><strong>{weightText(h.weight)}</strong><Change row={h}/></div></div><div className="hold-holder-bar"><i style={{width:`${h.weight}%`}}/></div><div className="hold-holder-numbers"><span>{money(h.value)} · {num(h.shares)} 股</span><External href={h.source}>SEC 原件</External></div><small className="hold-holder-original">{h.name} · {h.securityClass} · {h.cusip}</small></article>;})}</div></>:<Empty>所选机构没有同报告期的共同证券。可减少选择或切换持仓范围。</Empty>}</Panel></div>
    <p className="hold-note">前十重仓按同季证券 key 去重，包含尚未映射代码的证券。全部持仓查询仅覆盖已核对代码；不同类别与原始申报名仍保留。不将不同机构仓位相加。</p><Method/>
  </>;
}
