import {useContext,useEffect,useState} from 'react';
import {Panel,Arrow} from '../platform/PlatformUI.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import {SITE_ORIGIN} from '../seo/seo-content.js';
import {money,quarter} from './holdings-model.js';
import {num,companyHref,anthologyHref,loadHold} from './hold-utils.js';
import {Loading,External,Avatar,Empty,Search,Export,Sources,Method,Pagination} from './HoldVisuals.jsx';
import {Institutions,InstitutionReport} from './InstitutionViews.jsx';
import Common from './CommonHoldings.jsx';
import {MagSeven} from './MagSeven.jsx';
import Companies from './CompanyViews.jsx';
import './hold.css';
import './hold-refinement.css';
import {Appearance} from '../platform/appearance.js';
import {titles,holdDescription,reportDescription,reportHeading,reportPath} from './directory-model.js';
import {NameDirectory} from './NameDirectory.jsx';
import {HoldLinkShare} from './HoldShare.jsx';
import {BackLink} from './BackLink.jsx';
import './hold-research.css';

function useData(name){
  const [state,setState]=useState({data:null,error:null});
  const [attempt,retry]=useState(0);
  useEffect(()=>{let active=true;loadHold(name).then(data=>{if(active)setState({data,error:null});}).catch(error=>{if(active)setState({data:null,error});});return()=>{active=false;};},[name,attempt]);
  return {...state,retry:()=>retry(v=>v+1)};
}

function updateHoldMetadata(heading,description,canonical,known){
    const title=heading+' · HOLD - WiseTicks';
    document.title=title;
    for(const [selector,tag,attributes] of [
      ['link[rel="canonical"]','link',{rel:'canonical',href:SITE_ORIGIN+canonical}],
      ['meta[name="description"]','meta',{name:'description',content:description}],
      ['meta[property="og:description"]','meta',{property:'og:description',content:description}],
      ['meta[property="og:url"]','meta',{property:'og:url',content:SITE_ORIGIN+canonical}],
      ['meta[property="og:title"]','meta',{property:'og:title',content:title}],
      ['meta[name="robots"]','meta',{name:'robots',content:known?'index,follow':'noindex,follow'}],
    ]){const element=document.head.querySelector(selector)||document.createElement(tag);Object.entries(attributes).forEach(([key,value])=>element.setAttribute(key,value));if(!element.isConnected)document.head.append(element);}
}

export default function HoldPage(){
  const state=useData('index');
  const dark=useContext(Appearance);
  return <main className={'wt-main hold-page'+(dark?' hold-dark':'')}>
    <Loading state={state}>{index=><HoldView index={index}/>}</Loading>
  </main>;
}

function HoldView({index}){
  const path=window.location.pathname.replace(/\/+$/,'');
  const params=new URLSearchParams(location.search);
  const legacy=path==='/hold/celebrities'?(params.get('person')||location.hash.slice(1)):'';
  const byName=path.startsWith('/hold/celebrities/');
  const symbol=(path.match(/^\/hold\/companies\/([^/]+)$/)?.[1]||(path==='/hold'&&params.get('symbol'))||'').trim().toUpperCase();
  const personId=path.match(/^\/hold\/people\/([^/]+)$/)?.[1]||legacy;
  const fundId=path.match(/^\/hold\/(?:institutions|celebrities)\/([^/]+)$/)?.[1]||legacy;
  const company=index.companies.find(c=>c.symbol===symbol);
  const person=index.people.find(p=>p.id===personId);
  const fund=index.funds.find(f=>f.id===fundId||f.aliases.includes(fundId));
  const investment=byName||Boolean(legacy);
  const view=symbol?'company':person?'person':fundId?'fund':path.split('/')[2]||'home';
  const directory=path==='/hold'||(/^\/hold\/[^/]+$/.test(path)&&view!=='home'&&Object.hasOwn(titles,view));
  const known=symbol?Boolean(company):fundId||personId?Boolean(fund||person):directory;
  const heading=company?company.name+'（'+company.symbol+'）机构持仓':fund?reportHeading(fund,investment):person?person.name+'公开披露':known?titles[view]:'未找到披露记录';
  const canonical=company?companyHref(company.symbol):fund?reportPath(fund.id,investment):person?'/hold/people/'+person.id:path;
  const description=fund?reportDescription(fund,investment):person?person.name+'的公开记录、披露范围与原始资料。':holdDescription(index,view,company);
  const back=company?['/hold/companies','公司反查']:person||['celebrities','methodology','trump'].includes(view)?['/hold','名人持仓']:null;
  useEffect(()=>updateHoldMetadata(heading,description,canonical,known),[heading,description,canonical,known]);
  if(!known)return <Empty>未收录此项。<a href="/hold">返回名人持仓</a></Empty>;
  return <>
    {!fund&&<header className="hold-heading">
      <div>{back&&<BackLink href={back[0]} label={back[1]}/>}<h1>{heading}</h1></div>
      <HoldLinkShare path={canonical} title={heading}/>
    </header>}
    {view==='home'&&<NameDirectory index={index}/>}
    {view==='institutions'&&<Institutions index={index}/>}
    {view==='fund'&&<Institution id={fund.id} index={index} person={investment}/>}
    {view==='common'&&<Common index={index}/>}
    {(view==='company'||view==='companies')&&<Companies index={index} symbol={symbol} activity={<Activity symbol={symbol}/>}/>}
    {(view==='celebrities'||view==='person')&&<People id={person?.id} index={index}/>}
    {view==='activity'&&<Activity/>}
    {view==='mag7'&&<Mag7 index={index}/>}
    {view==='trump'&&<Trump/>}
    {view==='methodology'&&<Methodology index={index}/>}
    <div className="hold-reading"><PlatformIcon type="learn"/><div><strong>从持仓到公司研究</strong><span>了解财报里的经营变化，或阅读股东信与演讲。</span></div><a href="/learn/stocks">学习读财报 <Arrow/></a><External href={anthologyHref(fund?.id||person?.id)}>智慧文集</External></div>
  </>;
}

function Institution({id,index,person}){
  const state=useData(id);
  return <Loading state={state}>{fund=><InstitutionReport key={id} fund={fund} index={index} person={person}/>}</Loading>;
}

function People({id,index}){
  const state=useData('disclosures');
  return <Loading state={state}>{data=>id?<Person person={data.people.find(p=>p.id===id)} verifiedAt={data.verifiedAt}/>:<><p className="hold-intro">交易报告保留金额区间与所有者；年度资产、历史档案、机构 13F 分开阅读。摘录核对日期：{data.verifiedAt}。</p><div className="hold-institutions">{data.people.map(p=><a className="hold-fund hold-person-card" key={p.id} href={`/hold/people/${p.id}`}><div className="hold-identity"><Avatar person={p}/><div><h2>{p.name}</h2><span>{p.nameEn||p.source}</span></div><Arrow/></div><span className="hold-category">{p.periodLabel}</span><div className="hold-person-preview">{(p.records?.length?p.records:p.holdings||[]).slice(0,3).map((r,i)=><div key={i}><span><strong>{r.ticker||r.name}</strong><small>{r.direction||r.name}</small></span><span>{r.amount||money(r.value)}<small>{r.date||`${r.pct}% 仓位`}</small></span></div>)}</div>{p.mode==='unverified'?<p className="hold-person-summary">原件待核验，暂不展示推算持仓。</p>:<p className="hold-person-summary">{p.summary}</p>}<footer><span>{p.records?.length||p.holdings?.length||0} 条已收录明细</span><span>查看披露 <Arrow/></span></footer></a>)}</div><Panel title="从人物进入机构报告"><div className="hold-company-chips">{index.funds.slice(0,9).map(f=><a href={`/hold/institutions/${f.id}`} key={f.id}>{f.name}<span>{f.profile.name}</span></a>)}</div></Panel></>}</Loading>;
}
function Person({person:p,verifiedAt}){
  if(!p)return <Empty>未收录该人物。<a href="/hold/celebrities">返回名人披露</a></Empty>;
  const rows=p.records||[];
  return <><Panel title={p.name}><div className="hold-identity"><Avatar person={p}/><div><strong>{p.periodLabel}</strong><span>{p.source}</span></div></div><p>{p.summary}</p><small>资料核对于 {verifiedAt} · {p.mode==='unverified'?'待核验，不展示推算仓位':'保留原文披露口径'}</small><Sources sources={p.sources}/></Panel>{rows.length>0&&<Panel title="公开记录" action={<Export name={`hold-person-${p.id}`} headers={['项目','代码','日期','方向','披露金额区间','说明','来源']} rows={rows.map(r=>[r.name,r.ticker,r.date,r.direction,r.amount,r.note,r.url])}/>}><div className="hold-table-scroll"><table><thead><tr>{['项目','交易日 / 报告期','方向','原始金额区间','所有者、类型与页码','原件'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td><strong>{r.name}</strong><small>{r.ticker}</small></td><td>{r.date}</td><td>{r.direction||'—'}</td><td>{r.amount}</td><td className="hold-wrap">{r.note}</td><td><External href={r.url}>原件</External></td></tr>)}</tbody></table></div></Panel>}{p.holdings?.length>0&&<Panel title="申报证券明细" action={<Export name={`hold-person-${p.id}`} headers={['名称','代码','股数','申报价值USD','权重%','来源']} rows={p.holdings.map(r=>[r.name,r.ticker,r.shares,r.value,r.pct,p.sources[0]?.url])}/>}><div className="hold-table-scroll"><table><thead><tr><th>证券</th><th>数量</th><th>申报价值</th><th>申报组合权重</th></tr></thead><tbody>{p.holdings.map(r=><tr key={r.ticker}><td>{r.ticker} · {r.name}</td><td>{num(r.shares)}</td><td>{money(r.value)}</td><td>{r.pct}%</td></tr>)}</tbody></table></div></Panel>}</>;
}

function Activity({symbol}){
  const state=useData('actions');
  return <Loading state={state}>{data=><ActivityRows data={data} symbol={symbol}/>}</Loading>;
}
function ActivityRows({data,symbol}){
  const [query,setQuery]=useState(''),[type,setType]=useState('ALL'),[page,setPage]=useState(1);
  const rows=data.events.filter(e=>(!symbol||e.companyTicker===symbol||symbol==='GOOG'&&e.companyTicker==='GOOGL')&&(type==='ALL'||(type==='OTHER'?!['P','S'].includes(e.code):e.code===type))&&[e.companyTicker,e.ownerName,e.typeLabel].join(' ').toLowerCase().includes(query.toLowerCase()));
  const pages=Math.max(1,Math.ceil(rows.length/20)),p=Math.min(page,pages);
  const statuses=data.sourceStatus.filter(s=>!symbol||s.ticker===symbol||symbol==='GOOG'&&s.ticker==='GOOGL');
  return <Panel title="SEC Form 4 · 公开交易动态" action={<Export name={`hold-actions-${symbol||'mag7'}`} headers={['公司','申报人','职务','交易日','提交日','代码','交易类型','数量','每股价格USD','披露剩余数量','所有权','10b5-1标记','更正','来源']} rows={rows.map(e=>[e.companyTicker,e.ownerName,e.ownerRole,e.transactionDate,e.filingDate,e.code,e.typeLabel,e.shares,e.price,e.reportedHolding,e.ownership,e.planned,e.amendment,e.sourceUrl])}/>}><p className="hold-note">七巨头非衍生证券交易；买卖、授予、行权与扣税分别标注。此列表不包含衍生证券交易，不是全部内幕人持仓。最近检查 {data.lastCheckedAt?.slice(0,10)||'未提供'}，历史起点 {data.historyStart}。</p><div className="hold-toolbar"><Search value={query} onChange={v=>{setQuery(v);setPage(1);}} placeholder="搜索公司或申报人"/><label>交易类型<select aria-label="交易类型" value={type} onChange={e=>{setType(e.target.value);setPage(1);}}><option value="ALL">全部类型</option><option value="P">买入 P</option><option value="S">卖出 S</option><option value="OTHER">授予 / 扣税等</option></select></label></div><div className="hold-source-status">{statuses.map(s=><span key={s.ticker}>{s.ticker} · {s.status==='ok'?'已收录':`采集状态 ${s.status}`} · {s.lastSuccessAt?.slice(0,10)||'无成功时点'}</span>)}</div><div className="hold-events">{rows.slice((p-1)*20,p*20).map(e=><article key={e.id}><div className="hold-event-date"><time>{e.transactionDate||'日期未提供'}</time><small>{e.filingDate} 提交</small></div><div><div className="hold-event-title"><a href={companyHref(e.companyTicker)}>{e.companyTicker}</a><strong>{e.ownerName}</strong><span className="hold-category">{e.typeLabel} · {e.code}</span></div><p>{num(e.shares)} 股 · 每股 {e.price==null?'未披露':'$'+num(e.price)} · 报告后数量 {num(e.reportedHolding)}</p><small>{e.ownerRole} · {e.ownership==='D'?'直接持有':e.ownership==='I'?'间接持有':'所有权未提供'}{e.planned?' · 10b5-1 标记':''}{e.amendment?' · 更正申报':''}</small></div><External href={e.sourceUrl}>SEC 原件</External></article>)}</div>{!rows.length&&<Empty>当前覆盖及筛选内没有交易记录；不代表没有发生交易。</Empty>}<Pagination page={p} pages={pages} total={rows.length} setPage={setPage}/></Panel>;
}

function Mag7({index}){
  const state=useData('strategic');
  return <Loading state={state}>{data=><><MagSeven index={index} research={data}/><Activity/></>}</Loading>;
}

function Trump(){
  const state=useData('trump');
  return <Loading state={state}>{({data:d,sources:s})=><><div className="hold-profile-intro"><Avatar person={{avatar:'/hold/avatars/trump.png',name:'特朗普'}}/><p>核对于 {d.verifiedAt}。年度报告、逐笔交易、SEC 受益持股与企业投资计划分别展示，各自保留日期，不合成为实时净资产。</p></div><div className="hold-institutions">{d.assets.map(a=><Panel key={a.label} title={a.label}><span className="hold-category">{a.scope}</span><div className="hold-feature-number">{a.value}</div><p>{a.desc}</p><External href={a.source}>{a.sourceLabel}</External></Panel>)}</div><Panel title={d.transactions.period} action={<Export name="hold-trump-transactions" headers={['方向','代码','名称','类型','金额区间','交易日及行号','原件']} rows={['topBuys','topSells'].flatMap(k=>d.transactions[k].map(r=>[k==='topBuys'?'买入':'卖出',r.ticker,r.name,r.sector,r.value.replace(/<br>/g,''),r.note,`${s.transactions}#page=${r.page}`]))}/>}><p className="hold-note">{d.transactions.source}。以下为明细摘录，非净买入排名；金额区间不能换算为精确仓位。</p><div className="hold-table-scroll"><table><thead><tr><th>方向</th><th>证券</th><th>披露金额区间</th><th>交易日 / 页码行号</th><th>原件</th></tr></thead><tbody>{['topBuys','topSells'].flatMap(k=>d.transactions[k].map(r=><tr key={k+r.ticker}><td>{k==='topBuys'?'买入':'卖出'}</td><td>{r.ticker} · {r.name}<small>{r.sector}</small></td><td>{r.value.replace(/<br>/g,'')}</td><td>{r.note}</td><td><External href={`${s.transactions}#page=${r.page}`}>OGE</External></td></tr>))}</tbody></table></div></Panel><Panel title="企业投资与政策相关公开动态"><div className="hold-editorial-list">{d.whitehouseDeals.map(r=><article key={r.company}><div><h3>{r.company}</h3><small>{r.date} · {r.badge}</small><p>{r.desc}</p><External href={r.source}>官方公告</External></div><strong>{r.amount}</strong></article>)}</div></Panel><Panel title="公开活动记录"><div className="hold-editorial-list">{d.publicCalls.map(r=><article key={r.date}><div><small>{r.date} · {r.platform}</small><h3>{r.quote}</h3><p>{r.note}</p><External href={r.source}>活动原件</External></div></article>)}</div></Panel><Panel title="关联实体与代币披露"><div className="hold-editorial-list">{d.crypto.map(r=><article key={r.ticker}><div><h3>{r.name}</h3><p>{r.desc}</p><small>{r.chg}</small><External href={r.source}>年度原件</External></div><strong>{r.value}</strong></article>)}</div></Panel></>}</Loading>;
}
function Methodology({index}){return <Panel title="从原件到可比较的公开记录"><p>当前机构快照：{quarter(index.currentReportDate)} 与 {quarter(index.previousReportDate)}，采集日期 {index.fetchedAt.slice(0,10)}。原始申报的报告期末、SEC 提交日和本地采集日分别保留。</p><ol className="hold-method-steps"><li><strong>先核对主体与报告期。</strong>机构管理的证券不等于创始人个人资产。SEC 13F 不覆盖全部私人投资、空头或非申报证券。</li><li><strong>再按证券类型比较数量。</strong>同一 CUSIP 的股票、CALL、PUT 和不同数量单位分开；新增修订追加，更正重述替换，保密报告使用“新披露 / 未再披露”。</li><li><strong>保留缺失与口径。</strong>无报告不是零持仓；金额统一为美元并保留单位核验依据。期权标的申报价值不等于权利金。持仓市值变化不是净买入金额。</li><li><strong>公共交易不是完整组合。</strong>Form 4 的 P/S、授予、扣税、行权分别标注；国会议员与 OGE 金额区间不取中点，不计算虚假的精确收益。</li><li><strong>低频更新、可回查原件。</strong>13F 随季度披露更新，Form 4 由独立采集脚本更新，浏览器读取共用静态快照，无逐用户上游轮询。每张表可打开原件并导出 CSV。</li></ol><Sources sources={[{label:'SEC 13F 数据入口',url:'https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets'},{label:'众议院公开财务披露',url:'https://disclosures-clerk.house.gov/FinancialDisclosure'},{label:'OGE 官方披露',url:'https://www.oge.gov/web/oge.nsf/Officials%20Individual%20Disclosures%20Search%20Collection'}]}/><div className="hold-links"><a href="/hold">机构目录</a><a href="/learn/stocks">美股学习</a><External href={anthologyHref()}>股东信与智慧文集</External></div></Panel>;}
