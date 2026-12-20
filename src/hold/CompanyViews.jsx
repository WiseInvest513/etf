import {useEffect,useMemo,useState} from 'react';
import {Panel,Arrow} from '../platform/PlatformUI.jsx';
import {money,labels,quarter} from './holdings-model.js';
import {companyHref,num,percent} from './hold-utils.js';
import {quantityChange} from './hold-view-model.js';
import {Avatar,Search,Empty,Export,External,Change,Method,ChartExport} from './HoldVisuals.jsx';
import {EquityMark} from './EquityMark.jsx';
import {useVisibleSelection} from './equity-selection.js';
import {companyDirectory,companyResearch,formatWeight,magTicker,MAG_SEVEN} from './company-research.js';
import {holderReports,filingNote} from './company-filings.js';
import {getStockCompanyPage} from '../../stocks-preview/company-seo.js';

const fundLink=id=>'/hold/institutions/'+id;
const palette=['#4164ed','#9059db','#119b9c','#ea9650','#cc649d','#5b83c7','#49a059','#b0823f'];
const byCount=(a,b)=>b.count-a.count||a.symbol.localeCompare(b.symbol);

function CompanyList({companies,query,setQuery,sort,setSort,selected,choose,total}){
  const list=useVisibleSelection(selected?.symbol+sort+query);
  const max=Math.max(1,...companies.map(c=>c.count));
  return <Panel className="eq-directory">
    <Search value={query} onChange={setQuery} placeholder="公司或代码"/>
    <div className="eq-line eq-order">
      <span aria-live="polite">{companies.length} / {total} 只证券</span>
      <select aria-label="公司排序" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="holders">持有机构最多</option><option value="symbol">股票代码</option>
      </select>
    </div>
    {companies.length?<div className="eq-list" ref={list} key={query+sort} aria-label="公司反查结果">
      {companies.map((c,i)=><button type="button" aria-pressed={selected.symbol===c.symbol} key={c.symbol}
        onClick={()=>choose(c.symbol)} aria-label={c.name+' '+c.symbol+'，'+c.count+' 家机构持有'}>
        <small>{String(i+1).padStart(2,'0')}</small>
        <EquityMark symbol={c.symbol} name={c.name}/>
        <span className="eq-list-name"><strong>{c.symbol}</strong><small>{c.name}</small></span>
        <span className="eq-list-count"><strong>{c.count}</strong> 家
          <i aria-hidden="true"><i style={{width:c.count/max*100+'%'}}/></i>
        </span>
      </button>)}
    </div>:<button type="button" className="wt-button" onClick={()=>setQuery('')}>清空搜索</button>}
  </Panel>;
}

function CompanyOverview({company:c,index,preview}){
  const ticker=magTicker(c.symbol);
  const profile=getStockCompanyPage(c.symbol)?.path || getStockCompanyPage(ticker)?.path ||
    c.profileHref || index.companies.find(other=>other.symbol===ticker)?.profileHref;
  const movements=['new','increase','decrease','exit'];
  const nonzero=movements.some(key=>c.changes[key]);
  return <Panel className="eq-overview">
    <div className="eq-line">
      <div className="eq-id"><EquityMark symbol={c.symbol} name={c.name}/>
        <div><h2>{c.name} <span>{c.symbol}</span></h2><small>{quarter(index.currentReportDate)} · SEC 13F</small></div>
      </div>
      <div className="eq-count">持有机构 <strong>{c.count}</strong> 家</div>
    </div>
    {c.intro&&<p>{c.intro}</p>}
    <p>{c.insight||c.summary}</p>
    {nonzero&&<div className="eq-stats" aria-label="机构持股数量变化">{movements.map(key=>
      <div key={key}><span>{labels[key]}</span><strong className={'hold-state is-'+key}>{c.changes[key]}</strong></div>)}</div>}
    <div className="eq-links">
      {preview?<a className="wt-button wt-primary" href={companyHref(c.symbol)}>完整持仓 <Arrow/></a>:<a className="wt-button wt-primary" href="#filings">申报明细 <Arrow/></a>}
      {profile?<><a href={profile}>公司档案 <Arrow/></a><a href={profile+(profile.includes('?')?'&':'?')+'tab=earnings'}>财报拆解 <Arrow/></a></>:<a href="/stocks?view=companies">美股研究 <Arrow/></a>}
      {(MAG_SEVEN.includes(ticker)||ticker==='BRK.B')&&<a href={'/hold/mag7?company='+ticker}>投资与合作 <Arrow/></a>}
    </div>
  </Panel>;
}

function HolderChart({index,company,preview=false}){
  const [metric,setMetric]=useState('weight');
  const rows=metric==='weight'?company.leaders:[...company.leaders].sort((a,b)=>b.value-a.value);
  const visible=rows.slice(0,preview?6:8);
  const max=Math.max(.01,...visible.flatMap(row=>[row.weight,row.priorWeight]));
  if(!visible.length)return <Empty>本期样本未收录该证券的期末持仓。</Empty>;
  return <Panel className="eq-rank">
    <div className="eq-line">
      <h2>{company.symbol} · 持仓排行</h2>
      <div className="hold-segments">
        <button type="button" aria-pressed={metric==='weight'} onClick={()=>setMetric('weight')}>按仓位</button>
        <button type="button" aria-pressed={metric==='value'} onClick={()=>setMetric('value')}>按市值</button>
      </div>
    </div>
    <div className="eq-chart-head">
      <span>机构</span><span className="eq-key"><i/>本季仓位 <i/>上季仓位</span><span>申报市值</span><span>股数变化</span>
    </div>
    {visible.map((row,i)=>{
      const profile=index.funds.find(f=>f.id===row.fundId).profile;
      return <a className="eq-holder" href={fundLink(row.fundId)} key={row.fundId+row.key} style={{'--eq-bar':palette[i]}}>
        <span className="eq-fund"><Avatar person={profile}/><span><strong>{row.fundName}</strong><small>{profile.person}</small></span></span>
        <span className="eq-bars">{[row.weight,row.priorWeight].map((w,j)=>
          <span key={j} aria-label={(j?'上季仓位 ':'本季仓位 ')+formatWeight(w)}>
            <i style={{width:(w||0)/max*100+'%'}}/>{formatWeight(w)}
          </span>)}</span>
        <span className="eq-value">{money(row.value)}</span><Change row={row}/>
      </a>;
    })}
    <div className="eq-line eq-chart-footer">
      <a href={preview?companyHref(company.symbol):'#filings'}>查看全部 {company.holders.length} 条记录 <Arrow/></a>
      <ChartExport sharePath={companyHref(company.symbol)} title={company.name+'（'+company.symbol+'）机构持仓'} subtitle={quarter(index.currentReportDate)+' · 按'+(metric==='weight'?'仓位':'申报市值')+'排序 · 前 '+visible.length+' 家'}
        rows={visible.map(r=>({...r,label:r.fundName,detail:num(r.shares)+' 股',value:money(r.value),change:quantityChange(r),direction:['new','increase'].includes(r.state)?'up':['decrease','exit'].includes(r.state)?'down':''}))}
        source={'SEC 13F · '+index.currentReportDate+' · WiseTicks 机构样本'} fileName={'WiseTicks-'+company.symbol+'-'+index.currentReportDate}/>
    </div>
  </Panel>;
}

function RelatedCompanies({companies,company}){
  const ids=new Set(company.leaders.map(h=>h.fundId));
  const related=companies.filter(c=>c.symbol!==company.symbol).map(c=>({
    ...c,overlap:new Set(c.leaders.filter(h=>ids.has(h.fundId)).map(h=>h.fundId)).size,
  })).filter(c=>c.overlap).sort((a,b)=>b.overlap-a.overlap||byCount(a,b)).slice(0,4);
  if(!related.length)return null;
  return <Panel title="这些机构还持有什么" className="eq-related">
    {related.map(c=><a key={c.symbol} href={companyHref(c.symbol)}>
      <EquityMark symbol={c.symbol} name={c.name}/><strong>{c.symbol}</strong><span>{c.name}</span><b>{c.overlap} 家同持</b><Arrow/>
    </a>)}
  </Panel>;
}

function ReportCell({period,date,report}){
  return <td className="eq-filing" data-label={period+'报告期 / 提交日'}>
    {date}
    {report?report.sources.map(s=><small key={s.url}><External href={s.url}>
      {s.form && s.filed ? <><span>{s.form}</span> <time dateTime={s.filed}>{s.filed}</time></> : 'SEC 原件'}
    </External></small>):<small>报告缺失</small>}
  </td>;
}

const sourceField=(report,key)=>report?.sources.map(s=>s[key]).join(' ');
function Filings({company,funds}){
  const byFund=new Map(funds.map(f=>[f.id,f.reports]));
  const rows=company.holders.map(h=>({...h,...holderReports(h,byFund.get(h.fundId))})).sort((a,b)=>b.weight-a.weight);
  return <div id="filings" className="eq-anchor">
    <Panel title={company.name+' · 13F 申报明细'} action={<Export name={'hold-'+company.symbol}
      headers={['机构','CUSIP','申报原名','证券类别','本期报告期','本期提交日','上期股数','本期股数','变化%','申报价值USD','权重%','本期来源','上期来源','上期报告期','上期提交日','本期表单','上期表单','状态']}
      rows={rows.map(h=>[h.fundName,h.cusip,h.name,h.securityClass,h.reportDate,sourceField(h.current,'filed')||h.filingDate,h.priorShares,h.shares,h.shareChangePct,h.value,h.weight,
        sourceField(h.current,'url'),sourceField(h.previous,'url'),h.previousReportDate,sourceField(h.previous,'filed'),sourceField(h.current,'form'),sourceField(h.previous,'form'),labels[h.state]])}/>}>
      <p className="hold-note">按本季仓位排序，含清仓记录。期权见机构详情。{filingNote}</p>
      <div className="hold-table-scroll eq-table" tabIndex={0} role="region" aria-label="两季持仓明细">
        <table><thead><tr>{['机构 / 证券','本期仓位','申报市值','股数变化率','状态','本期股数','上期股数','本期报告期 / 提交日','上期报告期 / 提交日'].map(t=><th key={t}>{t}</th>)}</tr></thead>
          <tbody>{rows.map(h=><tr key={h.fundId+h.key}>
            <td><a href={fundLink(h.fundId)}><strong>{h.fundName}</strong></a><small>{h.cusip} · {h.securityClass}</small><small>{h.name}</small></td>
            <td data-label="本期仓位"><strong>{formatWeight(h.weight)}</strong></td><td data-label="申报市值">{money(h.value)}</td><td data-label="股数变化率">{percent(h.shareChangePct)}</td>
            <td data-label="调仓状态"><span className={'hold-state is-'+h.state}>{labels[h.state]}</span></td><td data-label="本期股数">{num(h.shares)}</td><td data-label="上期股数">{num(h.priorShares)}</td>
            <ReportCell period="本期" date={h.reportDate} report={h.current}/>
            <ReportCell period="上期" date={h.previousReportDate} report={h.previous}/>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length&&<Empty>当前机构样本未收录该股票持仓。</Empty>}
    </Panel>
  </div>;
}

export default function Companies({index,symbol,activity}){
  const all=useMemo(()=>index.companies.map(c=>({...c,...companyResearch(c,index.currentReportDate)})),[index]);
  if(symbol){
    const company=all.find(c=>c.symbol===symbol);
    if(!company)return <Empty>当前快照未映射 {symbol} 的机构持仓。<a href="/hold/companies">查看已收录公司</a></Empty>;
    return <>
      <div className={company.count<6?'eq-detail is-short':'eq-detail'}>
        <CompanyOverview company={company} index={index}/>
        <HolderChart company={company} index={index}/>
        <RelatedCompanies companies={all} company={company}/>
      </div>
      <Filings company={company} funds={index.funds}/>{MAG_SEVEN.includes(magTicker(company.symbol))&&activity}<Method/>
    </>;
  }
  return <CompanyDirectory all={all} index={index}/>;
}

function CompanyDirectory({all,index}){
  const [filters,setFilters]=useState(()=>new URLSearchParams(window.location.search));
  const {companies,selected,query,sort,search}=companyDirectory(all,filters);
  useEffect(()=>{
    const url=new URL(window.location.href);
    url.search=search;
    if(url.href!==window.location.href)history.replaceState(history.state,'',url);
  },[search]);
  function update(key,value){
    const next=new URLSearchParams(filters);
    if(value)next.set(key,value);else next.delete(key);
    if(key==='q')next.delete('focus');
    setFilters(next);
  }
  return <>
    <div className="eq-workspace">
      <CompanyList {...{companies,selected,sort,query}} total={all.length}
        choose={ticker=>update('focus',ticker)} setQuery={value=>update('q',value)} setSort={value=>update('sort',value)}/>
      {selected?<div className="eq-preview">
        <CompanyOverview index={index} company={selected} preview/>
        <HolderChart index={index} company={selected} preview/>
      </div>:<Empty>未找到匹配的公司，请试试中文名、英文名或股票代码。</Empty>}
    </div>
    <p className="hold-note">统计范围为本站已核对证券代码的股票与 ETF，机构数量仅覆盖本期取得的 13F 样本。未映射的证券保留在机构详情中，可按申报原名和 CUSIP 查找。</p>
  </>;
}
