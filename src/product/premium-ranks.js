import { etfPremiumView } from '../data/model.js';
import { isCoreIndexProduct } from '../tools/tool-public-data.js';

function day(stamp) {
  const date = String(stamp || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) return null;
  return new Date(date).toISOString().slice(0,10) === date ? date : null;
}

// Keep the same basis and observation dates as each displayed table value.
export function premiumRanks(rows, historical = false) {
  const groups = new Map();
  for (const row of rows) {
    const index = isCoreIndexProduct(row,'nasdaq') ? '纳指 100' : isCoreIndexProduct(row,'sp500') ? '标普 500' : null;
    if (!index || !/^\d{6}$/.test(row.code)) continue;
    const v = etfPremiumView(row);
    const quote = day(v.quoteAsOf), ref = day(v.referenceAsOf);
    if (v.alignment === 'misaligned' || v.kind === 'misaligned') continue;
    if (!quote || !ref || !v.available || v.kind === 'unavailable' || !Number.isFinite(v.value)) continue;
    const old = historical || ['misaligned','stale'].includes(v.kind) || v.alignment === 'misaligned'
      || (v.source === 'official_nav' && (row.premium_status || row.premium_snapshot_status) !== 'fresh');
    const key = [index,v.source,v.basis,quote,ref,old].join('/');
    if (!groups.has(key)) groups.set(key,{key,index,quote,ref,old,source:v.source,items:new Map()});
    groups.get(key).items.set(row.code,{row,value:v.value});
  }
  return [...groups.values()].filter(g=>g.items.size>1).map(g=>{
    const items = [...g.items.values()].sort((a,b)=>a.value-b.value || a.row.code.localeCompare(b.row.code));
    return {...g, items, low:items[0], high:items.at(-1), gap:items.at(-1).value-items[0].value};
  }).sort((a,b)=>Number(a.old)-Number(b.old)||b.quote.localeCompare(a.quote)||a.index.localeCompare(b.index,'zh'));
}
