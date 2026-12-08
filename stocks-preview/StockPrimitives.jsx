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
export {default as Icon} from '../src/platform/PlatformIcon.jsx';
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
