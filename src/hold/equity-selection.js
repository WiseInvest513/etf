import {useLayoutEffect,useRef} from 'react';

export function updateSelection(key,value){
  const url=new URL(window.location.href);
  if(value)url.searchParams.set(key,value);
  else url.searchParams.delete(key);
  window.history.replaceState(window.history.state,'',url);
}
// Reveal the selection in its own scrolling list without jumping the entire page.
export function useVisibleSelection(selection){
  const list=useRef(null);
  useLayoutEffect(()=>{
    const el=list.current;
    const active=el?.querySelector('[aria-pressed=true]');
    if(!active)return;
    const viewport=el.getBoundingClientRect(),item=active.getBoundingClientRect();
    if(item.left<viewport.left||item.right>viewport.right)el.scrollLeft+=item.left-viewport.left-(viewport.width-item.width)/2;
    if(item.top<viewport.top||item.bottom>viewport.bottom)el.scrollTop+=item.top-viewport.top-(viewport.height-item.height)/2;
  },[selection]);
  return list;
}
