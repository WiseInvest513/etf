// Shared price contract: regular-session price/return always travel with asOf.
const valid=q=>q&&Number.isFinite(q.price)&&q.price>0&&Number.isFinite(Date.parse(q.asOf))&&q.session==='regular';
export function selectStockQuotes(symbols, data, archive={}, failed=false, now=Date.now()) {
 const quotes={};
 for(const symbol of symbols){
  const shared=data?.quotes?.[symbol],saved=archive[symbol];
  const q=valid(shared)?{...shared,origin:'shared'}:valid(saved)?{...saved,status:'archive',origin:'archive'}:null;
  if(!q)continue;
  // On a transport failure/old cache retain the actual timestamp, never a fresh badge.
  if(q.origin==='shared'&&(failed||!q.fetchedAt||now-Date.parse(q.fetchedAt)>900000))q.status='stale';
  quotes[symbol]={...q,changePct:Number.isFinite(q.changePct)?q.changePct:null};
 }
 return quotes;
}
export function stockQuoteLabel(quote){return quote?.status==='archive'?'历史归档':quote?.status==='stale'?'缓存待更新':quote?'共享快照':'报价暂缺';}
