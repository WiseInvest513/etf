import { ipoDate } from './ipo-seo.js';
import { localDate } from './ipo-model.js';

export function viewUrl(values, hash) {
  const url = new URL(window.location.href);
  for (const [key,value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (hash) url.hash = hash;
  return url;
}
export function replaceView(values) {
  const url = viewUrl(values);
  if (url.href !== window.location.href) window.history.replaceState(window.history.state,'',url);
}
export function readFilters(params,history,market) {
  const pick = (key,allowed) => allowed.includes(params.get(key)) ? params.get(key) : '';
  return {
    search:(params.get('q') || '').slice(0,120),
    filterMarket:market || pick('market',['us','cn','hk']),
    days:history ? +pick('days',['30','90','365']) : 0,
    to:history ? ipoDate(params.get('to')) : '',
    month:history && ipoDate(params.get('month') + '-01') ? params.get('month') : '',
    order:pick('order', ['oldest',...(history ? ['gain-desc','gain-asc','name-desc','name-asc','market-desc','market-asc'] : [])]) || 'latest',
    performance:pick('performance',['positive','negative','flat','missing']) || 'all',
    status:history ? 'all' : pick('status',['pipeline','issuance','listed','subscription','upcoming','priced','unconfirmed']) || 'all',
    group:(params.get('group') || params.get('exchange') || '').slice(0,64),
    thousand:params.get('thousand') === '1',
    page:Math.max(1,Math.min(10000,parseInt(params.get('page'),10)||1)),
    pageSize:Number(params.get('size')),
  };
}
export function fixedPeriod(days,market,to) {
  const end = to || localDate(market);
  if (!days) return { to:end, from:'', label:'截至 ' + end };
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate()-days+1);
  const from = start.toISOString().slice(0,10);
  return { from, to:end, label: from + ' 至 ' + end };
}
