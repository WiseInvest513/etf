import archive from '../../api/data/etf-close-history.json' with {type:'json'};
import { closingHistory } from './premium-insights.js';

const basis='same_day_close_vs_same_day_nav';
const providers={
  'eastmoney_nav+sina_close':'新浪财经',
  'eastmoney_nav+eastmoney_close':'东方财富',
};
const stored={source:'lkg',status:'stale'};

function checked(points,code,today,meta) {
  if (!Array.isArray(points)) return null;
  const byDay=new Map();
  for(const p of points) {
    const day=p?.full_date;
    if (p?.basis!==basis || !Object.hasOwn(providers,p.source) || (p.code!=null && p.code!==code)
      || (p.nav_date!=null && p.nav_date!==day) || (p.quote_date!=null && p.quote_date!==day)
      || typeof day!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day))
      || new Date(day).toISOString().slice(0,10)!==day || day>today || ![1,2,3,4,5].includes(new Date(day).getUTCDay())
      || ![p.market_price,p.nav,p.premium].every(Number.isFinite) || p.market_price<=0 || p.nav<=0
      || Math.abs((p.market_price-p.nav)/p.nav*100-p.premium)>0.005000001) continue;
    const prev=byDay.get(day);
    if (byDay.has(day) && (prev?.market_price!==p.market_price || prev?.nav!==p.nav || prev?.premium!==p.premium)) {
      byDay.set(day,null);
    } else byDay.set(day,p);
  }
  const selected=[...byDay.values()].filter(Boolean).sort((a,b)=>a.full_date.localeCompare(b.full_date)).slice(-90);
  const stats=closingHistory(selected,meta);
  if (!stats.latest) return null;
  const rows=selected.map(p=>({...p,date:p.full_date,label:p.full_date.slice(5)}));
  return {...stats,rows,provider:[...new Set(rows.map(p=>providers[p.source]))].join('、')};
}

// Rolling archives may have only a short tail. Only join complete rows if the
// tail contains the old endpoint and all overlapping observations agree.
function extendArchive(base,update,raw,code,today,meta) {
  if(update.rows.length>=90) return update;
  const old=new Map(base.rows.map(r=>[r.date,r]));
  const anchor=base.rows.at(-1);
  if(update.latest.date===anchor.date && raw.length===update.rows.length && update.rows.length<base.rows.length
    && update.rows.every(r=>{
      const prev=old.get(r.date);
      return prev && prev.source===r.source && prev.market_price===r.market_price
        && prev.nav===r.nav && prev.premium===r.premium;
    })) return base;
  const overlap=update.rows.filter(r=>r.date<=anchor.date);
  const suffix=base.rows.slice(-overlap.length);
  if(!overlap.length || overlap.some((r,i)=>r.date!==suffix[i]?.date)) return update;
  // A row discarded by validation or duplicate conflict is not evidence for a merge.
  if(raw.length!==update.rows.length || update.rows.some(r=>{
    if(r.source!==anchor.source) return true;
    const prev=old.get(r.date);
    return prev && (prev.source!==r.source || prev.market_price!==r.market_price
      || prev.nav!==r.nav || prev.premium!==r.premium);
  })) return update;
  const appended=update.rows.filter(r=>r.date>anchor.date);
  const combined=checked([...base.rows,...appended],code,today,meta);
  return {...combined,extended:true};
}
export function closeArchive(code,today,points,meta=stored) {
  const saved=(archive[code]||[]).map(([full_date,market_price,nav,premium])=>({
    full_date,market_price,nav,premium,basis,source:'eastmoney_nav+sina_close',
  }));
  const base=checked(saved,code,today,stored);
  const update=checked(points,code,today,meta);
  if (!base) return update;
  if (!update || update.latest.date<base.latest.date) return base;
  return extendArchive(base,update,points,code,today,meta);
}

export function describeWindow(s) {
  return '近 '+s.window+' 个交易日 · '+s.start+' 起 · '+s.count+' 个有效样本'+(s.mean===null
    ? '，不足 '+s.minPoints+' 个，暂不计算均值与分位。'
    : ' · 均值 '+s.mean.toFixed(2)+'% · 第 '+s.percentile+' 百分位 · 区间 '+s.min.toFixed(2)+'% 至 '+s.max.toFixed(2)+'%');
}

export function closeMethod(provider,count=90) {
  return (count<90?'仅列可核实的 '+count+' 个同日样本。':'')+provider+'收盘价与天天基金同日单位净值配对，折溢价率 =（收盘价 ÷ 净值 − 1）× 100%。按有效交易日计算，缺失不补。分位为不高于末日数值的样本占比，含末日。跨日估算不参与。';
}

// Shared by the existing ranking and index charts. The bundle is lazy and cold
// caches use exactly the same archived rows as the individual product page.
export function rankedHistory(code,today,payload) {
  const data=Array.isArray(payload?.data)?payload.data:[];
  const meta={status:payload?.status || (data.length?'fresh':'empty'),source:payload?.source};
  const model=closeArchive(code,today,data,meta);
  if(!model) return {rows:[],meta:{status:payload?'empty':'error',source:null,asOf:null}};
  const {rows,latest,stale,provider}=model;
  return {rows,meta:{source:stale?'lkg':meta.source,status:stale?'stale':'fresh',asOf:latest.date,provider}};
}
