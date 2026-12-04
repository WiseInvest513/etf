const views = {paths:'paths',compare:'compare',query:'availability',availability:'availability',cost:'entry',entry:'entry',fees:'fees',stocks:'stocks',fx:'fx',crypto:'crypto',yield:'yield'};
export const toolSearch=()=>window.location.search;
export function subscribeToolLocation(listener) {
  const events=['popstate','wise:page-navigation'];
  events.forEach(event=>window.addEventListener(event,listener));
  return()=>events.forEach(event=>window.removeEventListener(event,listener));
}

// Accept only public choices; discard personal parameters from legacy links.
export function toolEntry(search = '') {
  const params = new URLSearchParams(search);
  const selected = views[params.get('view')] || 'paths';
  const index = ['nasdaq','sp500'].includes(params.get('index')) ? params.get('index') : null;
  const kind = ['funds','etfs'].includes(params.get('kind')) ? params.get('kind') : null;
  const safe = new URLSearchParams();
  if (params.has('view')) safe.set('view', selected === 'availability' ? 'query' : selected === 'entry' ? 'cost' : selected);
  if (selected === 'availability' && kind) safe.set('kind',kind);
  if (['availability','compare'].includes(selected) && index) safe.set('index',index);
  return {selected,seed:selected==='availability'?{mode:kind==='etfs'?'premium':'quota',index:index||'all'}:selected==='compare'&&index?{index}:null,search:safe.size?`?${safe}`:''};
}
