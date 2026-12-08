// Retired ETF screens share the current query, list and learning workspaces.
export const LEGACY_ROUTES = [
  {source:'/stocks-preview',destination:'/stocks'},
  {source:'/stocks/preview',destination:'/stocks'},
  {source:'/today/etf-premium',destination:'/etf?sort=premium&direction=desc'},
  {source:'/chooser',destination:'/tools?view=cost'},
  {source:'/lazy',destination:'/learn/etf'},
  {source:'/export',destination:'/tools?view=query&kind=funds'},
];

export function legacyDestination(pathname, search='') {
  if(pathname.replace(/\/+$/,'')==='/crypto'&&new URLSearchParams(search).get('view')==='learn')return '/learn/futures';
  const route=LEGACY_ROUTES.find(item=>item.source===pathname.replace(/\/+$/,''));
  if(!route)return null;
  // Stock bookmarks carry public workspace state, including company deep links.
  if(route.destination==='/stocks')return `${route.destination}${search?`?${search.replace(/^\?/,'')}`:''}`;
  const target=new URL(route.destination,'https://www.wise-etf.com');
  const incoming=new URLSearchParams(search);
  if(pathname.replace(/\/+$/,'')==='/today/etf-premium'){
    const category=incoming.get('category');
    const query=incoming.get('q')||(category==='nasdaq'?'纳斯达克':category==='sp500'?'标普':'');
    if(query)target.searchParams.set('q',query);
    if(['asc','desc'].includes(incoming.get('direction')))target.searchParams.set('direction',incoming.get('direction'));
  }
  // Old investment amounts, returns and fee assumptions never follow redirects.
  return `${target.pathname}${target.search}`;
}
