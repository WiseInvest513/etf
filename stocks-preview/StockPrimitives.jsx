import { useState } from 'react';
import { NAMES } from './stock-content.js';
import { EXTRA_NAMES } from './stock-model.js';
import brandSources from './assets/sources.json';

const BRAND_FILES = { NVDA:'nvidia.ico', MSFT:'microsoft.ico', AVGO:'broadcom.png', MU:'micron.png', ...Object.fromEntries(brandSources.assets.filter(a=>a.symbol).map(a=>[a.symbol,a.file])) };
const BRAND_URLS = import.meta.glob('./assets/*.{ico,png,svg,webp}', { eager:true, query:'?url', import:'default' });
export function CompanyMark({symbol}) {
  const [failed,setFailed]=useState(false);
  const file=BRAND_FILES[symbol];
  return <span className="sp-company-mark" aria-hidden="true">{file&&!failed
    ? <img src={BRAND_URLS[`./assets/${file}`]} alt="" width="28" height="28" onError={()=>setFailed(true)}/>
    : <span className="sp-company-initials">{symbol.slice(0,2)}</span>}</span>;
}
export function CompanyButton({symbol,onClick}) {
  return <button className="sp-company-link" onClick={()=>onClick(symbol)}>
    <CompanyMark symbol={symbol}/><span className="sp-company-name"><b>{symbol}</b>{(NAMES[symbol]||EXTRA_NAMES[symbol])&&<small>{NAMES[symbol]||EXTRA_NAMES[symbol]}</small>}</span>
  </button>;
}
export function Icon({type}) {
  const paths={
    news:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
    macro:'M3 9l9-6 9 6M4 10h16M6 11v7m6-7v7m6-7v7M3 21h18',
    earnings:'M4 20h16M7 17V9m5 8V4m5 13v-6',
    sectors:'M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3',
    recap:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
    companies:'M4 21V5h10v16M14 11h6v10M2 21h20M7 8h4M7 12h4M7 16h4M17 14v3',
    observations:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    search:'M16 16l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
    chip:'M6 6h12v12H6zM9 9h6v6H9zM9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
    memory:'M3 8h18v9H3zM6 11h3v3H6zm6 0h3v3h-3m-6 6v3m4-3v3m4-3v3m4-3v3',
    cloud:'M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13 0 5 5 0 0 1 0 10H6Z',
    power:'m13 2-8 12h6l-1 8 9-13h-7l1-7Z',
    tools:'m14 6 4 4M3 21l8-8m5-10a6 6 0 0 0-6 8l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-6l-4 4-5-5 4-4Z',
    learn:'M3 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3V4Zm9 3a3 3 0 0 1 3-3h6v15h-5a4 4 0 0 0-4 2',
    network:'M4 4h5v5H4zm11 0h5v5h-5zM9 15h6v6H9zM6 9v3h12V9m-6 3v3',
    atom:'M12 3c6 0 6 18 0 18s-6-18 0-18M4 7c3-5 18 4 15 9S1 12 4 7m0 10C1 12 16 3 19 8S7 22 4 17',
    battery:'M3 7h16v10H3zM21 10v4M7 10v4m-2-2h4m4 0h3',
    shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z',
    robot:'M5 8h14v12H5zM12 3v5M8 12h1m6 0h1M9 16h6M2 11v6m20-6v6',
    rocket:'M9 15c1-8 7-12 12-12 0 6-4 11-12 12Zm0 0-2 5-3 1 1-3 4-3Zm1-8H5l-3 5 6 1m9 1v5l-5 3-1-6M15 8h1',
    plane:'m3 9 7 2V4l2-2 2 2v7l7-2v3l-7 4v3l3 1v2l-5-1-5 1v-2l3-1v-3-0l-7-4V9Z',
    calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 4h2',
    sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    moon:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  };
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={paths[type]||paths.news} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}
export function TextButton({children,onClick,className='',...props}) {
  return <button className={`wt-text-button ${className}`} onClick={onClick} {...props}>{children}</button>;
}
export function Segments({items,value,onChange,label}) {
  return <div className="cm-controls" role="group" aria-label={label}>{items.map(x=><button key={x} aria-pressed={value===x} onClick={()=>onChange(x)}>{x}</button>)}</div>;
}
export function Note({children}) {return <p className="sp-note">{children}</p>;}
export function WorkspaceHeading({title,description,action}) {
  return <header className="sp-workspace-heading"><div><h1>{title}</h1><span>{description}</span></div>{action}</header>;
}
