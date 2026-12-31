import {lazy,Suspense,useMemo,useState} from 'react';
import DeferredPage from '../src/platform/DeferredPage.jsx';
import {Arrow,Dialog,Panel} from '../src/platform/PlatformUI.jsx';
import {EARNINGS_SEO} from '../src/seo/seo-content.js';
import {CompanyMark,Icon,Note,Segments,WorkspaceHeading} from './StockPrimitives.jsx';
import {useReferencePortfolios} from '../src/etf/useReferencePortfolios.js';
import {NAMES} from './stock-content.js';
import {EXTRA_NAMES,OFFICIAL_EVENTS,MARKET_NOTES,addDays,weekDates,monthDates,dateTime} from './stock-model.js';
import catalog from './taxonomy.json';
import {STOCK_COMPANIES} from './company-catalog.js';
import {stockViewHref} from './stock-routing.js';
import EarningsCountdown from './EarningsCountdown.jsx';
import {useMarketDate} from './useCountdownClock.js';
import {useEarningsCalendar} from './useEarningsCalendar.js';
import {calendarBackupSources,EARNINGS_SOURCE_URL,earningsUniverse,emptyCalendarDayMessage,filterCalendarEvents,initialCalendarDate,periodHealth,rankCalendarEvents,SESSION_LABELS,unmatchedCalendarCompany} from './earnings-calendar-model.js';
import {etfHoldingsBySymbol} from './earnings-research-model.js';
import {EarningsCompanyMark} from './EarningsCompanyMark.jsx';
import {EARNINGS_LOGO_ATTRIBUTION,getEarningsLogo} from './earnings-logo-sources.js';
import './earnings-calendar.css';
import './earnings-research.css';

const EarningsPoster=lazy(()=>import('./EarningsPoster.jsx'));
const EarningsResearch=lazy(()=>import('./EarningsResearch.jsx'));
const EarningsResults=lazy(()=>import('./EarningsResults.jsx'));
const companyName=s=>NAMES[s]||EXTRA_NAMES[s]||s;
const TRACKED=earningsUniverse(catalog);
function CalendarEtfs({holdings}){
  if (!holdings?.length) return null;
  return <span className="sp-calendar-etfs" title={holdings.map(item=>`${item.ticker} · ${item.source} · ${item.asOf}`).join(' / ')}>
    ETF · {holdings.map(item=>item.ticker).join(' / ')}
  </span>;
}

function EventButton({event,onOpen,small=false,inDialog=false,holdings}){
  const name=NAMES[event.symbol]||EXTRA_NAMES[event.symbol]||event.name;
  const confirmed=event.confirmation==='confirmed';
  const status=confirmed?'官方确认':'日历估计';
  return <button className={`sp-calendar-company ${small?'is-small':''}`} onClick={()=>onOpen(event.symbol,'earnings',event)}
    title={[event.symbol,name,status,event.isFallback?'备用日历':event.dataStatus==='stale'&&'待更新'].filter(Boolean).join(' · ')}>
    <EarningsCompanyMark event={event} hideFallback/>
    <span className="sp-calendar-company-title">
      <span><b>{event.symbol}</b>{TRACKED.has(event.symbol)&&<> <small>赛道重点</small></>}</span>
      {name&&name!==event.symbol&&<small>{name}</small>}
      {event.eventType==='call'&&<small>电话会议</small>}
      {TRACKED.has(event.symbol)&&<CalendarEtfs holdings={holdings}/>}
    </span>
    {inDialog?<span className={`sp-day-event-status ${confirmed?'is-confirmed':''}`}>{status}</span>:
      <i className={confirmed?'is-confirmed':''} aria-label={status}/>}
  </button>;
}

function EarningsLogoCredit({events}){
  if (!events.some(e=>getEarningsLogo(e.symbol,e.name)?.attribution)) return null;
  return <div className="sp-calendar-logo-credit"><a href={EARNINGS_LOGO_ATTRIBUTION} target="_blank" rel="noopener">部分公司标识由 AllInvestView 提供<Arrow external/></a></div>;
}

function CalendarSessions({events,shown=events,onOpen,inDialog=false,etfHoldings}){
  return Object.entries(SESSION_LABELS).map(([session,label])=>{
    const rows=shown.filter(e=>e.session===session);
    if (!rows.length) return null;
    return <div className={`sp-session-group is-${session}`} key={session}>
      <div className="sp-session-label">
        <Icon type={session==='before'?'sun':session==='after'?'moon':'calendar'}/>
        <span>{label}</span><small>{events.filter(e=>e.session===session).length}</small>
      </div>
      {rows.map(event=><EventButton key={event.symbol} event={event} onOpen={onOpen} inDialog={inDialog} holdings={etfHoldings?.get(event.symbol)}/>)}
    </div>;
  });
}

function EarningsDayDialog({date,events,dayCoverage,onClose,onOpen}){
  const [,month,day]=date.split('-').map(Number);
  return <Dialog title={`${month} 月 ${day} 日财报日程`} onClose={onClose} className="sp-earnings-day-dialog">
    <p className="sp-day-dialog-meta">美东日期 · {events.length} 家{dayCoverage?.isFallback&&` · 备用日历（${dayCoverage.provider}）`}</p>
    <div className="sp-day-dialog-list" role="region" aria-label="当天公司名单" tabIndex={0}>
      <CalendarSessions events={events} onOpen={onOpen} inDialog/>
      <EarningsLogoCredit events={events}/>
    </div>
  </Dialog>;
}

export default function EarningsWorkspace({openCompany}){
 const today=useMarketDate();
 const [view,setView]=useState('发布安排');
 const [mode,setMode]=useState('周历'),[chosenDate,setAnchor]=useState(null),[query,setQuery]=useState(''),[session,setSession]=useState('all'),[timezone,setTimezone]=useState('Asia/Shanghai');
 const [sector,setSector]=useState('all'),[showPoster,setShowPoster]=useState(false),[openDate,setOpenDate]=useState(null);
 const anchor=chosenDate||initialCalendarDate(today),calendar=useEarningsCalendar();
 // Holdings only add context to the calendar. Let its first snapshot request finish first.
 const portfolios=useReferencePortfolios({enabled:view==='发布安排'&&!calendar.loading});
 const etfHoldings=etfHoldingsBySymbol(portfolios);
 const openEvent=(symbol,tab,event)=>openCompany(symbol,tab,event?{...event,displayTimezone:timezone}:event);
 const monthView=view==='发布安排'&&mode==='月历';
 const days=useMemo(()=>monthView?monthDates(anchor):weekDates(anchor),[anchor,monthView]);
 const backupSources=calendarBackupSources(calendar.coverage,days);
 const health=periodHealth(calendar.coverage,days.filter(d=>![0,6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())));
 const coverageNote=[
   health.missing>0&&`${health.missing} 天日程未取得`,
   health.stale>0&&`${health.stale} 天日程待更新`,
   health.bundled>0&&`${health.bundled} 天使用 Nasdaq 存档`,
   health.fallback>0&&`${health.fallback} 天使用备用日历`,
   calendar.error&&'暂用已有快照',
 ].filter(Boolean).join(' · ');
 const period=useMemo(()=>{
   const dates=new Set(days);
   return calendar.events.filter(event=>dates.has(event.date));
 },[days,calendar.events]);
 const search=query.trim();
 const dayList=useMemo(()=>rankCalendarEvents(
   filterCalendarEvents(period,{companies:catalog.companies,sector,session,query:search,nameFor:companyName}),TRACKED
 ),[period,sector,session,search]);
 const alternative=unmatchedCalendarCompany(search,STOCK_COMPANIES,{loading:calendar.loading,events:dayList});
 const eventsByDay=useMemo(()=>{
   const grouped=new Map();
   for(const event of dayList){
     const events=grouped.get(event.date);
     if(events)events.push(event);
     else grouped.set(event.date,[event]);
   }
   return grouped;
 },[dayList]);
 const limit=mode==='月历'?4:8;
 const visibleMarks=days.flatMap(day=>eventsByDay.get(day)?.slice(0,limit)||[]);
 const focusCount=dayList.filter(event=>TRACKED.has(event.symbol)).length;
 const move=amount=>setAnchor(view==='发布安排'&&mode==='月历'?new Date(Date.UTC(Number(anchor.slice(0,4)),Number(anchor.slice(5,7))-1+amount,15)).toISOString().slice(0,10):addDays(anchor,7*amount));
 const labels=['周一','周二','周三','周四','周五','周六','周日'];
 const dayStatus=day=>emptyCalendarDayMessage(calendar.coverage.find(x=>x.date===day),{
   hasUnfilteredEvents:period.some(event=>event.date===day),loading:calendar.loading,readError:Boolean(calendar.error),
 });
 return <>
  <WorkspaceHeading title={EARNINGS_SEO.heading} action={<a className="wt-text-button" href="/learn/stocks">财报学习<Arrow/></a>}/>
  <div className="sp-earnings-workflow"><Segments items={['发布安排','财报复盘','指数关联']} label="财报研究视角" value={view} onChange={setView}/></div>
  {view!=='财报复盘'&&<div className="sp-calendar-controls">
   <div className="sp-calendar-period"><div className="sp-period-buttons"><button className="wt-button sp-prev" aria-label="上一期" onClick={()=>move(-1)}><Arrow/></button><button className="wt-button" onClick={()=>{setAnchor(today);setMode('周历');}}>本周</button><button className="wt-button" onClick={()=>{setAnchor(addDays(weekDates(today)[0],7));setMode('周历');}}>下周</button><button className="wt-button" aria-label="下一期" onClick={()=>move(1)}><Arrow/></button></div><strong>{view==='发布安排'&&mode==='月历'?`${anchor.slice(0,4)} 年 ${Number(anchor.slice(5,7))} 月`:`${days[0].slice(5).replace('-','月')}日 — ${days.at(-1).slice(5).replace('-','月')}日`}</strong><span>美东日期</span>{view==='发布安排'&&<Segments items={['周历','月历']} label="财报展示方式" value={mode} onChange={setMode}/>}</div>
   {view==='发布安排'&&<>
    <div className="sp-list-toolbar">
      <label className="sp-list-search"><Icon type="search"/><input aria-label="搜索财报公司" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索公司名称或代码，如 MU、英伟达"/></label>
      <select aria-label="财报时段" value={session} onChange={e=>setSession(e.target.value)}><option value="all">全部时段</option><option value="before">盘前</option><option value="after">盘后</option><option value="unknown">时段待定</option></select>
      <select aria-label="财报赛道" value={sector} onChange={e=>setSector(e.target.value)}><option value="all">全部赛道</option>{catalog.sectors.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select>
      <select aria-label="详情时区" value={timezone} onChange={e=>setTimezone(e.target.value)}><option value="Asia/Shanghai">详情：北京时间</option><option value="America/New_York">详情：美东时间</option></select>
    </div>
    {alternative&&<Note><span role="status">本期未匹配到 {alternative.symbol} 的日程。{' '}
      <a className="wt-text-button" href={stockViewHref('companies',{symbol:alternative.symbol,tab:'earnings'})} target="_blank" rel="noopener noreferrer">
        查看 {alternative.symbol} 历史财报资料<Arrow external/>
      </a>
    </span></Note>}
    <div className="sp-earnings-status" role="status">
      <span>本期已收录 <b>{period.length}</b> 家 · {search&&`搜索匹配 ${dayList.length} 家 · `}预览 {visibleMarks.length} 家 · 赛道重点 {focusCount} 家
        <span className="sp-earnings-updated">{calendar.loading?'读取日程…':health.oldest?`最早快照 ${dateTime(health.oldest)} 北京`:'批量日程尚未更新'}</span>
        {!calendar.loading&&coverageNote&&<em>{coverageNote}</em>}
      </span>
      <div><button className="wt-text-button" onClick={calendar.refresh} disabled={calendar.loading}>刷新快照</button>{mode==='周历'&&<button className="wt-button" disabled={!dayList.length} onClick={()=>setShowPoster(true)}>导出周历图片<Arrow/></button>}</div>
    </div>
   </>}
  </div>}
  {view==='财报复盘'?<DeferredPage compact><EarningsResults openCompany={openCompany}/></DeferredPage>:view==='指数关联'?
   <DeferredPage compact><EarningsResearch events={calendar.events} days={days} health={health} calendarLoading={calendar.loading} calendarError={calendar.error} openCompany={openEvent}/></DeferredPage>:
   <div className={`sp-calendar-board ${mode==='月历'?'is-month':'is-week'}`}>
    {mode==='月历'&&labels.map(label=><div className="sp-weekday-label" key={label}>{label}</div>)}
    {days.map((day,i)=>{
      const events=eventsByDay.get(day)||[];
      const shown=events.slice(0,limit);
      const isToday=day===today;
      const dayCoverage=calendar.coverage.find(entry=>entry.date===day);
      return <section className={`sp-calendar-day ${isToday?'is-today':''} ${mode==='月历'&&day.slice(0,7)!==anchor.slice(0,7)?'is-other-month':''}`} key={day}>
        <header><b>{mode==='月历'?Number(day.slice(8)):`${labels[i]} ${day.slice(5).replace('-','/')}`}</b>{isToday&&<span>今日</span>}<small>{events.length?`${events.length} 家`:''}</small></header>
        {dayCoverage?.isFallback&&<p className="sp-calendar-day-note" title={dayCoverage.provider}>备用日历</p>}
        {mode==='周历'?<CalendarSessions events={events} shown={shown} onOpen={openEvent} etfHoldings={etfHoldings}/>:
          <div className="sp-month-events">{shown.map(e=><EventButton small key={e.symbol} event={e} onOpen={openEvent} holdings={etfHoldings.get(e.symbol)}/>)}</div>}
        {!events.length&&<p className="sp-calendar-day-note">{dayStatus(day)}</p>}
        {events.length>shown.length&&<button className="wt-text-button sp-calendar-more" aria-haspopup="dialog" aria-label={`${day.slice(5).replace('-','/')} 查看当天 ${events.length} 家`} onClick={()=>setOpenDate(day)}>
          查看当天 {events.length} 家<Arrow/>
        </button>}
        {MARKET_NOTES[day]&&<div className="sp-market-note"><Icon type="calendar"/><b>{MARKET_NOTES[day].title}</b><p>{MARKET_NOTES[day].text}</p></div>}
      </section>;
    })}
   </div>}
  {view==='发布安排'&&period.length>0&&!dayList.length&&!alternative&&<Note>暂无匹配日程。可调整筛选或日期。</Note>}
  {view==='发布安排'&&<div className="sp-calendar-legend"><span><i className="is-confirmed"/>公司官方确认</span><span><i/>日历估计，可能调整</span><span><a href="/stocks?view=sectors">赛道重点名单</a></span></div>}
  {view==='发布安排'&&<EarningsLogoCredit events={visibleMarks}/>}
  {view==='发布安排'&&OFFICIAL_EVENTS.some(e=>e.date>=today&&TRACKED.has(e.symbol))&&<Panel title="已确认的公司电话会议" tone="purple"><div className="sp-upcoming-events">{OFFICIAL_EVENTS.filter(e=>e.date>=today&&TRACKED.has(e.symbol)).map(e=><button key={e.symbol} onClick={()=>openEvent(e.symbol,'earnings',{...e,eventType:'call'})}><CompanyMark symbol={e.symbol}/><span><b>{e.symbol} {companyName(e.symbol)}</b><small>{dateTime(e.callAt,timezone)} {timezone==='Asia/Shanghai'?'北京':'美东'} · 电话会议 · 官方确认</small><CalendarEtfs holdings={etfHoldings.get(e.symbol)}/><EarningsCountdown event={{...e,eventType:'call'}} showTarget/></span><Arrow/></button>)}</div></Panel>}
  <details className="sp-list-notes"><summary>日程与 ETF 持仓来源</summary><p>日历优先展示美股赛道页的代表公司，每天预览部分已收录日程。可点击日期下方的名单入口或搜索查询其余公司。日期按美东排列，盘前与盘后是时段，电话会议使用单独披露的时间。</p><p>ETF 标签匹配发行商披露的前十大持仓样本。持仓日期和来源可在「指数关联」查看。</p><a href={EARNINGS_SOURCE_URL} target="_blank" rel="noreferrer">财报日程来源：Nasdaq<Arrow external/></a>{backupSources.length>0&&<p>备用日历来源：{backupSources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.provider}<Arrow external/></a>)}</p>}<p><a href="https://www.nyse.com/trade/hours-calendars" target="_blank" rel="noreferrer">交易日程来源：NYSE<Arrow external/></a></p></details>
  {openDate&&<EarningsDayDialog date={openDate} dayCoverage={calendar.coverage.find(day=>day.date===openDate)} events={eventsByDay.get(openDate)||[]} onClose={()=>setOpenDate(null)} onOpen={(symbol,tab,event)=>{
    setOpenDate(null);
    openEvent(symbol,tab,event);
  }}/>}
  {showPoster&&<Suspense fallback={<Dialog title="财报周历图片" onClose={()=>setShowPoster(false)} className="sp-earnings-export-dialog">
    <p role="status">正在准备周历预览…</p>
  </Dialog>}>
    <EarningsPoster events={dayList} anchor={anchor} coverage={calendar.coverage} tracked={TRACKED} etfHoldings={etfHoldings} filtered={Boolean(search)||sector!=='all'||session!=='all'} selectionLabel={[search?`搜索 ${search}`:'赛道重点优先',sector!=='all'&&catalog.sectors.find(s=>s.id===sector)?.label,session!=='all'&&SESSION_LABELS[session]].filter(Boolean).join(' · ')} onClose={()=>setShowPoster(false)}/>
  </Suspense>}
 </>;
}
