import {BuffettRecords} from './BuffettRecords.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import {BackLink} from './BackLink.jsx';
import {PortfolioCharts} from './PortfolioCharts.jsx';
import {HoldShare} from './HoldShare.jsx';
import {reportPath,reportHeading,namedFunds,personName,relatedChanges} from './directory-model.js';
import {useEffect,useMemo,useState} from 'react';
import {Panel,Arrow} from '../platform/PlatformUI.jsx';
import {stats,labels,money,quarter,csv} from './holdings-model.js';
import {KINDS,num,percent,companyHref,anthologyHref} from './hold-utils.js';
import {holdingHighlights,commonTopPositions,weightText,quantityChange} from './hold-view-model.js';
import {Avatar,Search,Empty,Export,Sources,Method,Pagination,Security,Change,External} from './HoldVisuals.jsx';

function replaceCurrentFilters(filters){
  const url=new URL(location.href);
  for(const [key,value] of Object.entries(filters)){
    if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url);
}

export function Institutions({index}){
  const params=new URLSearchParams(location.search);
  const [query,setQuery]=useState(params.get('q')||'');
  const [category,setCategory]=useState(index.funds.some(f=>f.profile.category===params.get('style'))?params.get('style'):'all');
  const [sort,setSort]=useState(['value','concentration'].includes(params.get('sort'))?params.get('sort'):'default');
  useEffect(()=>{
    replaceCurrentFilters({q:query,style:category!=='all'&&category,sort:sort!=='default'&&sort});
  },[query,category,sort]);
  const q=query.trim().toLowerCase();
  const funds=index.funds.filter(f=>(category==='all'||f.profile.category===category)&&[f.name,f.entity,f.profile.name,f.profile.person,f.profile.category,...(f.profile.searchAliases||[]),...f.aliases,...f.top.flatMap(t=>[t.displayName,t.displaySymbol,t.cusip])].join(' ').toLowerCase().includes(q));
  if(sort==='value')funds.sort((a,b)=>(b.value??-1)-(a.value??-1));
  if(sort==='concentration')funds.sort((a,b)=>b.top.reduce((n,r)=>n+r.weight,0)-a.top.reduce((n,r)=>n+r.weight,0));
  return <>
    <div className="hold-directory-tools"><div className="hold-period-line"><strong>{quarter(index.currentReportDate)}</strong><span>{index.funds.length} 家机构 · {index.funds.filter(f=>f.comparable).length} 家可对比两季</span><a href="/hold/common">比较共同重仓 <Arrow/></a></div>
      <div className="hold-toolbar"><Search value={query} onChange={setQuery}/><label className="hold-inline-select"><span>风格</span><select aria-label="投资风格" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">全部风格</option>{[...new Set(index.funds.map(f=>f.profile.category))].map(c=><option key={c}>{c}</option>)}</select></label><label className="hold-inline-select"><span>排序</span><select aria-label="机构排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="default">默认顺序</option><option value="value">申报价值</option><option value="concentration">前五集中度</option></select></label><span className="hold-result-count">{funds.length} 家</span></div>
    </div>
    <div className="hold-institutions hold-fund-grid">{funds.map(f=><article className={`hold-fund hold-fund-card hold-accent-${index.funds.findIndex(item=>item.id===f.id)%3}`} key={f.id}>
      <div className="hold-identity"><span className="hold-issuer-symbol" aria-hidden="true"><PlatformIcon type="macro"/></span><div><h2><a href={`/hold/institutions/${f.id}`}>{f.profile.name||f.name}</a></h2><span>{f.profile.entity||f.entity}</span></div><span className="hold-category">{f.profile.category}</span></div>
      <div className="hold-fund-numbers"><div><span>13F 股票 / ETF</span><strong>{money(f.value)}</strong></div><div><span>持仓数</span><strong>{num(f.count)}<small> 项</small></strong></div><div><span>市值环比</span><strong>{percent(f.change)}</strong></div></div>
      <div className="hold-mini-head"><strong>前五重仓</strong><span>仓位 / 申报价值</span><span>股数变化</span></div>
      <div className="hold-mini-holdings">{f.top.map(row=><div className="hold-mini-position" key={row.key}><Security row={row}/><div className="hold-mini-weight"><strong>{weightText(row.weight)}</strong><small>{money(row.value)}</small><span className="hold-mini-track"><i style={{width:`${row.weight/(f.top[0]?.weight||100)*100}%`}}/></span></div><Change row={row}/></div>)}{!f.top.length&&<Empty>本期未收录有效报告<br/>缺失不计为零持仓</Empty>}</div>
      <div className="hold-card-changes"><span>季度调仓</span>{f.comparable?<strong>新建 {f.counts.new} · 增持 {f.counts.increase} · 减持 {f.counts.decrease} · 清仓 {f.counts.exit}</strong>:<strong>报告缺失 · 待对比</strong>}</div>
      <footer><a href={reportPath(f.id,true)}><Avatar person={f.profile}/>{personName(f)}</a><a href={`/hold/institutions/${f.id}`}>完整持仓 <Arrow/></a></footer>
    </article>)}</div>
    {!funds.length&&<Empty/>}<p className="hold-note">截至 {index.currentReportDate} 的申报快照。仓位按股票 / ETF 计算；条形长度在各机构内比较，股数变化与市值环比分开。采集于 {index.fetchedAt.slice(0,10)}。</p><Method/>
  </>;
}

function ExtraMovements({rows,filterChange}){
  const extra=useMemo(()=>relatedChanges(rows),[rows]);
  if(!extra.length)return null;
  return <Panel className="hold-extra" title="主要持仓之外的调仓" action={<small>另有 {extra.length} 项变化</small>}>
    {['new','increase','decrease','exit','disclosed','omitted'].map(key=>{
      const items=extra.filter(r=>r.state===key);
      if(!items.length)return null;
      return <details key={key}>
        <summary><strong className={'hold-state is-'+key}>{labels[key]} · {items.length} 项</strong><span>上季 → 本季数量</span></summary>
        {items.slice(0,10).map(r=><div className="hold-extra-line" key={r.key}>
          <Security row={r}/><span>{r.state==='disclosed'?'未披露':num(r.priorShares)} → {r.state==='omitted'?'未披露':num(r.shares)} {r.shareType==='SH'?'股':r.shareType}</span><Change row={r}/>
        </div>)}
        {items.length>10&&<button className="wt-button" onClick={()=>filterChange(key)}>在完整持仓查看全部{labels[key]}</button>}
      </details>;
    })}
  </Panel>;
}

// The report loads after the browser attempts to restore the document scroll.
function rememberPosition(event){
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const row=event.target.closest('a.hold-security')?.closest('tr');
  if(row)history.replaceState({...history.state,holdRow:row.sectionRowIndex},'');
}

export function InstitutionReport({fund,index,person}){
  const params=new URLSearchParams(location.search);
  const initialKind=KINDS.find(([k])=>k===params.get('kind'))?.[0]||'STOCK';
  const [kind,setKind]=useState(initialKind),[query,setQuery]=useState(params.get('q')||'');
  const [state,setState]=useState(Object.hasOwn(labels,params.get('change'))?params.get('change'):'all');
  const [sort,setSort]=useState(params.get('sort')==='change'?'change':'value');
  const initialPage=Number(params.get('page'));
  const [page,setPage]=useState(Number.isSafeInteger(initialPage)&&initialPage>0?initialPage:1);
  const {current:currentSnapshot,previous:previousSnapshot}=fund;
  const summary=useMemo(()=>stats(currentSnapshot,previousSnapshot,kind),[currentSnapshot,previousSnapshot,kind]);
  const highlights=useMemo(()=>holdingHighlights(summary.rows),[summary.rows]);
  const rows=summary.rows.filter(r=>(state==='all'||r.state===state)&&[r.name,r.displayName,r.displaySymbol,r.cusip].join(' ').toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>sort==='change'?Math.abs(b.shareChangePct||0)-Math.abs(a.shareChangePct||0):(b.value||0)-(a.value||0)||(b.priorValue||0)-(a.priorValue||0));
  const pages=Math.max(1,Math.ceil(rows.length/30)),currentPage=Math.min(page,pages);
  // Back and refresh restore the table. HoldShare still uses the full quarter and kind.
  useEffect(()=>{
    replaceCurrentFilters({
      kind:kind!=='STOCK'&&kind,q:query,change:state!=='all'&&state,
      sort:sort!=='value'&&sort,page:currentPage>1&&currentPage,
    });
  },[kind,query,state,sort,currentPage]);
  useEffect(()=>{
    const {holdRow,...rest}=history.state||{};
    if(holdRow==null&&location.hash!=='#hold-full-positions')return;
    const frame=requestAnimationFrame(()=>{
      const section=document.getElementById('hold-full-positions');
      const row=section?.querySelector('tbody')?.rows[holdRow];
      if(holdRow!=null)history.replaceState(rest,'');
      if(row&&holdRow>0)row.scrollIntoView({block:'center'});
      else section?.scrollIntoView({block:'start'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const lead=highlights.top[0];
  const concentration=highlights.top.reduce((sum,r)=>sum+r.weight,0);
  const changes=['new','increase','decrease','exit','disclosed','omitted'].filter(k=>!['disclosed','omitted'].includes(k)||summary.counts[k]);
  function filterChange(value){
    setState(value);setQuery('');setPage(1);
    document.getElementById('hold-full-positions')?.scrollIntoView({block:'start'});
  }
  function changeKind(event){
    setKind(event.target.value);setPage(1);setQuery('');setState('all');
  }
  const choose=person?'切换人物':'切换机构';
  const kindOptions=KINDS.map(([key,label])=><option key={key} value={key}>{label}</option>);
  return <>
    <div className="hold-report-nav">
      <BackLink href={person?'/hold':'/hold/institutions'} label={person?'名人持仓':'机构持仓'}/>
      <select aria-label={choose} title={choose} value={fund.id} onChange={e=>{location.href=person&&index.people.some(p=>p.id===e.target.value)?'/hold/people/'+e.target.value:reportPath(e.target.value,person);}}>
        {(person?namedFunds(index):index.funds).map(f=><option key={f.id} value={f.id}>{person?personName(f):f.profile.name}</option>)}
        {person&&<optgroup label="政商人物公开档案">{index.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
      </select>
      {person&&<div className="hold-switch-portraits">{['buffett','duan','lilu','situational'].map(id=>{
        const other=index.funds.find(f=>f.id===id);
        return other&&<a key={id} href={reportPath(id,true)} aria-label={personName(other)} title={personName(other)} aria-current={id===fund.id?'page':undefined}><Avatar person={other.profile}/></a>;
      })}</div>}
      <HoldShare fund={fund} kind={kind} person={person} rows={summary.rows} summary={summary}/>
    </div>
    <header className="hold-report-summary">
      <div className="hold-identity">
        <Avatar person={fund.profile}/><div>
          <h1>{reportHeading(fund,person)}</h1>
          <span>{person?'申报机构':'关联人物'} · <a href={reportPath(fund.id,!person)}>{person?fund.profile.name:fund.profile.person}</a></span>
          <span>{quarter(fund.currentReportDate)} · {fund.current?.filingDate?fund.current.filingDate+' 提交':'本期报告缺失'} · SEC 13F</span>
        </div>
      </div>
      <div className="hold-report-values">
        <div><span>本季申报市值</span><strong>{money(summary.value)}</strong><small>{num(summary.count)} 项 · {KINDS.find(([k])=>k===kind)?.[1]}</small></div>
        <div><span>上季 · {quarter(fund.previousReportDate)}</span><strong>{money(summary.priorValue)}</strong><small>市值环比 {percent(summary.change)}</small></div>
      </div>
      <div className="hold-change-counts">{changes.map(k=><button key={k} disabled={!fund.current||!fund.previous||!summary.counts[k]} onClick={()=>filterChange(k)}>
        <span className={'hold-state is-'+k}>{labels[k]}</span><strong>{fund.current&&fund.previous?summary.counts[k]:'—'}</strong></button>)}</div>
    </header>
    <nav className="hold-jumps" aria-label="持仓报告">
      <select aria-label="图表证券类型" value={kind} onChange={changeKind}>{kindOptions}</select>
      <a href="#hold-full-positions">完整持仓</a>
      <a href={'/hold/common?fund='+fund.id}>共同持仓</a>
      {fund.id==='buffett'&&<a href="#hold-cases">投资案例</a>}
      <a href="#hold-filing">申报原件</a>
      <External href={anthologyHref(fund.id)}>智慧文集</External>
    </nav>
    <PortfolioCharts fund={fund} kind={kind} rows={summary.rows} summary={summary}/>
    {lead&&<div className="hold-quarter-insight">
      <strong>季度解读</strong><p>{fund.profile.name}前{highlights.top.length}项合计占 {weightText(concentration)}，其中{lead.displayName}占 {weightText(lead.weight)}。
      {lead.priorWeight!=null&&lead.state==='unchanged'&&<>上季占 {weightText(lead.priorWeight)}，两季申报股数相同。</>}
      {highlights.movements.length>0&&<>本季主要变动有{highlights.movements.slice(0,3).map(r=>r.displayName+' '+labels[r.state]+(['increase','decrease'].includes(r.state)?' '+quantityChange(r):'')).join('、')}。</>}</p>
    </div>}
    <ExtraMovements key={kind} rows={summary.rows} filterChange={filterChange}/>
    <section id="hold-full-positions" className="hold-full-positions" onClickCapture={rememberPosition}><Panel title="两季持仓与季度变化" action={<Export name={`${fund.id}-${fund.currentReportDate}-${kind}`} body={csv(fund,rows,kind)}/>}>
      <div className="hold-toolbar"><label>证券类型<select aria-label="证券类型" value={kind} onChange={changeKind}>{kindOptions}</select></label><label>变化筛选<select aria-label="变化筛选" value={state} onChange={e=>{setState(e.target.value);setPage(1);}}><option value="all">全部变化</option>{Object.entries(labels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label><label>排序<select aria-label="排序" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="value">本期申报价值</option><option value="change">数量变动幅度</option></select></label><Search value={query} onChange={v=>{setQuery(v);setPage(1);}} placeholder="搜索代码、公司或 CUSIP"/></div>
      <p className="hold-note">金额 USD · 权重按所选类型计算 · CSV 包含全部筛选结果、原始名称及两季原件。{kind==='CALL'||kind==='PUT'?'期权价值不是权利金，不与普通股合并。':''}</p>
      <div className="hold-table-scroll" role="region" aria-label="完整申报持仓" tabIndex={0}><table><thead><tr>{['证券 / CUSIP','本期仓位','本期申报价值','股数变化','状态','本期数量','上期数量','上期申报价值','上期仓位'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{rows.slice((currentPage-1)*30,currentPage*30).map(r=><tr key={r.key}><td><Security row={r}/><small>{r.cusip} · {r.kind} · {r.shareType}</small><small>{r.name} · {r.securityClass}</small></td><td><strong>{weightText(r.weight)}</strong></td><td>{money(r.value)}</td><td><Change row={r}/></td><td><span className={`hold-state is-${r.state}`}>{labels[r.state]}</span></td><td>{num(r.shares)}</td><td>{num(r.priorShares)}</td><td>{money(r.priorValue)}</td><td>{weightText(r.priorWeight)}</td></tr>)}</tbody></table></div>{!rows.length&&<Empty/>}<Pagination page={currentPage} pages={pages} total={rows.length} setPage={setPage}/>
    </Panel></section>
    {fund.id==='buffett'&&<section id="hold-cases"><BuffettRecords fund={fund}/></section>}
    <section id="hold-filing" className="hold-profile-context">
      <h2>{fund.entityName} · CIK {fund.cik}</h2>
      <p>{fund.profile.intro}</p>
      <p>持仓截至 {fund.currentReportDate} · 上季 {fund.previousReportDate} · 数据采集 {fund.fetchedAt.slice(0,10)}</p>
      <Sources sources={[...(fund.current?.sources||[]),...(fund.previous?.sources||[])]}/>
      {fund.reportingTransition&&<p>{fund.reportingTransition.reason}</p>}
    </section>
    <Panel title="这些重仓，也出现在其他机构"><div className="hold-company-chips">{commonTopPositions(index.funds,[],index.currentReportDate).filter(c=>c.holders.some(h=>h.fundId===fund.id)).slice(0,12).map(c=><a href={c.symbol?companyHref(c.symbol):`/hold/common?security=${encodeURIComponent(c.key)}`} key={c.key}>{c.symbol||c.name}<span>{c.holderCount} 家前十重仓</span></a>)}</div><a href={`/hold/common?fund=${fund.id}`}>选择机构进一步比较 <Arrow/></a></Panel><Method/>
  </>;
}
