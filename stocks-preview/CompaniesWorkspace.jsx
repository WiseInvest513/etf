import {useState} from 'react';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Icon,Note,Segments,TextButton,WorkspaceHeading} from './StockPrimitives.jsx';
import {Change,QuoteStamp,QuoteCoverage} from './StockQuotes.jsx';
import {useStockQuotes} from '../src/data/useStockQuotes.js';
import {CompanyContent} from './CompanyDialog.jsx';
import {COMPANY_DIRECTORY,companyName,FOCUS_SYMBOLS} from './company-directory.js';
import {STOCK_COMPANIES} from './company-catalog.js';
import {stockViewHref} from './stock-routing.js';
import {SECTOR_STYLE,money,finite} from './stock-model.js';
import {eventTime,filterEvents} from './event-helpers.js';
import catalog from './taxonomy.json';
import EarningsCountdown from './EarningsCountdown.jsx';
import {useMarketDate} from './useCountdownClock.js';
import {nextEarningsEvent} from './stock-data-helpers.js';
import {useEarningsCalendar,useResearchEarnings} from './useEarningsCalendar.js';

export default function CompaniesWorkspace({route,go,goSector,openCompany,openEvent}){
 return route.symbol?<CompanyProfile key={route.symbol} route={route} go={go} goSector={goSector} openEvent={openEvent}/>:<CompanyDirectory go={go} openCompany={openCompany}/>;
}
function CompanyDirectory({go,openCompany}){
 const today=useMarketDate();
 const calendar=useEarningsCalendar();
 const {quotes}=useStockQuotes();
 const [query,setQuery]=useState(''),[sector,setSector]=useState('all'),[scope,setScope]=useState('全部公司'),[sort,setSort]=useState('focus');
 const filtered=COMPANY_DIRECTORY.filter(c=>(sector==='all'||c.primary_sector_id===sector)&&(scope==='全部公司'||FOCUS_SYMBOLS.has(c.symbol))&&c.searchText.includes(query.trim().toLowerCase()));
 const rows=[...filtered].sort((a,b)=>{
  if(sort==='focus')return Number(FOCUS_SYMBOLS.has(b.symbol))-Number(FOCUS_SYMBOLS.has(a.symbol))||a.symbol.localeCompare(b.symbol);
  const av=quotes[a.symbol]?.changePct,bv=quotes[b.symbol]?.changePct;
  if(!finite(av))return finite(bv)?1:0;if(!finite(bv))return -1;
  return sort==='up'?bv-av:av-bv;
 });
 return <>
  <WorkspaceHeading title="公司研究" description={`${COMPANY_DIRECTORY.length} 家公司 · 从业务到财报，持续跟踪`} action={<QuoteCoverage/>}/>
  <div className="sp-company-featured" aria-label="重点研究入口">{[['MU','存储与 HBM','teal'],['NVDA','AI 计算','purple'],['AVGO','定制芯片','blue'],['MSFT','云与 AI 服务','amber']].map(([symbol,label,tone])=><button key={symbol} className={`wt-tone-${tone}`} onClick={()=>go('companies',{symbol})}><CompanyMark symbol={symbol}/><span><b>{companyName(symbol)}</b><small>{symbol} · {label}</small></span><Arrow/></button>)}</div>
  <div className="sp-list-toolbar sp-directory-controls"><label className="sp-list-search"><Icon type="search"/><input aria-label="搜索公司" placeholder="搜索代码、公司或产品，例如 MU、HBM" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="公司赛道" value={sector} onChange={e=>setSector(e.target.value)}><option value="all">全部赛道</option>{catalog.sectors.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select><Segments label="公司范围" items={['全部公司','重点跟踪']} value={scope} onChange={setScope}/><select aria-label="公司排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="focus">重点优先</option><option value="up">涨幅优先</option><option value="down">跌幅优先</option></select></div>
  <Panel className="sp-data-panel sp-table-panel"><div className="sp-table-scroll"><table className="sp-table sp-company-directory"><thead><tr><th>公司</th><th>所属赛道 / 关联业务</th><th>价格</th><th>常规时段涨跌</th><th>财报日程 / 倒计时</th><th>快速查看</th></tr></thead><tbody>{rows.map(c=>{const event=nextEarningsEvent(calendar.events,c.symbol,today);const quote=quotes[c.symbol],[,icon,tone]=SECTOR_STYLE[c.primary_sector_id]||[];return <tr key={c.symbol}><td><a className="sp-directory-identity" href={stockViewHref('companies',{symbol:c.symbol})} onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();go('companies',{symbol:c.symbol});}}}><CompanyMark symbol={c.symbol}/><span><b>{c.symbol}</b><small>{c.name}</small></span></a></td><td><div className="sp-sector-identity"><span className={`sp-sector-symbol wt-tone-${tone}`}><Icon type={icon}/></span><span>{c.sector?.label}<small>{c.products.slice(0,2).map(p=>p.label).join(' · ')}</small></span></div></td><td>{money(quote?.price,quote?.currency||'USD')}<QuoteStamp quote={quote}/></td><td><Change value={quote?.changePct}/></td><td>{event?<EarningsCountdown event={event} details/>:<span className="sp-muted">尚未收录</span>}</td><td><TextButton onClick={()=>openCompany(c.symbol)}>快览<Arrow/></TextButton></td></tr>;})}</tbody></table></div>{!rows.length&&<p className="cm-empty">没有匹配公司，请尝试其他名称或赛道。</p>}</Panel>
  <div className="sp-directory-foot"><span>显示 {rows.length} / {COMPANY_DIRECTORY.length} 家主要覆盖公司</span><span>重点跟踪为编辑观察名单，非评级；价格为常规时段快照。</span></div>
 </>;
}
function CompanyProfile({route,go,goSector,openEvent}){
 const today=useMarketDate();
 const {researchEvents}=useResearchEarnings();
 const {symbol,tab}=route,c=STOCK_COMPANIES.find(x=>x.symbol===symbol);
 const events=filterEvents(researchEvents.filter(e=>e.symbols.includes(symbol)),{from:today}).slice(0,4);
 const [copyState,setCopyState]=useState('复制链接');
 const copy=async()=>{try{await navigator.clipboard.writeText(window.location.href);setCopyState('链接已复制');}catch{setCopyState('请复制浏览器地址');}};
 return <>
  <div className="sp-profile-breadcrumb"><TextButton onClick={()=>go('companies')}>← 全部公司</TextButton><span>/</span><span>{symbol}</span><button className="wt-button" onClick={copy}>{copyState}</button></div>
  <WorkspaceHeading title={`${companyName(symbol)} · ${symbol}`} description={c?.observation_status==='候选'?'公司档案 · 候选观察':'公司档案'} action={<span className="sp-muted">业务 · 财报 · 基金 · 动态</span>}/>
  <div className="sp-profile-layout"><Panel className="sp-company-dialog sp-company-page"><CompanyContent symbol={symbol} initialTab={tab} goSector={goSector} onTabChange={next=>go('companies',{symbol,tab:next},{scroll:false,replace:true})}/></Panel>
   <aside className="sp-stack"><Panel title="接下来关注" tone="amber" action={<TextButton onClick={()=>go('events')}>日历<Arrow/></TextButton>}><div className="sp-profile-events">{events.map(e=><button key={e.id} onClick={()=>openEvent(e)}><Icon type="calendar"/><span><b>{e.subtype==='call'?'财报电话会议':'财报发布'}</b><small>{eventTime(e)}</small><small>{e.confirmation==='confirmed'?'官方确认':'日历估计'}</small></span><Arrow/></button>)}{!events.length&&<Note>尚未收录后续日程。已知历史安排可在事件日历中查看。</Note>}</div></Panel>
   <Panel title="关联研究" tone="purple"><div className="sp-sector-follow">{c?.sector&&<button onClick={()=>goSector(c.sector.id)}><Icon type="sectors"/><span><b>{c.sector.label}</b><small>公司、产品与产业链</small></span><Arrow/></button>}<button onClick={()=>go('observations',{mode:'专题跟踪',topic:symbol==='MU'?'memory':'ai'})}><Icon type="observations"/><span><b>持续观察</b><small>事实、研究问题与验证条件</small></span><Arrow/></button><button onClick={()=>go('companies',{symbol,tab:'news'},{scroll:false,replace:true})}><Icon type="news"/><span><b>公司动态</b><small>带时间与原文的新闻记录</small></span><Arrow/></button></div></Panel>
   <Panel title="研究资料" tone="teal"><div className="sp-source-links">{c?.sector?.sources.slice(0,3).map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}<Arrow external/></a>)}<a href="/learn/stocks">公司与财报学习<Arrow/></a></div><Note>竞争格局、历史估值与更多季度数据将随来源核验逐步补充。</Note></Panel></aside>
  </div>
 </>;
}
