import { mainSiteOrigin } from '../navigation/main-site.js';
export const KINDS=[['STOCK','股票 / ETF'],['CALL','看涨期权'],['PUT','看跌期权'],['WARRANT','认股权证'],['PRN','本金类']];
export const num=value=>value==null?'—':Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2});
export const percent=value=>value==null?'—':`${value>0?'+':''}${Number(value).toFixed(2)}%`;
export const companyHref=symbol=>`/hold/companies/${encodeURIComponent(symbol)}`;
export function anthologyHref(fundId){
  return mainSiteOrigin()+'/anthology'+(['buffett','duan','lilu','munger'].includes(fundId)?`?person=${fundId}`:'');
}
export function csvTable(headers,rows){
  const cell=value=>{let text=value==null?'':String(value);if(typeof value!=='number'&&/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  return '\ufeff'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n');
}
export function commonPositions(companies,ids,period){
  return companies.map(company=>{
    const holders=company.holders.filter(h=>h.reportDate===period&&h.shares>0&&(!ids.length||ids.includes(h.fundId)));
    return {...company,holders,holderCount:new Set(holders.map(h=>h.fundId)).size};
  }).filter(c=>ids.length?ids.every(id=>c.holders.some(h=>h.fundId===id)):c.holderCount>=2)
    .sort((a,b)=>b.holderCount-a.holderCount||a.symbol.localeCompare(b.symbol));
}
export function downloadCsv(name,body){
  const url=URL.createObjectURL(new Blob([body],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const cache=new Map();
export function loadHold(name){
  if(!/^[a-z0-9-]+$/.test(name))return Promise.reject(new Error('无效的披露地址'));
  if(!cache.has(name))cache.set(name,fetch(`/hold/data/${name}.json`).then(r=>{if(!r.ok)throw new Error('披露数据暂不可用');return r.json();}).catch(error=>{cache.delete(name);throw error;}));
  return cache.get(name);
}
