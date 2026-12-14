import {useState} from 'react';
import {getEarningsLogo} from './earnings-logo-sources.js';

export function EarningsCompanyMark({event,eager=false,hideFallback=false}) {
  const source=getEarningsLogo(event.symbol,event.name);
  if (!source&&hideFallback) return null;
  return <LogoImage key={source?.url||event.symbol} symbol={event.symbol} source={source} eager={eager} hideFallback={hideFallback}/>;
}

function LogoImage({symbol,source,eager,hideFallback}) {
  const [failed,setFailed]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const showingImage=source&&!failed;
  if (!showingImage&&hideFallback) return null;
  return <span className="sp-company-mark sp-earnings-remote-mark" data-earnings-mark={symbol} aria-hidden="true">
    {showingImage&&<img src={source.url} alt="" width="28" height="28" crossOrigin="anonymous"
      referrerPolicy="no-referrer" decoding="async" loading={eager?'eager':'lazy'} fetchPriority={eager?'auto':'low'} className={loaded?'':'is-loading'}
      onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>}
    {!hideFallback&&(!showingImage||!loaded)&&<span className="sp-company-initials">{symbol}</span>}
  </span>;
}
