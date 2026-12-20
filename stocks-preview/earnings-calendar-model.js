import {addDays,dateKey,weekDates} from './stock-data-helpers.js';

export const EARNINGS_CALENDAR_API_PATH='/api/market/earnings-calendar';
export const EARNINGS_SOURCE_URL='https://www.nasdaq.com/market-activity/earnings';
export const SESSION_LABELS={before:'盘前',after:'盘后',unknown:'时段待定'};
export function earningsUniverse(catalog){
  return new Set(catalog.sectors.flatMap(sector=>sector.primary_symbols));
}
export function filterCalendarEvents(events,{companies=[],sector='all',session='all',query='',nameFor=s=>s}={}){
  const bySymbol=new Map(companies.map(c=>[c.symbol,c]));
  const search=query.trim().toLowerCase();
  return events.filter(e=>{
    const company=bySymbol.get(e.symbol);
    return (session==='all'||e.session===session)&&
      (sector==='all'||company?.primary_sector_id===sector||company?.additional_sector_ids?.includes(sector))&&
      `${e.symbol} ${nameFor(e.symbol)} ${e.name||''}`.toLowerCase().includes(search);
  });
}
export function mergeCoverage(archive,incoming){
  const days=new Map(archive.map(day=>[day.date,day]));
  for(const day of incoming){
    const old=days.get(day.date);
    // A failed refresh must not erase a previously successful archive; an empty success must.
    days.set(day.date,!day.lastSuccessAt&&old?.lastSuccessAt?
      {...old,status:'stale',checkedAt:day.checkedAt,errorCode:day.errorCode}:day);
  }
  return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function initialCalendarDate(today){
  const weekday=new Date(`${today}T12:00:00Z`).getUTCDay();
  return weekday===6?addDays(today,2):weekday===0?addDays(today,1):today;
}
export function calendarEvents(coverage,official=[]){
  const events=new Map();
  for(const day of coverage){
    for(const event of day.events||[]){
      const key=`${event.symbol}:${event.date}`;
      events.set(key,{...event,checkedAt:day.lastSuccessAt||null,dataStatus:day.status});
    }
  }
  for(const event of official){
    const key=`${event.symbol}:${event.date}`,existing=events.get(key);
    // A confirmed call does not confirm the release date or the release session.
    if(event.eventType==='call'&&existing){
      events.set(key,{...existing,callAt:event.callAt,callConfirmation:'confirmed',callSource:event.url});
    }else{
      events.set(key,{...existing,...event,dataStatus:'official',session:event.eventType==='call'?'unknown':event.session});
    }
  }
  return [...events.values()];
}
export function periodHealth(coverage,days){
  const selected=days.map(day=>coverage.find(d=>d.date===day));
  const success=selected.filter(d=>d?.lastSuccessAt);
  return {missing:selected.filter(d=>!d?.lastSuccessAt).length,
    stale:selected.filter(d=>d?.lastSuccessAt&&d.status!=='available').length,
    oldest:success.map(d=>d.lastSuccessAt).sort()[0]||null};
}
export function emptyCalendarDayMessage(day,{hasUnfilteredEvents=false,loading=false,readError=false}={}){
  if(hasUnfilteredEvents)return '当前筛选无匹配公司';
  if(day?.lastSuccessAt){
    if(day.status==='available')return '来源日历暂无财报安排';
    return day.errorCode==='TimeoutError'?'旧快照未收录 · 来源超时':'旧快照未收录 · 待更新';
  }
  if(day?.errorCode==='TimeoutError')return '日程未取得 · 来源超时';
  if(day?.errorCode)return '日程未取得 · 采集失败';
  if(loading)return '正在读取日程…';
  return readError?'日程未取得 · 快照读取失败':'该日数据尚未取得';
}
export function rankCalendarEvents(events,tracked=new Set()){
  return [...events].sort((a,b)=>Number(tracked.has(b.symbol))-Number(tracked.has(a.symbol))||
    Number(b.confirmation==='confirmed')-Number(a.confirmation==='confirmed')||
    (b.marketCap||0)-(a.marketCap||0)||a.symbol.localeCompare(b.symbol));
}
export function posterDays(events,anchor,limit=8,tracked=new Set()){
  return weekDates(anchor).map(date=>{
    const all=rankCalendarEvents(events.filter(e=>e.date===date),tracked);
    return {date,events:all.slice(0,limit),total:all.length};
  });
}

export function earningsWeekSummary(snapshot,official,tracked,now=new Date()){
  const anchor=initialCalendarDate(dateKey(now));
  const week=weekDates(anchor);
  const days=snapshot?.schemaVersion===1&&Array.isArray(snapshot.coverage)?snapshot.coverage:[];
  const coverage=days.filter(day=>day&&week.includes(day.date)&&Array.isArray(day.events)).map(day=>{
    const fetchedAt=Date.parse(day.lastSuccessAt);
    if(!Number.isFinite(fetchedAt))return {...day,status:'unavailable',lastSuccessAt:null,events:[]};
    // Match the public calendar API's 36-hour snapshot freshness window.
    const age=Number(now)-fetchedAt;
    const status=day.status==='available'&&age>=-300_000&&age<=36*60*60*1000?'available':'stale';
    const events=day.events.filter(event=>typeof event?.symbol==='string'&&event.symbol&&event.date===day.date);
    return {...day,status,events};
  });
  const events=calendarEvents(coverage,official.filter(event=>week.includes(event.date)));
  return {
    days:posterDays(events,anchor,3,tracked).map(day=>({...day,coverage:coverage.find(row=>row.date===day.date)})),
    health:periodHealth(coverage,week),
  };
}
