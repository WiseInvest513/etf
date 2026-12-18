import {useEffect,useMemo,useState,useRef} from 'react';
import {Panel,Arrow} from '../platform/PlatformUI.jsx';
import {quarter} from './holdings-model.js';
import {companyHref,csvTable,downloadCsv,num} from './hold-utils.js';
import {Avatar,Empty,External,Search} from './HoldVisuals.jsx';
import {HoldPosterShare} from './HoldShare.jsx';
import {EquityMark} from './EquityMark.jsx';
import {updateSelection,useVisibleSelection} from './equity-selection.js';
import {MAG_SEVEN,magSevenMatrix,cellText,magTicker} from './company-research.js';
import './mag-seven.css';

const tickerLabel=ticker=>ticker==='GOOGL'?'GOOG + GOOGL':ticker;
const byWeight=(i,r)=>r.cells[i]?.weight??-1;

function Research({company,index,verified}){
  const listing=index.companies.find(c=>c.symbol===company.id);
  return <Panel className="eq-research">
    <div className="eq-line">
      <div className="eq-id">
        <EquityMark symbol={company.id} name={company.name}/>
        <div><h2>{company.name} <span>{company.nameEn}</span></h2><small>{company.focus}</small></div>
      </div>
      <div className="eq-links">
        {listing&&<a href={companyHref(listing.symbol)}>持仓反查 <Arrow/></a>}
        <a href="#matrix">持仓矩阵 <Arrow/></a>
      </div>
    </div>
    <section className="eq-highlight">
      <div><small>{company.dateLabel||'披露日期'} · {company.date}</small>
        <h3>{company.headline}</h3><p>{company.note}</p>
      </div>
      <div><strong>{company.metric}</strong><small>{company.metricLabel}</small></div>
    </section>
    <div className="eq-line"><h3>投资与合作</h3><small>核对于 {verified}</small></div>
    <p>{company.intro}</p>
    {company.relationships.map(r=>
      <article className="eq-relationship" key={r.target+r.type}>
        <div><strong>{r.target}</strong><small>{r.type} · {r.status}</small></div>
        <div><b>{r.value}</b><p>{r.detail}</p>
          {r.url.startsWith('/')?<a href={r.url}>{r.source} <Arrow/></a>:<External href={r.url}>{r.source}</External>}
        </div>
      </article>)}
  </Panel>;
}

function CoverageChart({index,companies,matrix,selected,choose}){
  const available=matrix.filter(row=>row.cells.some(Boolean)).length;
  const data=MAG_SEVEN.map((ticker,i)=>({
    ticker,name:companies.find(c=>c.id===ticker)?.name,
    count:matrix.filter(row=>row.cells[i]?.shares>0).length,
  })).sort((a,b)=>b.count-a.count);
  return <Panel className="eq-coverage">
    <div className="eq-line"><h2>机构持有家数</h2><small>{quarter(index.currentReportDate)}</small></div>
    <p>本期取得 {available} 家机构申报，谷歌合并 A、C 两类股。</p>
    <div className="eq-histogram">
      {data.map(row=><button type="button" key={row.ticker} aria-pressed={row.ticker===selected}
        onClick={()=>choose(row.ticker)} aria-label={row.name+'，'+row.count+' 家机构持有，查看投资与合作'}>
        <span>{row.name}</span>
        <i><i style={{width:100*row.count/Math.max(available,1)+'%'}}/></i>
        <strong>{row.count}</strong>
      </button>)}
    </div>
    <a href="#matrix">比较机构仓位与股数变化 <Arrow/></a>
  </Panel>;
}

function MatrixShare({rows,index,mode,query,sort,selected}){
  const metric=mode==='weight'?'本季仓位':'持股数量变化';
  const filename='WiseTicks-Mag7-'+index.currentReportDate+'-'+mode;
  const columns=MAG_SEVEN.map(tickerLabel);
  const params=new URLSearchParams({company:selected,mode,sort});
  if(query.trim())params.set('fund',query.trim());
  const path='/hold/mag7?'+params+'#matrix';
  async function renderCanvas(){
    const {createMag7Poster}=await import('./mag7-poster.js');
    return createMag7Poster({columns,mode,query,sort,rows:rows.map(({fund,cells})=>({
      name:fund.profile.name,person:fund.profile.person,currentQuarter:quarter(fund.currentReportDate),
      previousQuarter:quarter(fund.previousReportDate),cells:cells.map(cell=>({...cell,text:cellText(cell,mode)})),
    }))});
  }
  function exportCsv(){
    const headers=['机构','人物','报告期','对比期','指标',...columns,'原始申报'];
    const data=rows.map(({fund,cells})=>[fund.profile.name,fund.profile.person,fund.currentReportDate,
      fund.previousReportDate,metric,...cells.map(cell=>cellText(cell,mode)),fund.source]);
    downloadCsv(filename+'.csv',csvTable(headers,data));
  }
  return <HoldPosterShare title={'七巨头 · '+metric} path={path} filename={filename} renderCanvas={renderCanvas}
    exportCsv={exportCsv} description={rows.length+' 家机构，按 '+tickerLabel(sort)+' 本季仓位排序。图片和 CSV 保留当前筛选。'}/>;
}

function MatrixCell({cell,mode}){
  let tone='muted';
  if(mode==='weight'&&cell?.weight>0)tone='weight';
  else if(mode==='change'&&cell&&!['omitted','disclosed','unknown'].includes(cell.state)){
    if(cell.state==='new'||cell.change>0)tone='increase';
    if(cell.state==='exit'||cell.change<0)tone='decrease';
  }
  return <td>
    <span className={'eq-cell is-'+tone}
      title={cell?'上季 '+num(cell.priorShares)+' 股，本季 '+num(cell.shares)+' 股':'本期申报缺失'}
      style={tone==='weight'?{'--eq-fill':Math.min(48,5+cell.weight*1.5)+'%'}:undefined}>
      {cellText(cell,mode)}
    </span>
  </td>;
}

function Matrix({index,selected,matrix,sort,setSort,params}){
  const [mode,selectMode]=useState(params.get('mode')==='change'?'change':'weight');
  const [query,search]=useState(params.get('fund')||'');
  const table=useRef(null);
  const col=MAG_SEVEN.indexOf(sort);
  function setQuery(value){search(value);updateSelection('fund',value.trim());}
  function setMode(value){selectMode(value);updateSelection('mode',value);}
  useEffect(()=>{
    if(window.location.hash==='#matrix')document.getElementById('matrix')?.scrollIntoView();
  },[]);
  useEffect(()=>{
    const grid=table.current;
    const active=grid?.querySelector('th[aria-sort=descending]');
    if(!active)return;
    const first=grid.querySelector('th').getBoundingClientRect();
    const item=active.getBoundingClientRect();
    if(item.left<first.right||item.right>grid.getBoundingClientRect().right)grid.scrollLeft+=item.left-first.right;
  },[sort,query]);
  const rows=matrix.filter(({fund:f})=>[f.id,f.profile.name,f.profile.person,f.profile.entity,...f.profile.searchAliases||[],...f.aliases||[]].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>byWeight(col,b)-byWeight(col,a));
  return <div className="eq-anchor" id="matrix">
    <Panel title="七巨头持仓矩阵" className="eq-matrix" action={rows.length>0&&
      <MatrixShare {...{rows,index,mode,query,sort,selected}}/>}>
      <div className="eq-controls">
        <Search value={query} onChange={setQuery} placeholder="搜索机构或人物"/>
        <div className="hold-segments">{[['weight','本季仓位'],['change','股数变化']].map(([key,title])=>
          <button type="button" key={key} aria-pressed={key===mode} onClick={()=>setMode(key)}>{title}</button>)}</div>
        <label className="eq-sort">按仓位排序
          <select value={sort} onChange={e=>setSort(e.target.value)} aria-label="按公司仓位排序">
            {MAG_SEVEN.map(t=><option key={t} value={t}>{tickerLabel(t)}</option>)}
          </select>
        </label>
      </div>
      <p className="hold-note">{quarter(index.previousReportDate)} → {quarter(index.currentReportDate)} · {rows.length} 家机构。仓位按各机构申报的股票与 ETF 市值计算。谷歌两类股先合并股数，再计算变动。</p>
      {rows.length?<div ref={table} className="hold-table-scroll eq-grid" tabIndex={0} role="region" aria-label="七巨头持仓对照表">
        <table><thead><tr><th scope="col">机构 / 人物</th>
          {MAG_SEVEN.map(t=><th scope="col" key={t} aria-sort={sort===t?'descending':'none'}>
            <button type="button" onClick={()=>setSort(t)} aria-label={'按 '+tickerLabel(t)+' 仓位排序'}>
              <EquityMark symbol={t} name={index.companies.find(c=>c.symbol===t)?.name}/>
              <span>{tickerLabel(t)}{sort===t?' ↓':''}</span>
            </button>
          </th>)}
        </tr></thead><tbody>
          {rows.map(({fund:f,cells})=><tr key={f.id}>
            <td><a href={'/hold/institutions/'+f.id} className="eq-fund">
              <Avatar person={f.profile}/><span><strong>{f.profile.name}</strong><small>{f.profile.person}</small></span>
            </a></td>
            {cells.map((cell,i)=><MatrixCell cell={cell} mode={mode} key={MAG_SEVEN[i]}/>)}
          </tr>)}
        </tbody></table>
      </div>:<Empty>没有匹配的机构。<button className="wt-button" onClick={()=>setQuery('')}>清空搜索</button></Empty>}
      <p className="hold-note">“—”表示未查到持仓，“缺报告”表示该期申报缺失。股数变化未调整公司行动，保密申报造成的差异标为新披露或未再披露。</p>
    </Panel>
  </div>;
}

export function MagSeven({index,research}){
  const matrix=useMemo(()=>magSevenMatrix(index),[index]);
  const params=new URLSearchParams(window.location.search);
  const [selected,setSelected]=useState(()=>magTicker(params.get('company')?.toUpperCase())||'AMZN');
  const [sort,selectSort]=useState(()=>MAG_SEVEN.includes(params.get('sort'))?params.get('sort'):MAG_SEVEN.includes(selected)?selected:'AMZN');
  const company=research.companies.find(c=>c.id===selected)||research.companies.find(c=>c.id==='AMZN')||research.companies[0];
  const list=useVisibleSelection(company?.id);
  function setSort(ticker){selectSort(ticker);updateSelection('sort',ticker);}
  function choose(ticker){
    setSelected(ticker);
    if(MAG_SEVEN.includes(ticker))setSort(ticker);
    updateSelection('company',ticker);
    if(list.current?.getBoundingClientRect().bottom<0)list.current.scrollIntoView({block:'start'});
  }
  if(!company)return <Empty>暂无投资关系资料。</Empty>;
  return <>
    <div ref={list} className="eq-switch eq-anchor" role="group" aria-label="选择公司查看投资与合作">
      {research.companies.map(c=><button type="button" key={c.id} aria-pressed={company.id===c.id} onClick={()=>choose(c.id)}>
        <EquityMark symbol={c.id} name={c.name}/><span>{c.name}<small>{c.id}</small></span>
      </button>)}
    </div>
    <div className="eq-mag">
      <Research company={company} index={index} verified={research.checkedAt}/>
      <CoverageChart index={index} companies={research.companies} matrix={matrix} selected={company.id} choose={choose}/>
    </div>
    <Matrix {...{index,selected:company.id,matrix,sort,setSort,params}}/>
  </>;
}
