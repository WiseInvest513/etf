export function finite(value){return typeof value==='number'&&Number.isFinite(value);}
export function pct(value){return finite(value)?`${value>0?'+':''}${value.toFixed(2)}%`:'—';}
export function money(value,currency='USD'){return finite(value)?new Intl.NumberFormat('en-US',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value):'—';}
export function dateKey(value,zone='America/New_York'){if(!value)return null;const d=new Date(value);if(!Number.isFinite(d.getTime()))return null;return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}
export function nextEarningsEvent(events,symbol,from){return events.filter(e=>e.symbol===symbol&&e.date>=from&&!['cancelled','published','completed'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date)||Number(b.confirmation==='confirmed')-Number(a.confirmation==='confirmed'))[0];}
export function dateTime(value,zone='Asia/Shanghai'){if(!value)return '时间待核实';return new Intl.DateTimeFormat('zh-CN',{timeZone:zone,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));}
export function addDays(iso,amount){const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10);}
export function weekDates(iso){const day=new Date(iso+'T12:00:00Z').getUTCDay();const monday=addDays(iso,-((day+6)%7));return Array.from({length:5},(_,i)=>addDays(monday,i));}
export function monthDates(iso){const start=iso.slice(0,7)+'-01',d=new Date(start+'T12:00:00Z');const leading=(d.getUTCDay()+6)%7;const count=new Date(d.getUTCFullYear(),d.getUTCMonth()+1,0).getDate();return Array.from({length:Math.ceil((leading+count)/7)*7},(_,i)=>addDays(start,i-leading));}
export function sectorChange(symbols,quotes){
 const rows=symbols.map(s=>quotes[s]).filter(q=>q?.session==='regular'&&finite(q.changePct)&&q.asOf);
 const dates=rows.map(q=>dateKey(q.asOf)).filter(Boolean).sort();const date=dates.at(-1);
 const same=rows.filter(q=>dateKey(q.asOf)===date);
 return {value:same.length?same.reduce((s,q)=>s+q.changePct,0)/same.length:null,count:same.length,total:symbols.length,date};
}
export function relatedHoldings(funds,symbol){return (funds||[]).flatMap(f=>{const h=(f.holdings||[]).find(x=>x.symbol===symbol);return h&&finite(h.weight)?[{code:f.code,name:f.name,weight:h.weight,reportDate:f.holdings_date||null,source:f.holdings_source||null,master:f.master_code}]:[];}).sort((a,b)=>b.weight-a.weight);}
