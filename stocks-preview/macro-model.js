export function macroPeriod(day,frequency='Monthly'){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day||''))return '参考期待确认';
 return frequency==='Quarterly'?day.slice(0,4)+' Q'+(Math.floor((Number(day.slice(5,7))-1)/3)+1):frequency==='Monthly'?day.slice(0,7):day;
}
export const WEEK_OFFSETS={'上周':-1,'本周':0,'下周':1,'下下周':2};
export function macroDay(now,zone='Asia/Shanghai'){
 return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
}
function add(day,count){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+count);return d.toISOString().slice(0,10);}
export function macroWeek(now,offset=0,zone='Asia/Shanghai'){
 const today=macroDay(now,zone),day=new Date(today+'T12:00:00Z').getUTCDay();
 const from=add(today,-((day+6)%7)+offset*7);
 return {from,to:add(from,6)};
}
export function defaultMacroWeek(now,zone){
 const weekday=new Date(macroDay(now,zone)+'T12:00:00Z').getUTCDay();
 return weekday===0||weekday===6?'下周':'本周';
}
export function releaseDay(item,zone='Asia/Shanghai'){return item.at?macroDay(item.at,zone):item.date;}
export function macroClock(value,zone='Asia/Shanghai'){
 return new Intl.DateTimeFormat('zh-CN',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
}
export function macroTimestamp(value,zone='Asia/Shanghai'){
 if(!value||!Number.isFinite(Date.parse(value)))return '时间待核实';
 return `${macroDay(value,zone)} ${macroClock(value,zone)} ${zone==='America/New_York'?'美东':'北京'}`;
}
export function macroReleaseTime(item,zone){
 if(item.at)return macroTimestamp(item.at,zone);
 if(!item.date)return '发布日期待核实';
 const range=item.endDate&&item.endDate!==item.date?`${item.date} 至 ${item.endDate}`:item.date;
 return `${range} 美东 · 时刻待定`;
}
export function filterMacroReleases(items,{now=Date.now(),offset=0,zone='Asia/Shanghai',group='全部',priority='全部优先级'}={}){
 const {from,to}=macroWeek(now,offset,zone);
 return items.map(item=>({item,day:releaseDay(item,zone)}))
  .filter(({item,day})=>day>=from&&day<=to&&(group==='全部'||item.category===group)&&(priority==='全部优先级'||item.priority<=Number(priority)))
  .sort((a,b)=>a.day.localeCompare(b.day)||Number(!a.item.at)-Number(!b.item.at)
   ||(a.item.at||'').localeCompare(b.item.at||'')||a.item.priority-b.item.priority||a.item.title.localeCompare(b.item.title))
  .map(({item})=>item);
}
export const SURPRISE_LABELS={above:'高于预期',below:'低于预期',inline:'符合预期'};
export function releaseStatus(item,now){
 if(item.basis_status==='ambiguous')return '口径待核对';
 if(item.actual)return '已公布';
 const passed=item.at?Date.parse(item.at)<=now:(item.endDate||item.date)<macroDay(now,'America/New_York');
 if(passed)return item.text_event?'查看原文':'待补结果';
 return '待公布';
}
export function macroValue(point,unit='%'){
 if(!Number.isFinite(point?.value))return '—';
 const n=value=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:unit==='人'?0:2}).format(value);
 if(Number.isFinite(point.upper))return n(point.value)+'–'+n(point.upper)+'%';
 return n(point.value)+unit;
}
export function nextMacroEvent(events,key,now=Date.now()){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
 return [...(events||[])].filter(e=>e.metric===key&&(e.at?Date.parse(e.at)>now:(e.endDate||e.date)>=today)).sort((a,b)=>a.date.localeCompare(b.date))[0]||null;
}
export function combineMacroEvents(base,incoming){
 const identity=e=>[e.metric||e.kind,e.date,e.symbol||'',e.subtype||''].join(':');
 const merged=new Map(base.map(e=>[identity(e),e]));
 for(const e of incoming||[])merged.set(identity(e),e);
 return [...merged.values()];
}
