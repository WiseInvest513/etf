import {useState} from 'react';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Icon,Note,Segments,WorkspaceHeading} from './StockPrimitives.jsx';
import {NAMES} from './stock-content.js';
import {EVENTS,EXTRA_NAMES,CALENDAR_COVERAGE,OFFICIAL_EVENTS,MU_FINANCIALS,MARKET_NOTES,addDays,weekDates,monthDates,dateTime} from './stock-model.js';
import catalog from './taxonomy.json';
import EarningsCountdown from './EarningsCountdown.jsx';
import {useMarketDate} from './useCountdownClock.js';
const SESSION={before:'盘前',after:'盘后',unknown:'时段待定'};
const companyName=s=>NAMES[s]||EXTRA_NAMES[s]||s;
function EventButton({event,onOpen,small=false}){return <button className={`sp-calendar-company ${small?'is-small':''}`} onClick={()=>onOpen(event.symbol,'earnings',event)} title={`${event.symbol} · ${companyName(event.symbol)} · ${event.confirmation==='confirmed'?'官方确认':'日历估计'}`}><CompanyMark symbol={event.symbol}/><span><b>{event.symbol}</b><small>{companyName(event.symbol)}</small></span><i className={event.confirmation==='confirmed'?'is-confirmed':''} aria-label={event.confirmation==='confirmed'?'官方确认':'日历估计'}/></button>;}
export default function EarningsWorkspace({openCompany}){
 const today=useMarketDate();
 const [mode,setMode]=useState('周历'),[anchor,setAnchor]=useState(today),[query,setQuery]=useState(''),[session,setSession]=useState('all'),[focus,setFocus]=useState(false),[timezone,setTimezone]=useState('Asia/Shanghai');
 const openEvent=(symbol,tab,event)=>openCompany(symbol,tab,event?{...event,displayTimezone:timezone}:event);
 const tracked=new Set(catalog.companies.filter(x=>x.observation_status==='重点').map(x=>x.symbol));
 // The selected universe is explicit; a partial calendar is never a market-wide count.
 const selected=EVENTS.filter(e=>(session==='all'||e.session===session)&&(!focus||tracked.has(e.symbol)||['NVDA','MU','MSFT','AVGO','DELL'].includes(e.symbol))&&`${e.symbol} ${companyName(e.symbol)} ${e.name||''}`.toLowerCase().includes(query.trim().toLowerCase()));
 const days=mode==='月历'?monthDates(anchor):weekDates(anchor);
 const move=amount=>setAnchor(mode==='月历'?new Date(Date.UTC(Number(anchor.slice(0,4)),Number(anchor.slice(5,7))-1+amount,15)).toISOString().slice(0,10):addDays(anchor,7*amount));
 const labels=['周一','周二','周三','周四','周五','周六','周日'];
 const dayStatus=day=>CALENDAR_COVERAGE.some(x=>x.date===day&&x.status==='available')?'本次快照未收录匹配公司':'尚未收录该日数据';
 return <>
  <WorkspaceHeading title="财报日历" description="发布安排 · 业绩结果 · 基金持仓关联" action={<a className="wt-text-button" href="/learn">财报学习<Arrow/></a>}/>
  <div className="sp-calendar-controls">
   <div className="sp-calendar-period"><div className="sp-period-buttons"><button className="wt-button sp-prev" aria-label="上一期" onClick={()=>move(-1)}><Arrow/></button><button className="wt-button" onClick={()=>setAnchor(today)}>本周</button><button className="wt-button" aria-label="下一期" onClick={()=>move(1)}><Arrow/></button></div><strong>{mode==='结果'?'已核验财报':mode==='月历'?`${anchor.slice(0,4)} 年 ${Number(anchor.slice(5,7))} 月`:`${days[0].slice(5).replace('-','月')}日 — ${days.at(-1).slice(5).replace('-','月')}日`}</strong><span>美东日期</span><Segments items={['周历','月历','结果']} label="财报展示方式" value={mode} onChange={setMode}/></div>
   <div className="sp-list-toolbar"><label className="sp-list-search"><Icon type="search"/><input aria-label="搜索财报公司" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索公司名称或代码，如 MU、英伟达"/></label><select aria-label="财报时段" value={session} onChange={e=>setSession(e.target.value)}><option value="all">全部时段</option><option value="before">盘前</option><option value="after">盘后</option><option value="unknown">时段待定</option></select><button className="wt-button" aria-pressed={focus} onClick={()=>setFocus(!focus)}>只看重点</button><select aria-label="详情时区" value={timezone} onChange={e=>setTimezone(e.target.value)}><option value="Asia/Shanghai">详情：北京时间</option><option value="America/New_York">详情：美东时间</option></select></div>
  </div>
  {mode==='结果'?<Panel className="sp-table-panel sp-data-panel"><div className="sp-table-scroll"><table className="sp-table"><thead><tr><th>公司 / 财务季度</th><th>营收</th><th>稀释 EPS</th><th>市场预期差</th><th>财报后表现</th><th>详情</th></tr></thead><tbody>{(!query||`MU 美光科技`.toLowerCase().includes(query.toLowerCase()))&&<tr><td><button className="sp-result-company" onClick={()=>openCompany('MU','earnings')}><CompanyMark symbol="MU"/><span><b>MU 美光科技</b><small>{MU_FINANCIALS.period} · {MU_FINANCIALS.released}</small></span></button></td><td>$54.229B</td><td>$32.87 <small>GAAP</small></td><td>—<small>同口径预期待接入</small></td><td>—<small>事件窗口行情待接入</small></td><td><button className="wt-text-button" onClick={()=>openCompany('MU','earnings')}>财报拆解<Arrow/></button></td></tr>}</tbody></table></div><Note>仅展示已核验财报。日常股价涨跌与财报发布后的价格反应分开；历史预期口径缺失时，不计算超预期幅度。</Note></Panel>:
   <div className={`sp-calendar-board ${mode==='月历'?'is-month':'is-week'}`}>
    {mode==='月历'&&labels.map(label=><div className="sp-weekday-label" key={label}>{label}</div>)}
    {days.map((day,i)=>{const events=selected.filter(e=>e.date===day),isToday=day===today;return <section className={`sp-calendar-day ${isToday?'is-today':''} ${mode==='月历'&&day.slice(0,7)!==anchor.slice(0,7)?'is-other-month':''}`} key={day}>
     <header><b>{mode==='月历'?Number(day.slice(8)):`${labels[i]} ${day.slice(5).replace('-','/')}`}</b>{isToday&&<span>今日</span>}<small>{events.length?`${events.length} 家`:''}</small></header>
     {mode==='周历'?['before','after','unknown'].map(s=>{const rows=events.filter(e=>e.session===s);return <div className={`sp-session-group is-${s}`} key={s}><div className="sp-session-label"><Icon type={s==='before'?'sun':s==='after'?'moon':'calendar'}/><span>{SESSION[s]}</span><small>{rows.length||'—'}</small></div>{rows.map(e=><EventButton key={e.symbol+e.date} event={e} onOpen={openEvent}/>)}{!rows.length&&<div className="sp-calendar-quiet">未收录</div>}</div>}):<div className="sp-month-events">{events.slice(0,4).map(e=><EventButton small key={e.symbol} event={e} onOpen={openEvent}/>)}{events.length>4&&<button className="wt-text-button" onClick={()=>{setAnchor(day);setMode('周历');}}>查看其余 {events.length-4} 家<Arrow/></button>}{!events.length&&<span className="sp-calendar-quiet">未收录</span>}</div>}
     {MARKET_NOTES[day]&&<div className="sp-market-note"><Icon type="calendar"/><b>{MARKET_NOTES[day].title}</b><p>{MARKET_NOTES[day].text}</p></div>}
     {mode==='周历'&&!events.length&&<p className="sp-calendar-day-note">{dayStatus(day)}</p>}
    </section>;})}
   </div>}
  {mode!=='结果'&&!selected.some(e=>days.includes(e.date))&&<p className="sp-note">所选期间没有已收录的匹配公司。可以清除搜索、切换时段或浏览其他日期。</p>}
  <div className="sp-calendar-legend"><span><i className="is-confirmed"/>官方确认</span><span><i/>日历估计，可能调整</span><span>当前仅覆盖关注公司 · 非全市场日历</span></div>
  <Panel title="接下来重点跟踪" tone="purple"><div className="sp-upcoming-events">{OFFICIAL_EVENTS.map(e=><button key={e.symbol} onClick={()=>openEvent(e.symbol,'earnings',{...e,eventType:'call'})}><CompanyMark symbol={e.symbol}/><span><b>{e.symbol} {companyName(e.symbol)}</b><small>{dateTime(e.callAt,timezone)} {timezone==='Asia/Shanghai'?'北京':'美东'} · 电话会议 · 官方确认</small><EarningsCountdown event={{...e,eventType:'call'}} showTarget/></span><Arrow/></button>)}</div></Panel>
  <details className="sp-list-notes"><summary>日期、数据覆盖与财报口径</summary><p>周历、月历按美东自然日排列。盘前、盘后是市场时段，不能当作精确发布时间；电话会议另记时间。Nasdaq 日程按估计处理，官方确认优先。当前为手动采集快照，尚未接入自动刷新；未收录不代表当天没有财报。</p><p>已核验：美光电话会议为美东 12 月 17 日 16:30，北京 12 月 18 日 05:30；博通为美东 12 月 9 日 17:00，北京 12 月 10 日 06:00。电话会议时间与财报发布时刻分开。</p><a href="https://www.nyse.com/trade/hours-calendars" target="_blank" rel="noreferrer">休市与提前收市：NYSE 官方日历<Arrow external/></a></details>
 </>;
}
