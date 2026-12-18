import {useState} from 'react';
import {Arrow,Panel,Dialog} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Icon,Note,Segments,TextButton,WorkspaceHeading} from './StockPrimitives.jsx';
import {weekDates,addDays} from './stock-model.js';
import {EVENT_KINDS,RESEARCH_EVENTS,EVENT_CHECKED_ON} from './research-events.js';
import {eventTime,filterEvents} from './event-helpers.js';
import {companyName} from './company-directory.js';
import {useMarketDate} from './useCountdownClock.js';
import {useResearchEarnings} from './useEarningsCalendar.js';
const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(new Date(value+'T12:00:00Z').getTime())&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export default function EventsWorkspace({route,go,openEvent,macroSnapshot}){
 const today=useMarketDate();
 const {researchEvents}=useResearchEarnings();
 const [query,setQuery]=useState(''),[range,setRange]=useState('未来30天'),[confirmed,setConfirmed]=useState(false),[zone,setZone]=useState('Asia/Shanghai');
 const [filtersOpen,setFiltersOpen]=useState(false);
 const anchor=validDate(route.date)?route.date:today,kind=EVENT_KINDS[route.kind]?route.kind:'all';
 const week=weekDates(anchor),from=range==='全部已收录'?null:range==='本周'?week[0]:anchor,to=range==='全部已收录'?null:range==='本周'?addDays(week[0],6):addDays(anchor,29);
 const live=macroSnapshot?.data?.releases||[],official=macroSnapshot?.data?.events||[];
 const replace=new Set([...live,...official].map(e=>e.metric+':'+e.date));
 const merged=[...RESEARCH_EVENTS.filter(e=>e.kind!=='earnings'&&(!e.metric||!replace.has(e.metric+':'+e.date))),...official,...live,...researchEvents];
 const unique=[...new Map(merged.map(e=>[e.id,e])).values()];
 const events=filterEvents(unique,{from,to,kind,query,confirmed});
 const days=[...new Set(events.map(e=>e.date))];
 const update=params=>go('events',{kind,date:anchor,...params},{replace:true,scroll:false});
 return <>
  <WorkspaceHeading title="事件日历" description="宏观、财报与交易安排，在同一条时间线上" action={<div className="sp-actions"><a className="wt-text-button" href="/ipo">IPO 日历<Arrow/></a><TextButton onClick={()=>go('earnings')}>财报周历 / 月历<Arrow/></TextButton></div>}/>
  <div className="sp-calendar-controls">
   <div className="sp-calendar-period"><div className="sp-period-buttons"><button className="wt-button sp-prev" aria-label="前一周事件" onClick={()=>update({date:addDays(anchor,-7)})}><Arrow/></button><button className="wt-button" onClick={()=>{setRange('本周');update({date:today});}}>回到本周</button><button className="wt-button" aria-label="后一周事件" onClick={()=>update({date:addDays(anchor,7)})}><Arrow/></button></div><strong>{range==='全部已收录'?'已收录事件':`${from.slice(5)} — ${to.slice(5)}`}</strong><span>按美东日期分组</span><Segments label="事件时间范围" items={['本周','未来30天','全部已收录']} value={range} onChange={setRange}/></div>
   <button className="sp-event-filter-toggle" aria-expanded={filtersOpen} aria-controls="event-advanced" onClick={()=>setFiltersOpen(!filtersOpen)}><Icon type="search"/>{filtersOpen?'收起搜索与时间设置':`搜索与时间设置${query||confirmed?' · 已筛选':''}`}<span>{zone==='Asia/Shanghai'?'北京时间':'美东时间'}</span></button>
   <div id="event-advanced" className={`sp-list-toolbar sp-event-advanced ${filtersOpen?'is-open':''}`}><label className="sp-list-search"><Icon type="search"/><input aria-label="搜索事件" placeholder="搜索 CPI、议息、公司名称或代码" value={query} onChange={e=>setQuery(e.target.value)}/></label><input type="date" aria-label="事件参考日期" className="wt-input" value={anchor} onChange={e=>{if(validDate(e.target.value))update({date:e.target.value});}}/><button className="wt-button" aria-pressed={confirmed} onClick={()=>setConfirmed(!confirmed)}>仅官方确认</button><select aria-label="事件显示时区" value={zone} onChange={e=>setZone(e.target.value)}><option value="Asia/Shanghai">北京时间</option><option value="America/New_York">美东时间</option></select></div>
  </div>
  <div className="sp-direction-tabs sp-event-filters" role="group" aria-label="事件类型">{Object.entries(EVENT_KINDS).map(([key,[label]])=><button key={key} aria-pressed={kind===key} onClick={()=>update({kind:key})}>{label}</button>)}</div>
  <div className="sp-agenda-layout"><div className="sp-agenda"><div className="sp-agenda-caption"><span>{events.length} 条已收录事件</span><span>时刻：{zone==='Asia/Shanghai'?'北京':'美东'} · 未知时刻保留美东日期</span></div>
   {days.map(day=><section className="sp-agenda-day" key={day}><header><b>{day.slice(5).replace('-',' / ')}</b><span>{new Intl.DateTimeFormat('zh-CN',{weekday:'long',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'))}</span>{day===today&&<em>今日</em>}</header><div>{events.filter(e=>e.date===day).map(e=><EventRow key={e.id} event={e} zone={zone} onClick={()=>openEvent(e,zone)}/>)}</div></section>)}
   {!events.length&&<Panel><h2>没有匹配的已收录事件</h2><p className="sp-note">{kind==='company'?'投资者日与产品发布会尚未录入已核实安排。':'可以切换时间范围、类型，或清除关键词。'} 未收录不代表没有活动。</p><button className="wt-button" onClick={()=>{setQuery('');setConfirmed(false);setRange('全部已收录');update({kind:'all'});}}>查看已收录事件</button></Panel>}
  </div><aside className="sp-stack"><Panel title="从事件继续研究" tone="purple"><div className="sp-sector-follow"><button onClick={()=>go('macro')}><Icon type="macro"/><span><b>宏观指标</b><small>数据口径与影响机制</small></span><Arrow/></button><button onClick={()=>go('companies')}><Icon type="companies"/><span><b>公司档案</b><small>业务、财报与国内基金</small></span><Arrow/></button><button onClick={()=>go('observations',{mode:'盘前关注'})}><Icon type="observations"/><span><b>盘前关注</b><small>发布前明确需要验证什么</small></span><Arrow/></button></div></Panel><Panel title="时间与来源" tone="amber"><p className="sp-note">宏观日程来自 BLS、BEA 和美联储；公司官方公告优先于第三方估计。电话会议单独列出。</p><p className="sp-note">精确时刻随时区转换；只有日期或盘前盘后的安排，不推算具体时间。</p><Note>{EVENT_CHECKED_ON} 人工核对。仅覆盖部分事件，后续改期以原始公告为准。</Note></Panel></aside></div>
 </>;
}
function EventRow({event:e,zone,onClick}){const [label,icon,tone]=EVENT_KINDS[e.kind];return <button className={`sp-agenda-row wt-tone-${tone}`} onClick={onClick}><span className="sp-event-time">{eventTime(e,zone)}<small>{e.endDate?'跨日会议':e.at?'已记录精确时刻':'未录入精确时刻'}</small></span><span className="sp-event-mark">{e.symbol?<CompanyMark symbol={e.symbol}/>:<Icon type={icon}/>}</span><span className="sp-agenda-title"><b>{e.title}</b><small>{e.referencePeriod||e.fiscalPeriod||(e.symbol?companyName(e.symbol):label)} · {e.source}</small></span><span className={`sp-event-state ${e.confirmation==='confirmed'?'is-confirmed':''}`}>{e.confirmation==='confirmed'?'官方日程':e.confirmation==='calendar'?'公开日历':'日历估计'}</span><Arrow/></button>;}
export function EventDialog({event,zone='Asia/Shanghai',close,go,openMacro}){
 const [label,icon,tone]=EVENT_KINDS[event.kind];
 return <Dialog title={event.title} onClose={close} className="sp-dialog sp-event-dialog"><div className={`sp-event-detail-heading wt-tone-${tone}`}><Icon type={icon}/><div><b>{eventTime(event,zone)}</b><span>{label} · {event.confirmation==='confirmed'?'官方日程已确认':event.confirmation==='calendar'?'公开日历收录，可能调整':'第三方估计，可能调整'}</span></div></div><dl className="sp-detail-grid"><div><dt>日期归属</dt><dd>{event.date}{event.endDate?` 至 ${event.endDate}`:''} 美东</dd></div><div><dt>参考期 / 财务季度</dt><dd>{event.referencePeriod||event.fiscalPeriod||'不适用'}</dd></div><div><dt>来源</dt><dd>{event.source}</dd></div><div><dt>核对日期</dt><dd>{event.checkedOn}</dd></div></dl><Note>{event.note||(event.subtype==='call'?'这是电话会议安排，与财报发布时间分别记录。':'日程记录不表示业绩结果已核验；预期、实际值与发布后行情另行核对。')}</Note><div className="sp-actions"><a className="wt-button" href={event.url} target="_blank" rel="noreferrer">查看官方或原始日程<Arrow external/></a>{event.symbol&&<button className="wt-button wt-primary" onClick={()=>go('companies',{symbol:event.symbol,tab:'earnings'})}>公司财报档案<Arrow/></button>}{event.metric&&<button className="wt-button wt-primary" onClick={()=>openMacro(event.metric,zone)}>了解指标与观察点<Arrow/></button>}</div></Dialog>;
}
