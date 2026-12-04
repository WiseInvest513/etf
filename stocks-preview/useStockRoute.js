import {useSyncExternalStore} from 'react';
import {STOCK_VIEWS,STOCK_CALENDAR_VIEW} from '../src/platform/platform-model.js';
const valid=new Set([...STOCK_VIEWS.map(([key])=>key),STOCK_CALENDAR_VIEW[0]]);
const subscribe=notify=>{window.addEventListener('popstate',notify);return()=>window.removeEventListener('popstate',notify);};
const snapshot=()=>window.location.search;
export function useStockRoute(){
 const search=useSyncExternalStore(subscribe,snapshot,()=>''),params=new URLSearchParams(search);
 const requested=params.get('view')==='recap'?'observations':params.get('view');
 const view=valid.has(requested)?requested:'news';
 return {view,symbol:params.get('symbol')?.toUpperCase()||'',tab:params.get('tab')||'overview',sector:params.get('sector')||'ai_chip',mode:params.get('mode')||'',topic:params.get('topic')||'',kind:params.get('kind')||'all',date:params.get('date')||''};
}
export function navigateStock(view,params={},options={}){
 const url=new URL(window.location.href);url.search='';url.searchParams.set('view',view==='recap'?'observations':view);
 for(const [key,value] of Object.entries(params))if(value)url.searchParams.set(key,value);
 if(url.search!==window.location.search){window.history[options.replace?'replaceState':'pushState'](null,'',url);window.dispatchEvent(new PopStateEvent('popstate'));}
 if(options.scroll!==false)window.scrollTo({top:0,behavior:'instant'});
}
