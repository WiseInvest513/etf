import {dateTime,dateKey,finite} from './stock-data-helpers.js';
export function mergeEarningsEvents(rows){
 const dedup=new Map();
 for(const row of rows){const key=`${row.symbol}:${row.date}`;const existing=dedup.get(key);if(!existing||row.confirmation==='confirmed')dedup.set(key,row);}
 return [...dedup.values()].flatMap(e=>{
  const base={...e,kind:'earnings',symbols:[e.symbol],original:e};
  const release={...base,id:`earnings-${e.symbol}-${e.date}`,title:`${e.symbol} 财报发布`,at:e.releaseAt||null,subtype:'release'};
  const call={...base,id:`call-${e.symbol}-${e.date}`,title:`${e.symbol} 财报电话会议`,at:e.callAt,subtype:'call',confirmation:e.callConfirmation||e.confirmation,url:e.callSource||e.url};
  return e.eventType==='call'?[call]:e.callAt?[release,call]:[release];
 });
}
export function eventDate(e,zone='America/New_York'){return e.at?dateKey(e.at,zone):e.date;}
export function eventTime(e,zone='Asia/Shanghai'){
 if(e.at)return `${dateTime(e.at,zone)} ${zone==='Asia/Shanghai'?'北京':'美东'}`;
 if(e.endDate)return `${e.date.slice(5)} — ${e.endDate.slice(5)} 美东 · 时刻待定`;
 const session={before:'盘前',after:'盘后'}[e.session];
 return `${e.date.slice(5)} 美东 · ${session||'时刻待定'}`;
}
export function filterEvents(events,{from,to,kind='all',query='',confirmed=false}={}){
 const term=query.trim().toLowerCase();
 return events.filter(e=>(!from||(e.endDate||e.date)>=from)&&(!to||e.date<=to)&&(kind==='all'||e.kind===kind)&&(!confirmed||e.confirmation==='confirmed')&&`${e.title} ${e.source} ${(e.symbols||[]).join(' ')} ${e.searchText||''}`.toLowerCase().includes(term))
 .sort((a,b)=>a.date.localeCompare(b.date)||(a.at||`${a.date}T99`).localeCompare(b.at||`${b.date}T99`)||a.title.localeCompare(b.title));
}
export function quoteBreadth(quotes){
 const valid=quotes.filter(q=>q.session==='regular'&&finite(q.changePct)&&dateKey(q.asOf));
 const date=valid.map(q=>dateKey(q.asOf)).sort().at(-1)||null;
 const rows=valid.filter(q=>dateKey(q.asOf)===date),values=rows.map(q=>q.changePct).sort((a,b)=>a-b),mid=Math.floor(values.length/2);
 return {date,total:quotes.length,count:rows.length,up:values.filter(v=>v>0).length,down:values.filter(v=>v<0).length,flat:values.filter(v=>v===0).length,median:values.length?(values.length%2?values[mid]:(values[mid-1]+values[mid])/2):null};
}
