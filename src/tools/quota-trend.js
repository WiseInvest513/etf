import notices from './quota-notices.json' with {type:'json'};
import { seenOn } from '../data/subscription-history.js';
import { chinaDay, matchesProduct } from './quota-history.js';

const dayMs = 86400000;
function weekday(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value);
  return d.getUTCDay()>0 && d.getUTCDay()<6 && d.toISOString().slice(0,10)===value;
}

function direction(before, after) {
  if (before.status===after.status) {
    if (before.status!=='limited' || before.daily_limit_cny===after.daily_limit_cny) return null;
    return before.daily_limit_cny<after.daily_limit_cny?'raise':'lower';
  }
  if (before.status==='suspended') return 'resume';
  return after.status==='suspended'?'pause':'limit_change';
}

// Count only consecutive, independently stored observations. Absence of an event
// alone cannot distinguish an unchanged amount from an incomplete archive.
export function quotaTrend(history, identities, {index='all',search='',period=0,filter='all',today}) {
  if (!weekday(history?.as_of) || history.as_of>today) return [];
  const end = Date.parse(history.as_of);
  const start = period ? end - (period-1)*dayMs : Object.values(history.data||{}).reduce((first,row)=>
    (Array.isArray(row?.data)?row.data:[]).reduce((earliest,p)=>
      p?.channel==='agency' && weekday(p.date) && p.date>='2000-01-01'
        ? Math.min(earliest,Date.parse(p.date)) : earliest,first),end);
  const series = new Map();
  for (let t=start;t<=end;t+=dayMs) {
    const date=new Date(t).toISOString().slice(0,10);
    if (weekday(date)) series.set(date,{date, compared:0, count:null});
  }
  for (const [code, archive] of Object.entries(history.data||{})) {
    const row=identities.get(code);
    if (row?.product_type!=='fund' || !matchesProduct(row,index,search) || !Array.isArray(archive?.data)) continue;
    if (archive.code && archive.code!==code) continue;
    const days = new Map();
    for (const p of archive.data) {
      if (p?.channel!=='agency' || !weekday(p.date)) continue;
      const valid = p.source && ['limited','open','suspended'].includes(p.status)
        && (p.status!=='limited'||(Number.isFinite(p.daily_limit_cny)&&p.daily_limit_cny>0));
      days.set(p.date,!days.has(p.date)&&valid?p:null);
    }
    for (const item of series.values()) {
      const at=new Date(item.date);
      const prior=new Date(at.valueOf()-(at.getUTCDay()===1?3:1)*dayMs).toISOString().slice(0,10);
      const a=days.get(prior), b=days.get(item.date);
      if (!a || !b || a.source!==b.source) continue;
      const kind=direction(a,b);
      item.compared++;
      item.count=(item.count??0)+(kind && (filter==='all'||kind===filter)?1:0);
    }
  }
  return [...series.values()];
}

// A verified issuer document is scoped to a share class and a particular transition.
// Never use its publication date as the date the distributor changed its display.
export function verifiedNotice(code,date,kind) {
  const hits=notices.filter(n=>n.code===code && n.observed===date && n.kind===kind);
  if(hits.length!==1) return null;
  const notice=hits[0];
  const validDay=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
    && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!validDay(notice.published) || !weekday(date) || (notice.effective!=null && !validDay(notice.effective))) return null;
  try {
    const pdf=value=>{
      const url=new URL(value);
      if(url.protocol!=='https:' || url.username || url.password || url.port
        || !['pdf.dfcfw.com','www.chinaamc.com'].includes(url.hostname) || !url.pathname.endsWith('.pdf')) return null;
      return url.href;
    };
    const href=pdf(notice.url);
    const limitUrl=notice.limitUrl?pdf(notice.limitUrl):null;
    return href ? {...notice,href,limitUrl,label:notice.issuer+'公告原文'} : null;
  } catch {
    return null;
  }
}

export function noticeSummary(notice,points,day) {
  const timing='代销 · 本站首次观察 '+seenOn(points,day);
  return timing+(notice
    ? ' · 公告日 '+notice.published+' · 生效日 '+(notice.effective||'待核实')+(notice.effective && day!==notice.effective?'（与平台记录日不同）':'')+' · '+notice.channel+'。'+notice.terms
    : ' · 公告及生效日待核实。');
}

// An issuer link is editorial evidence for one particular agency transition,
// not for every later correction with the same code, date and event name.
function observedValue(status,text,cny) {
  if(status==='suspended'||status==='open')return status;
  if(status!=='limited')return null;
  const parts=typeof text==='string' && text.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(万?)元$/);
  const amount=parts?Number(parts[1])*(parts[2]?10000:1):cny;
  if(text!=null&&!parts)return null;
  return Number.isFinite(amount)&&amount>0&&(cny==null||cny===amount)?amount:null;
}

export function reviewQuotaChange(event,points,asOf=chinaDay(),events=[]) {
  const {code,date,kind,channel}=event||{};
  const miss=reason=>({notice:null,reason});
  if(kind==='recorded')return miss('first');
  if(channel!=='agency')return miss('channel');
  if(!/^\d{6}$/.test(code)||!weekday(date)||date>asOf)return miss('identity_or_date');
  if(!Array.isArray(events)||events.filter(e=>e?.channel==='agency'&&e.date===date&&(!e.code||e.code===code)).length>1)return miss('duplicate');
  const notice=verifiedNotice(code,date,kind);
  if(!notice)return miss('unreviewed');
  if(notice.published>asOf)return miss('publication');
  const rows=(Array.isArray(points)?points:[]).filter(p=>p?.channel==='agency'&&weekday(p.date)&&p.date<=date)
    .sort((a,b)=>b.date.localeCompare(a.date));
  const [after,before,earlier]=rows;
  if(!before||after.date!==date||before.date===date||earlier?.date===before.date||
     [before,after].some(p=>p.source!=='eastmoney_basic'||(p.code&&p.code!==code)))return miss('observations');
  const prior=observedValue(event.from_status,event.from_daily_limit,event.from_daily_limit_cny);
  const current=observedValue(event.status,event.daily_limit,event.daily_limit_cny);
  if(prior==null||current==null||prior===current||prior!==notice.agencyBefore||current!==notice.agencyAfter||
     prior!==observedValue(before.status,before.daily_limit,before.daily_limit_cny)||
     current!==observedValue(after.status,after.daily_limit,after.daily_limit_cny))return miss('transition');
  const gap=Date.parse(date)-Date.parse(before.date)>(new Date(date).getUTCDay()===1?3:1)*dayMs;
  return {notice,gap};
}
