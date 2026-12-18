import {useState} from 'react';
import {getEarningsLogo} from '../../stocks-preview/earnings-logo-sources.js';
import './equity.css';

// Use the official local favicons already tracked in stocks-preview/assets/sources.json.
const marks=import.meta.glob('../../stocks-preview/assets/{aapl,amd,amzn,broadcom,de,dell,googl,meta,micron,microsoft,nvidia,orcl,pltr,sndk,tsm,zm}.{ico,png}',{eager:true,import:'default'});
const names={MSFT:'microsoft.ico',NVDA:'nvidia.ico',GOOG:'googl.ico',TSM:'tsm.png',AVGO:'broadcom.png',MU:'micron.png'};

export function EquityMark({symbol,name}){
  const ticker=symbol?.toUpperCase()||'';
  const local=marks['../../stocks-preview/assets/'+(names[ticker]||ticker.toLowerCase()+'.ico')];
  const google=['GOOG','GOOGL'].includes(ticker)&&/^谷歌 [AC]$/.test(name||'');
  const source=getEarningsLogo(google?'GOOGL':ticker,google?'谷歌':ticker==='AMD'&&name==='AMD'?'超威半导体':name);
  const fallback=(ticker||name||'').trim().slice(0,2).toUpperCase();
  return <CompanyIcon key={ticker+name} local={local} remote={source?.url} fallback={fallback}/>;
}

function CompanyIcon({local,remote,fallback}){
  const [url,setUrl]=useState(local||remote);
  const [loaded,setLoaded]=useState(false);
  return <span className={'hold-stock-mark '+(loaded?'eq-logo':'eq-initials')} aria-hidden="true">
    {url&&<img className={loaded?'is-loaded':''} src={url} alt="" width="32" height="32" loading="lazy" decoding="async"
      referrerPolicy="no-referrer" onLoad={()=>setLoaded(true)} onError={()=>setUrl(url===local?remote:null)}/>}
    {!loaded&&<span>{fallback}</span>}
  </span>;
}
