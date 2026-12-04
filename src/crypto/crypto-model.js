export function priceText(value,{currency=true}={}) {
  return typeof value==='number'&&Number.isFinite(value)?`${currency?'$':''}${value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:value!==0&&Math.abs(value)<1?8:2})}`:'—';
}
export function compactUsd(value) {
  if(typeof value!=='number'||!Number.isFinite(value))return '—';
  if(value>=1e12)return `$${(value/1e12).toFixed(2)} 万亿`;
  if(value>=1e8)return `$${(value/1e8).toFixed(2)} 亿`;
  if(value>=1e4)return `$${(value/1e4).toFixed(2)} 万`;
  return priceText(value);
}
export function beijingTime(value,{full=false}={}) {
  if(!value)return '时间待确认';const date=new Date(value);
  if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
  if(!Number.isFinite(date.getTime()))return '时间待确认';
  return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',...(full?{year:'numeric'}:{})}).format(date);
}
export function marketAssets(payload) {return Array.isArray(payload?.data?.assets)?payload.data.assets:[];}
export function marketDataIssue(payload) {
  if (!payload) return null;
  const data = payload.data;
  if (!data || !Array.isArray(data.universe) || !Object.hasOwn(data, 'global') || !Array.isArray(data.sentiment) || !Object.hasOwn(data, 'liquidation')) {
    return '市场数据返回不完整，暂时无法显示完整行情，请重试更新。';
  }
  if (!data.universe.length || !data.global || !data.sentiment.length || !data.liquidation?.periods?.['24h']) {
    return '部分市场指标暂时不可用，已保留能够读取的数据，稍后自动更新。';
  }
  return null;
}
export function mergeNews(previous,next) {
  const byId=new Map();for(const row of [...previous,...next])if(row?.id&&!byId.has(row.id))byId.set(row.id,row);
  return [...byId.values()];
}

