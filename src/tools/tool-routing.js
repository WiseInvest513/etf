const views = {paths:'paths',compare:'compare',query:'availability',availability:'availability',cost:'entry',entry:'entry',dca:'dca',fees:'fees',stocks:'stocks',fx:'fx',crypto:'crypto',yield:'yield',risk:'risk',reward:'reward',leverage:'leverage'};
const publicIndexes = ['nasdaq', 'sp500'];
export function fundListAction(kind) {
  if (kind === 'etf') return {label:'按溢价查看', href:'/etf?sort=premium&direction=desc'};
  if (publicIndexes.includes(kind)) return {label:kind==='nasdaq'?'查纳指额度':'查标普额度', href:'/today/qdii-limits?index='+kind};
  return {label:'跨分类查额度', href:'/tools?view=query&kind=funds'};
}
const limitsCategories = new Map([
  ['nasdaq', 'nasdaq'],
  ['nasdaq_passive', 'nasdaq'],
  ['sp500', 'sp500'],
  ['sp500_passive', 'sp500'],
  ['us_active', 'us_active'],
]);
const limitsSortAliases = new Map([
  ['status', 'subscription_status'],
  ['limit', 'daily_limit'],
  ['fee', 'fee_rate'],
  ['track', 'track_error'],
  ['rolling', 'rolling_1y'],
  ['date', 'subscription_as_of'],
]);
const limitsSortKeys = [
  'subscription_status', 'daily_limit', 'fee_rate', 'track_error', 'scale',
  'rolling_1y', 'subscription_as_of', 'name', 'code', 'code_c', 'day_change', 'nav',
];
export const toolSearch=()=>window.location.search;
export function subscribeToolLocation(listener) {
  const events=['popstate','wise:page-navigation'];
  events.forEach(event=>window.addEventListener(event,listener));
  return()=>events.forEach(event=>window.removeEventListener(event,listener));
}

function limitsEntry(params) {
  const requestedIndex = params.get('index');
  const index = requestedIndex === 'all' || publicIndexes.includes(requestedIndex)
    ? requestedIndex
    : limitsCategories.get(params.get('category')) || 'all';
  const requestedStatus = params.get('status');
  const status = ['open', 'limited', 'suspended', 'stale', 'unknown'].includes(requestedStatus) ? requestedStatus : 'all';
  const requestedSort = params.get('sort') || (params.has('direction') ? 'status' : null);
  const sortKey = limitsSortAliases.get(requestedSort) || requestedSort;
  const key = limitsSortKeys.includes(sortKey) ? sortKey : 'subscription_status';
  const descending = params.get('direction') === 'desc';
  // The original status sort ranked suspended first; the current table ranks open first.
  const direction = (requestedSort === 'status' ? !descending : descending) ? 'desc' : 'asc';
  const safe = new URLSearchParams();
  if (index === 'us_active') safe.set('category', index);
  else if (index !== 'all') safe.set('index', index);
  if (status !== 'all') safe.set('status', status);
  if (key !== 'subscription_status' || direction !== 'asc') safe.set('sort', key);
  if (direction !== 'asc') safe.set('direction', direction);
  const changes = params.get('history') === 'changes';
  if (changes) safe.set('history','changes');
  const resume = changes && params.get('change') === 'resume';
  if (resume) safe.set('change','resume');
  return { selected: 'availability', seed: { mode: 'quota', index, status, ...(changes ? {changes:true} : {}), ...(resume ? {change:'resume'} : {}), sort: { key, direction } }, search: safe.size ? `?${safe}` : '' };
}

// Accept only public choices; discard personal parameters from legacy links.
export function toolEntry(search = '', landing) {
  const params = new URLSearchParams(search);
  if (landing === 'limits') return limitsEntry(params);
  if (landing === 'cost') return { selected: 'entry', seed: null, search: '' };
  const view = params.get('view');
  const selected = Object.hasOwn(views, view) ? views[view] : 'paths';
  const index = publicIndexes.includes(params.get('index')) ? params.get('index') : null;
  const kind = ['funds','etfs'].includes(params.get('kind')) ? params.get('kind') : null;
  const category = ['indices', 'stocks', 'crypto'].includes(params.get('category')) ? params.get('category') : null;
  const safe = new URLSearchParams();
  if (params.has('view')) safe.set('view', selected === 'availability' ? 'query' : selected === 'entry' ? 'cost' : selected);
  if (selected === 'availability' && kind) safe.set('kind',kind);
  if (['availability','compare'].includes(selected) && index) safe.set('index',index);
  if (selected === 'paths' && category) safe.set('category', category);
  return {selected,seed:selected==='availability'?{mode:kind==='etfs'?'premium':'quota',index:index||'all'}:selected==='compare'&&index?{index}:selected==='paths'&&category?{category}:null,search:safe.size?`?${safe}`:''};
}
