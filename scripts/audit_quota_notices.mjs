// Offline cross-check. No fetch, writes, or promotion of candidates to approved evidence.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { seenOn } from '../src/data/subscription-history.js';
import { chinaDay } from '../src/tools/quota-history.js';
import { reviewQuotaChange } from '../src/tools/quota-trend.js';

const day = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const list = v => Array.isArray(v)?v:[];

function localFile(folder,name) {
  try { return readFileSync(join(folder,name),'utf8'); }
  catch (error) { if(error.code==='ENOENT')return ''; throw error; }
}

// Lookups are discovery hints only. A numbered text export is meaningful
// exclusively in the order in nids.json, never by position in another index.
export function localCandidates(folder) {
  const index = name => list(JSON.parse(localFile(folder,name)||'[]'));
  const ids=index('nids.json'), listItems=index('ll.json');
  const cache=new Map();
  return (code,date)=>{
    if(!/^\d{6}$/.test(code)||!day(date))return [];
    if(!cache.has(code)){
      const lookup=JSON.parse(localFile(folder,'lookup-'+code)||'{}');
      const records=list(lookup?.Data).filter(r=>r?.FUNDCODE===code)
        .map(r=>({id:r.ID,d:r.PUBLISHDATEDesc,t:r.TITLE}));
      const found=new Map(), conflicts=new Set();
      for(const item of [...records,...[...ids,...listItems].filter(r=>list(r?.codes).includes(code))]){
        if(!/^AN\d{18}$/.test(item.id)||!day(item.d))continue;
        if(found.has(item.id)&&found.get(item.id).published!==item.d)conflicts.add(item.id);
        const matches=ids.flatMap((entry,i)=>entry?.id===item.id&&entry.d===item.d&&list(entry.codes).includes(code)?[i]:[]);
        const pdf=matches.length===1?matches[0]+'.pdf.txt':null;
        const text=pdf?localFile(folder,pdf):'';
        const title=String(item.t||found.get(item.id)?.title||'').slice(0,180);
        if(!/申购|限额|境外.*节假|非港股通/.test(title+text))continue;
        found.set(item.id,{id:item.id,published:item.d,title,text,pdf:text?pdf:null});
      }
      for(const id of conflicts)found.delete(id);
      cache.set(code,[...found.values()]);
    }
    const [year,m,d]=date.split('-');
    const marker=new RegExp(year+'年0?'+Number(m)+'月0?'+Number(d)+'日');
    return cache.get(code).filter(r=>r.published<=date &&
      (Date.parse(date)-Date.parse(r.published)<=14*86400000||marker.test((r.title+r.text).replace(/\s/g,''))))
      .sort((a,b)=>b.published.localeCompare(a.published))
      .map(({id,published,title,pdf})=>({id,published,title,pdf}));
  };
}

export function auditQuota(archive,{today=chinaDay(),candidates}={}) {
  if(!day(archive?.as_of)||archive.as_of>today||!Array.isArray(archive?.events)||
      archive.status==='error'||!archive.data)return {status:'unavailable',items:[]};
  const counts={first:0,changes:0,reviewed:0,pending:0,dateOnly:0,gap:0,unknownEffective:0,
    early:0,late:0,futureEffective:0,issuerDifference:0};
  const items=[];
  for(const event of archive.events){
    if(event?.kind==='recorded'){counts.first++;continue;}
    const {code,date,kind}=event||{};
    const saved=archive.data[code];
    const points=saved?.code===code?saved.data:[];
    const {notice,reason,gap}=reviewQuotaChange(event,points,archive.as_of,archive.events);
    const issues=[];
    const flag=key=>{issues.push(key);counts[key]++;};
    counts.changes++;
    if(!day(date)||seenOn(points,date).includes('原档仅到日'))flag('dateOnly');
    if(gap)flag('gap');
    if(notice){
      counts.reviewed++;
      if(!notice.effective)flag('unknownEffective');
      else {
        if(notice.effective>date)flag('early');
        if(notice.effective<date)flag('late');
        if(notice.effective>today)flag('futureEffective');
      }
      if(notice.issuerAgency!=null&&notice.issuerAgency!==notice.agencyAfter)flag('issuerDifference');
    } else {
      counts.pending++;
      issues.push(reason);
    }
    const item={code,date,kind,reviewed:Boolean(notice),issues};
    if(notice)Object.assign(item,{published:notice.published,effective:notice.effective,
      agency:notice.agencyAfter,issuerAgency:notice.issuerAgency,issuerDirect:notice.issuerDirect,href:notice.href});
    else if(candidates&&reason==='unreviewed')item.candidates=candidates(code,date);
    items.push(item);
  }
  return {status:'checked',asOf:archive.as_of,counts,items};
}

export function quotaAuditSummary(archive,today) {
  const {counts:c,items}=auditQuota(archive,{today});
  if(!c)return '[额度核查] 本次快照不可用，未判断变化或公告覆盖。';
  const pending=items.filter(r=>!r.reviewed).map(r=>r.code+'@'+r.date+' '+r.issues.join('/'));
  return '[额度核查] 首次记录 '+c.first+' 条，变动 '+c.changes+' 条，已审映射 '+c.reviewed+' 条，未匹配 '+c.pending+' 条。'
    +'仅到日 '+c.dateOnly+' 条，缺档 '+c.gap+' 条，生效日未定 '+c.unknownEffective+' 条，早于生效 '+c.early
    +' 条，晚于生效 '+c.late+' 条，未来生效 '+c.futureEffective+' 条，发行方与代销差异 '+c.issuerDifference+' 条。'
    +(pending.length?' 待查 '+pending.join('、'):'');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values:args}=parseArgs({options:{history:{type:'string'},candidates:{type:'string'},
    'only-new':{type:'boolean'},'with-candidates':{type:'boolean'}}});
  if(!args.history||(args['with-candidates']&&!args.candidates))
    throw Error('node scripts/audit_quota_notices.mjs --history history.json [--only-new] [--candidates folder [--with-candidates]]');
  const archive=JSON.parse(readFileSync(args.history,'utf8'));
  const report=auditQuota(archive,{candidates:args.candidates?localCandidates(args.candidates):null});
  if(args['only-new'])report.items=report.items.filter(r=>r.issues.includes('unreviewed'));
  if(args['with-candidates'])report.items=report.items.filter(r=>r.candidates?.length);
  console.log(JSON.stringify(report,null,2));
  if(report.status==='unavailable')process.exitCode=1;
}
