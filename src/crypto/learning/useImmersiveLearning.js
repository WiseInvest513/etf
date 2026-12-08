import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

// Keep the existing subtree mounted so sliders and answers survive mode changes.
export default function useImmersiveLearning(rootRef) {
  const [immersive,setImmersive]=useState(false);
  const triggerRef=useRef(null);
  const close=useCallback(()=>{
    if(document.fullscreenElement===rootRef.current)document.exitFullscreen?.().catch(()=>{});
    setImmersive(false);
  },[rootRef]);
  const enter=()=>{
    triggerRef.current=document.activeElement;
    flushSync(()=>setImmersive(true));
    // Unsupported / denied native fullscreen still gets the same full-window reader.
    try {rootRef.current?.requestFullscreen?.().catch(()=>{});} catch { /* In-page mode remains available. */ }
  };
  useEffect(()=>{
    if(!immersive)return;
    const root=rootRef.current, previousOverflow=document.documentElement.style.overflow;
    const scrollY=window.scrollY, outside=[];
    document.documentElement.style.overflow='hidden';
    for(let node=root;node?.parentElement;node=node.parentElement){
      for(const sibling of node.parentElement.children){
        if(sibling!==node){outside.push([sibling,sibling.inert]);sibling.setAttribute('inert','');}
      }
    }
    root.querySelector('[data-exit-immersive]')?.focus({preventScroll:true});
    const onKey=event=>{
      if(event.key==='Escape'){event.preventDefault();close();return;}
      if(event.key!=='Tab')return;
      const focusable=[...root.querySelectorAll('a[href],button:not(:disabled),input,select,summary,[tabindex="0"]')].filter(el=>el.getClientRects().length&&!el.closest('[inert]'));
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    const onFullscreen=()=>{if(!document.fullscreenElement)setImmersive(false);};
    document.addEventListener('keydown',onKey);
    document.addEventListener('fullscreenchange',onFullscreen);
    window.addEventListener('pagehide',close);
    return()=>{
      document.removeEventListener('keydown',onKey);
      document.removeEventListener('fullscreenchange',onFullscreen);
      window.removeEventListener('pagehide',close);
      if(document.fullscreenElement===root)document.exitFullscreen?.().catch(()=>{});
      outside.forEach(([element,inert])=>{element.toggleAttribute('inert',inert);});
      document.documentElement.style.overflow=previousOverflow;
      window.scrollTo({top:scrollY,behavior:'instant'});
      if(triggerRef.current?.isConnected)triggerRef.current.focus({preventScroll:true});
    };
  },[immersive,rootRef,close]);
  return {immersive,enter,close};
}
