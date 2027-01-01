import {addDays,dateKey,weekDates} from './stock-data-helpers.js';

export const EARNINGS_CALENDAR_API_PATH='/api/market/earnings-calendar';
export const EARNINGS_SOURCE_URL='https://www.nasdaq.com/market-activity/earnings';
export const SESSION_LABELS={before:'盘前',after:'盘后',unknown:'时段待定'};
export function earningsUniverse(catalog){
  return new Set(catalog.sectors.flatMap(sector=>sector.primary_symbols));
}
// The calendar is period-scoped. Offer a directory link only for one exact identity.
export function unmatchedCalendarCompany(query,companies,{loading,events}){
  const key=query.trim().toLowerCase();
  if(loading||!key)return null;
  const matches=companies.filter(company=>
    (key==='美光'&&company.symbol==='MU')||
    [company.symbol,company.name].some(value=>value?.toLowerCase()===key));
  // A substring in another company's name (e.g. Community) is not a MU schedule.
  if(matches.length!==1||events.some(event=>event.symbol===matches[0].symbol))return null;
  return matches[0];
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
export function calendarCoverageTime(day){
  return Date.parse(day?.isFallback?day.fallbackAsOf:day?.lastSuccessAt);
}
function directAvailable(day,now){
  const age=Number(now)-Date.parse(day?.lastSuccessAt);
  return day?.status==='available'&&age>=-300_000&&age<=36*60*60*1000;
}
// A fallback observation has its own timestamp. Preserve the actual primary
// provider's status and successful observation time even when its rows are absent.
export function mergeFallbackDay(prior,incoming,now=Date.now()){
  if(!prior)return incoming;
  if(prior.isFallback&&incoming.isFallback){
    const incomingAt=calendarCoverageTime(incoming),priorAt=calendarCoverageTime(prior);
    const newerCheck=Date.parse(incoming.checkedAt)>=Date.parse(prior.checkedAt)||!prior.checkedAt;
    return incomingAt>priorAt||(incomingAt===priorAt&&incoming.checkedAt&&newerCheck)?incoming:prior;
  }
  const backup=incoming.isFallback?incoming:prior;
  const primary=incoming.isFallback?prior:incoming;
  const primaryTime=Date.parse(primary.lastSuccessAt);
  const backupTime=calendarCoverageTime(backup);
  // An HTML seed can still be young even when the cloud endpoint failed.
  // Only a newer validated Nasdaq standby may supersede that bundled seed.
  const newerStandby=primary.isBundled&&backup.isStandby&&backupTime>primaryTime&&
    backupTime<=Number(now)+300_000&&Number(now)-backupTime<=36*60*60*1000;
  if(!Number.isFinite(backupTime)||(directAvailable(primary,now)&&!newerStandby)||primaryTime>=backupTime||
    (primary.events?.length&&!backup.events?.length))return primary;
  const archivedTime=Date.parse(backup.lastSuccessAt);
  const latestPrimary=Number.isFinite(primaryTime)&&(!Number.isFinite(archivedTime)||primaryTime>=archivedTime)?primary.lastSuccessAt:backup.lastSuccessAt;
  const newerCheck=Date.parse(primary.checkedAt)>=Date.parse(backup.checkedAt)||!backup.checkedAt;
  return {...backup,lastSuccessAt:latestPrimary||null,status:latestPrimary?'stale':'unavailable',
    checkedAt:newerCheck?primary.checkedAt:backup.checkedAt,errorCode:newerCheck?primary.errorCode:backup.errorCode};
}
export function mergeCoverage(archive,incoming,now=Date.now()){
  const days=new Map(archive.map(day=>[day.date,day]));
  for(const day of incoming){
    const old=days.get(day.date);
    // A failed refresh must not erase a previously successful archive; an empty success must.
    let merged=day;
    if(old?.isFallback||day.isFallback)merged=mergeFallbackDay(old,day,now);
    else if(old&&(!Number.isFinite(Date.parse(day.lastSuccessAt))||Date.parse(old.lastSuccessAt)>Date.parse(day.lastSuccessAt))){
      const later=Date.parse(day.checkedAt)>Date.parse(old.checkedAt||old.lastSuccessAt);
      if(old.lastSuccessAt)merged=later?{...old,status:'stale',checkedAt:day.checkedAt,errorCode:day.errorCode}:old;
      else if(Date.parse(old.checkedAt)>Date.parse(day.checkedAt))merged=old;
    }
    days.set(day.date,merged);
  }
  return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function applyCalendarBackup(coverage,backup,now=Date.now()){
  const marketDay=dateKey(now),first=addDays(marketDay,-14),last=addDays(marketDay,55);
  const supplemental=(backup?.coverage||[]).filter(day=>day.isFallback&&(!day.status||day.status==='available')&&Array.isArray(day.events)&&day.date>=first&&day.date<=last&&Number.isFinite(Date.parse(day.lastSuccessAt))&&Date.parse(day.lastSuccessAt)<=Number(now)+300_000)
    .map(day=>({...day,fallbackAsOf:day.lastSuccessAt,lastSuccessAt:null,status:'unavailable',checkedAt:null,fallbackNote:day.note,fallbackEvidenceUrl:day.evidenceUrl}));
  return supplemental.length?mergeCoverage(coverage,supplemental,now):coverage;
}
export function calendarBackupSources(coverage,days){
  const sources=new Map();
  for(const day of coverage){
    if(day.isFallback&&days.includes(day.date)&&day.provider&&day.sourceUrl)sources.set(day.sourceUrl,{provider:day.provider,url:day.sourceUrl});
  }
  return [...sources.values()];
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
      events.set(key,{...event,checkedAt:(day.isFallback?day.fallbackAsOf:day.lastSuccessAt)||null,dataStatus:day.status,isFallback:Boolean(day.isFallback)});
    }
  }
  for(const event of official){
    const key=`${event.symbol}:${event.date}`,existing=events.get(key);
    // A confirmed call does not confirm the release date or the release session.
    if(event.eventType==='call'&&existing){
      events.set(key,{...existing,callAt:event.callAt,callConfirmation:'confirmed',callSource:event.url});
    }else{
      events.set(key,{...existing,...event,dataStatus:'official',isFallback:false,session:event.eventType==='call'?'unknown':event.session});
    }
  }
  return [...events.values()];
}
export function periodHealth(coverage,days){
  const selected=days.map(day=>coverage.find(d=>d.date===day));
  const observations=selected.map(day=>day?.isFallback?day.fallbackAsOf:day?.lastSuccessAt).filter(Boolean);
  return {missing:selected.filter(d=>!d?.isFallback&&!d?.lastSuccessAt).length,
    stale:selected.filter(d=>!d?.isFallback&&d?.lastSuccessAt&&d.status!=='available').length,
    fallback:selected.filter(d=>d?.isFallback).length,
    bundled:selected.filter(d=>d?.isBundled&&!d.isFallback&&d.lastSuccessAt).length,
    oldest:observations.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]||null};
}
export function emptyCalendarDayMessage(day,{hasUnfilteredEvents=false,loading=false,readError=false}={}){
  if(hasUnfilteredEvents)return '当前筛选无匹配公司';
  if(day?.isFallback)return day.fallbackNote||'转引快照暂无安排';
  if(day?.lastSuccessAt){
    if(day.status==='available')return '来源日历暂无财报安排';
    return day.errorCode==='TimeoutError'?'旧快照未收录 · 来源超时':'旧快照未收录 · 待更新';
  }
  if(day?.marketHoliday)return `${day.marketHoliday} · 财报日程未确认`;
  if(day?.errorCode==='MissingCalendarRows')return 'Nasdaq 未提供名单 · 日程未确认';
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
    const fetchedAt=calendarCoverageTime(day);
    if(!Number.isFinite(fetchedAt))return {...day,status:'unavailable',lastSuccessAt:null,isFallback:false,events:[]};
    // Match the public calendar API's 36-hour snapshot freshness window.
    const age=Number(now)-fetchedAt;
    const status=day.isFallback?day.status:day.status==='available'&&age>=-300_000&&age<=36*60*60*1000?'available':'stale';
    const events=day.events.filter(event=>typeof event?.symbol==='string'&&event.symbol&&event.date===day.date);
    return {...day,status,events};
  });
  const events=calendarEvents(coverage,official.filter(event=>week.includes(event.date)));
  return {
    days:posterDays(events,anchor,3,tracked).map(day=>({...day,coverage:coverage.find(row=>row.date===day.date)})),
    health:periodHealth(coverage,week),
  };
}
