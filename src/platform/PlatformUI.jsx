import {useId, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function Arrow({external=false}) {
  return <svg className="wt-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={external?'M14 4h6v6m0-6L10 14M10 4H5v15h15v-5':'M4 12h16m-6-6 6 6-6 6'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}
export function Emoji({children}) {return <span className="wt-emoji" aria-hidden="true">{children}</span>;}
export function BrandIcon({symbol}) {
  if(symbol==='QQQ')return <span className="wt-brand-icon wt-brand-QQQ" aria-hidden="true">QQQ</span>;
  const files={NDX:'nasdaq.ico',BTC:'bitcoin.png',ETH:'ethereum.svg'};
  return files[symbol]?<span className={`wt-brand-icon wt-brand-${symbol}`}><img src={`/wiseticks/brands/${files[symbol]}`} width="32" height="32" alt=""/></span>:<Emoji>🏛️</Emoji>;
}
export function Panel({title,icon,tone='blue',action,children,className=''}) {
  return <section className={`wt-card wt-tone-${tone} ${className}`}>
    {title&&<div className="wt-panel-header"><h2>{icon&&<Emoji>{icon}</Emoji>}{title}</h2>{action}</div>}{children}
  </section>;
}
export function Dialog({title,onClose,children,className=''}) {
  const ref=useRef(null);
  const titleId=useId();
  useEffect(()=>{
    const dialog=ref.current, trigger=document.activeElement;
    const previous=document.documentElement.style.overflow;
    dialog.showModal();document.documentElement.style.overflow='hidden';
    return()=>{dialog.close();document.documentElement.style.overflow=previous;if(trigger?.isConnected)trigger.focus({preventScroll:true});};
  },[]);
  return createPortal(<dialog ref={ref} className={`wt-dialog ${className}`} aria-labelledby={titleId} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
    <div className="wt-dialog-header"><h2 id={titleId}>{title}</h2><button className="wt-icon-button" aria-label="关闭弹窗" onClick={onClose}>×</button></div>{children}
  </dialog>,document.body);
}

