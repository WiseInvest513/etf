import {useEffect,useState} from 'react';
import {clockParts,countdownText,resolveMarketSession,safeNewsUrl,transitionText} from './market-session-model.js';
import './market-session.css';

function useMarketClock(){
  const [sync,setSync]=useState(null),[tick,setTick]=useState(()=>performance.now());
  const [error,setError]=useState(false),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true,timer,pending=false,controller;
    const run=async()=>{
      if(pending)return;
      if(document.hidden){timer=setTimeout(run,60000);return;}
      pending=true;controller=new AbortController();setLoading(true);
      const began=performance.now(),deadline=setTimeout(()=>controller.abort(),10000);
      try{
        const response=await fetch('/api/market/session',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw new Error('Clock unavailable');
        const payload=await response.json(),server=Date.parse(payload?.data?.server_time),received=performance.now();
        if(!Number.isFinite(server)||!Array.isArray(payload.data.periods))throw new Error('Invalid calendar');
        if(active){setSync({data:payload.data,serverMs:server+(received-began)/2,performanceMs:received});setTick(received);setError(false);}
      }catch{if(active)setError(true);}
      finally{clearTimeout(deadline);pending=false;if(active){setLoading(false);timer=setTimeout(run,60000);}}
    };
    const resume=()=>{if(!document.hidden){clearTimeout(timer);run();}};
    run();document.addEventListener('visibilitychange',resume);window.addEventListener('focus',resume);
    return()=>{active=false;clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',resume);window.removeEventListener('focus',resume);};
  },[revision]);
  useEffect(()=>{const timer=setInterval(()=>setTick(performance.now()),1000);return()=>clearInterval(timer);},[]);
  return {data:sync?.data,now:sync?sync.serverMs+Math.max(0,tick-sync.performanceMs):Date.now(),error,loading,refresh:()=>setRevision(value=>value+1)};
}

export default function MarketSessionBar({news=null}){
  const clock=useMarketClock(),state=resolveMarketSession(clock.data,clock.now);
  const china=clockParts(clock.now,'Asia/Shanghai'),newYork=clockParts(clock.now,'America/New_York');
  const newsUrl=safeNewsUrl(news?.url),hasNews=Boolean(typeof news?.title==='string'&&news.title.trim()&&newsUrl);
  return <section className={`wt-session-bar is-${state.phase}`} aria-label="美股交易时钟">
    <div className="wt-session-market"><span className="wt-session-badge"><i/>{state.label}</span><small>{state.note||'美股交易时段'}</small></div>
    <div className="wt-session-clocks"><div><span>北京时间</span><time dateTime={new Date(clock.now).toISOString()}><b>{china.time}</b><small>{china.date.slice(5).replace('-','/')}</small></time></div><div><span>美东时间 <em>{newYork.zone}</em></span><time dateTime={new Date(clock.now).toISOString()}><b>{newYork.time}</b><small>{newYork.date.slice(5).replace('-','/')}</small></time></div></div>
    <div className="wt-session-countdown"><span>{state.countdownLabel}{state.target&&<small>{transitionText(state.target,clock.now)} · 北京时间</small>}</span><strong role="timer" aria-label={state.countdownLabel}>{countdownText(state.target,clock.now)}</strong></div>
    <div className="wt-session-news"><span className="wt-session-news-label">⚡ 市场快讯</span>{hasNews?<a href={newsUrl} target="_blank" rel="noopener noreferrer"><b>{news.title}</b><small>{news.source||'查看来源'}{news.published_at&&Number.isFinite(Date.parse(news.published_at))?` · ${clockParts(Date.parse(news.published_at),'Asia/Shanghai').time.slice(0,5)}`:''}</small></a>:<span className="wt-session-news-empty">暂无市场快讯</span>}</div>
    <div className="wt-session-sync"><button aria-label="同步时钟" disabled={clock.loading} onClick={clock.refresh} title={clock.error?'同步暂未成功，点击重试':'每分钟同步服务器时间'}>↻</button><a href={clock.data?.calendar?.hours_source_url||'https://www.nasdaq.com/market-activity/stock-market-holiday-schedule'} target="_blank" rel="noopener noreferrer" title="按交易日历显示，不代表行情已实时更新">交易日历 ↗</a>{clock.error&&<small>同步待恢复</small>}</div>
  </section>;
}
