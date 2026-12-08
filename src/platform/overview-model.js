import { normalizeSubscriptionStatus,etfPremiumView } from '../data/model.js';
export function expectedSubscriptionDate(referenceDate=new Date()) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(referenceDate).map(v=>[v.type,v.value]));
  const day=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)));
  if([0,6].includes(day.getUTCDay())||Number(parts.hour)*60+Number(parts.minute)<575)day.setUTCDate(day.getUTCDate()-1);
  while([0,6].includes(day.getUTCDay()))day.setUTCDate(day.getUTCDate()-1);
  return day.toISOString().slice(0,10);
}
export function fundOverview(row,{referenceDate=new Date()}={}) {
  const agency=row?.subscription_channels?.agency;
  const state=normalizeSubscriptionStatus(agency?{...row,subscription_status:agency.status,daily_limit:agency.daily_limit??row.daily_limit}:row);
  const date=agency?.as_of||row?.subscription_as_of||null;
  const status=agency?.snapshot_status||row?.subscription_status_status||row?.subscription_snapshot_status;
  const known=['open','limited','suspended'].includes(agency?.status||row?.subscription_status);
  const fresh=status==='fresh'&&Boolean(date)&&known&&date.slice(0,10)===expectedSubscriptionDate(referenceDate)
    &&!['stale','reference'].includes(row.daily_status)&&!['stale','reference'].includes(row.data_status);
  const rawAmount=agency?.daily_limit_cny??row.daily_limit_cny;
  const amount=typeof rawAmount==='number'&&Number.isFinite(rawAmount)?rawAmount:state.limitAmount;
  const subscribable=fresh&&state.canSubscribe&&(amount===null?state.status==='open':amount>0);
  const limit=Number.isFinite(rawAmount)?`${new Intl.NumberFormat('zh-CN').format(rawAmount)}元`:state.dailyLimit||'额度未披露';
  return {code:row.code,name:row.name,label:fresh?state.label:'待确认',limit:fresh?limit:'—',date,
    fresh,status:state.status,subscribable,nav:Number.isFinite(row.nav)?row.nav:null,navDate:row.nav_date||null,
    category:row._category||'nasdaq',channel:'代销 / 平台',href:`/fund/${row.code}`};
}

// Sample existing categories evenly, without ranking products by return or quota.
export function subscribableHomeFunds(rows,{limit=Infinity,category,referenceDate=new Date()}={}) {
  const models=rows.map(row=>fundOverview(row,{referenceDate})).filter(row=>row.subscribable);
  if(category)return models.filter(row=>row.category===category).slice(0,limit);
  const buckets=['nasdaq','sp500','active'].map(key=>models.filter(row=>row.category===key));
  const selected=[];
  for(let i=0;selected.length<limit&&buckets.some(bucket=>bucket[i]);i++){
    for(const bucket of buckets)if(bucket[i]&&selected.length<limit)selected.push(bucket[i]);
  }
  return selected;
}
export function premiumOverview(row) {
  const view=etfPremiumView(row);
  return {code:row.code,name:row.name,price:Number.isFinite(row.price)?row.price:null,
    premium:view.kind==='unavailable'?null:view.value,label:view.label||'待确认',basisLabel:view.basisLabel,source:view.source,alignment:view.alignment,quoteAsOf:view.quoteAsOf,referenceAsOf:view.referenceAsOf,
    status:view.source==='iopv'?row.iopv_premium_status:row?.premium_status||row?.premium_snapshot_status||'unavailable',href:`/etf/${row.code}`};
}
export function sortedWatchRows(codes,rows) {const byCode=new Map(rows.map(row=>[row.code,row]));return codes.map(code=>byCode.get(code)).filter(Boolean);}
