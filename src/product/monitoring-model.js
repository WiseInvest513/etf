import {REFERENCE_PORTFOLIOS} from './reference-holdings.js';

export const finite=value=>typeof value==='number'&&Number.isFinite(value);
export const signed=(value,digits=2)=>finite(value)?`${value>0?'+':''}${value.toFixed(digits)}%`:'—';
export const decimal=(value,digits=4)=>finite(value)?value.toFixed(digits):'—';
export function contribution(weight,change){return finite(weight)&&weight>0&&weight<=100&&finite(change)?weight*change/100:null;}
export function benchmarkFor(product){
  const name=`${product?.name||''} ${product?.tracking_index||''}`;
  if(/等权/.test(name))return {key:'RSP',name:'标普500等权',ticker:'RSP'};
  if(product?.categories?.includes('us_active')||product?._category==='active')return null;
  if(/(?:纳斯达克|纳指)\s*100|Nasdaq.?100/i.test(name)&&!/科技|生物|软件|半导体/.test(name))return {key:'NDX',...REFERENCE_PORTFOLIOS.NDX};
  if(/标普\s*500|S&P.?500/i.test(name)&&!/科技|行业|低波|红利|增强/.test(name))return {key:'SPX',...REFERENCE_PORTFOLIOS.SPX};
  if(/道琼斯|Dow Jones/i.test(name))return {key:'DJI',...REFERENCE_PORTFOLIOS.DJI};
  return null;
}
export function datedStatus(asOf,status,now=new Date()){
  if(!asOf)return 'undated';
  if(['stale','reference','unavailable','empty','partial'].includes(status))return 'stale';
  const observed=new Date(asOf);if(!Number.isFinite(observed.getTime()))return 'undated';
  const age=now.getTime()-observed.getTime();
  // A date-only US close is a dated reference, never a live quote.
  if(/^\d{4}-\d{2}-\d{2}$/.test(asOf))return age>=-86400000&&age<=4*86400000?'reference':'stale';
  return age>=-60000&&age<=20*60000?'fresh':'stale';
}
function findFund(product,payload){return payload?.funds?.find(f=>f.code===product?.code)||payload?.funds?.find(f=>f.code===product?.master_code)||null;}
export function estimateForProduct(product,{valuations,market,now=new Date()}={}){
  const fund=findFund(product,valuations);
  if(fund&&finite(fund.valuation)){
    const asOf=valuations.market_as_of||valuations.updated_at;
    const status=datedStatus(asOf,valuations.status,now);
    return {value:fund.valuation,label:status==='fresh'?(valuations.valuation_label||'持仓估算'):'历史估算',kind:'fund',status,asOf,coverage:fund.coverage,source:fund.data_source||'持仓快照',fund};
  }
  const benchmark=benchmarkFor(product);
  const data=market?.data||market;
  const quote=benchmark?.key==='NDX'?data?.ndx_price:benchmark?.key==='SPX'?data?.spx_price:null;
  if(quote&&finite(quote.change_pct)){
    const status=datedStatus(quote.as_of,quote.data_status||quote.status,now);
    return {value:quote.change_pct,label:status==='stale'?'历史指数参考':'指数参考',kind:'index',status,asOf:quote.as_of,source:quote.source,benchmark};
  }
  return {value:null,label:benchmark?.key==='RSP'?'等权数据待接入':'查看估算',kind:'unavailable',status:'unavailable',benchmark};
}
export function holdingsForProduct(product,valuations,{now=new Date(),portfolios={}}={}){
  const fund=findFund(product,valuations);
  const identity=benchmarkFor(product);
  const benchmark=identity?{...identity,...(portfolios[identity.key]||{})}:null;
  const actual=Boolean(fund?.holdings?.length);
  const quotes=new Map();
  for(const f of valuations?.funds||[])for(const h of f.holdings||[]){
    const key=String(h.symbol||'').replace('BRK-B','BRK.B');
    const previous=quotes.get(key);
    if(!previous||String(h.price_as_of||'')>String(previous.price_as_of||''))quotes.set(key,h);
  }
  const inputs=actual?fund.holdings:(benchmark?.holdings||[]).map(([symbol,name,weight,color])=>({symbol,name,weight,color,...{quote:quotes.get(symbol)}}));
  const rows=inputs.filter(h=>finite(h.weight)&&h.weight>0).slice(0,10).map(h=>{
    const quote=actual?h:h.quote||{};
    const change=finite(quote.asset_return_pct)?quote.asset_return_pct:quote.change;
    const price=finite(quote.asset_price)&&quote.asset_price>0?quote.asset_price:finite(quote.price)&&quote.price>0?quote.price:null;
    const asOf=quote.price_as_of||valuations?.market_as_of||valuations?.updated_at;
    const status=datedStatus(asOf,valuations?.status==='stale'?'stale':quote.quote_status,now);
    return {...h,price,change:finite(change)?change:null,asOf,status,currency:quote.currency||quote.price_currency||h.currency||'USD',contribution:contribution(h.weight,change)};
  });
  const priced=rows.filter(h=>finite(h.change));
  return {rows,actual,benchmark,fund,asOf:actual?fund.holdings_date:benchmark?.asOf,
    source:actual?fund.holdings_source:benchmark?.source,
    weight:rows.reduce((n,h)=>n+h.weight,0),pricedWeight:priced.reduce((n,h)=>n+h.weight,0),
    total:priced.length?priced.reduce((n,h)=>n+h.contribution,0):null,
    partial:priced.length!==rows.length,stale:priced.some(h=>h.status!=='fresh')};
}
