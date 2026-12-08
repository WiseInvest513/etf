import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePublicSnapshot } from '../data/usePublicSnapshot.js';
import { useCryptoResource } from '../crypto/useCryptoResource.js';
import { formatPercent } from '../data/model.js';
import { Arrow, BrandIcon, Dialog } from './PlatformUI.jsx';
import PlatformIcon from './PlatformIcon.jsx';
import { buildTickerItems } from './market-ticker-model.js';
import './market-ticker.css';

const LABELS={home:'市场速览',etf:'ETF 速览',stocks:'美股速览',crypto:'加密速览'};
const subscribeMotion=callback=>{const query=window.matchMedia('(prefers-reduced-motion: reduce)');query.addEventListener('change',callback);return()=>query.removeEventListener('change',callback);};
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function ItemIcon({item}) {
  if(['BTC','ETH','NDX','QQQ'].includes(item.symbol))return <BrandIcon symbol={item.symbol}/>;
  if(item.group==='metals')return <span className="mt-metal">{item.symbol==='GOLD'?'Au':'Ag'}</span>;
  return <PlatformIcon type={item.group==='etf'?'funds':item.group==='crypto'?'network':item.group==='sentiment'?'active':'market'}/>;
}
function ItemContent({item,compact=false}) {
  const change=typeof item.change==='number'&&Number.isFinite(item.change);
  const historical=item.note?.match(/历史快照|历史参考/)?.[0];
  return <><span className={`mt-icon mt-icon-${item.group}`}><ItemIcon item={item}/></span><span className="mt-copy"><span className="mt-line"><span className="mt-name">{item.name}</span><strong className={item.kind?`mt-${item.kind}`:undefined}>{item.value}</strong>{change&&<span className={`mt-change ${item.change>0?'is-up':item.change<0?'is-down':''}`}>{formatPercent(item.change)}{compact&&item.group==='crypto'&&<small className="mt-period">24h</small>}</span>}{compact&&historical&&<span className="mt-history">{historical}</span>}</span>{!compact&&<span className="mt-note">{item.note}</span>}</span></>;
}
export default function MarketTicker({scope,path}) {
  const stocks=scope==='home'||scope==='stocks',funds=scope==='home'||scope==='etf';
  const quotes=usePublicSnapshot(`/api/market/ticker?scope=${scope==='stocks'?'stocks':'home'}`,{enabled:stocks,interval:120000});
  const board=usePublicSnapshot('/api/daily-board',{enabled:funds,interval:300000});
  const sentiment=usePublicSnapshot('/api/market-sentiment',{enabled:stocks,interval:300000});
  const market=useCryptoResource('market',{enabled:scope==='home'||scope==='crypto'});
  const items=buildTickerItems({scope,path,quotes:quotes.data?.quotes,board:board.meta,market:market.data,sentiment:sentiment.data,failed:{quotes:!!quotes.error,board:!!board.error,crypto:!!market.error,sentiment:!!sentiment.error}});
  const viewport=useRef(null),group=useRef(null),hover=useRef(false),focused=useRef(false);
  const drag=useRef(null);
  const [paused,setPaused]=useState(false),[expanded,setExpanded]=useState(false);
  const reduced=useSyncExternalStore(subscribeMotion,reducedMotion,()=>false);
  const ready=(!stocks||!quotes.loading)&&(!funds||!board.loading)&&(!['home','crypto'].includes(scope)||!market.loading);
  const moving=ready&&!paused&&!reduced&&!expanded;
  useEffect(()=>{
    const rail=viewport.current,track=group.current;
    if(!rail||!track||!moving)return;
    let frame,last=0,position=rail.scrollLeft,width=track.offsetWidth,visible=true;
    const resize=new ResizeObserver(()=>{width=track.offsetWidth;});resize.observe(track);
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});observer.observe(rail);
    const step=now=>{
      const delta=last?Math.min(now-last,40):0;last=now;
      if(visible&&!document.hidden&&!hover.current&&!focused.current&&width>rail.clientWidth){
        position=(position+delta*0.028)%width;rail.scrollLeft=position;
      }else position=rail.scrollLeft;
      frame=requestAnimationFrame(step);
    };
    frame=requestAnimationFrame(step);
    return()=>{cancelAnimationFrame(frame);resize.disconnect();observer.disconnect();};
  },[moving,scope]);
  const stop=()=>setPaused(true);
  const moveBy=distance=>{
    stop();const rail=viewport.current,width=group.current.offsetWidth;
    rail.scrollTo({left:(rail.scrollLeft+distance+width)%width,behavior:reduced?'instant':'smooth'});
  };
  const next=()=>{
    moveBy(viewport.current.clientWidth*0.75);
  };
  return <section className={`mt-shell mt-scope-${scope}`} aria-label={LABELS[scope]}>
    <div className="mt-viewport" ref={viewport} tabIndex={0} aria-label="行情横向滚动区，左右方向键切换" data-automatic={moving} onPointerEnter={e=>{if(e.pointerType==='mouse')hover.current=true;}} onPointerLeave={()=>{hover.current=false;}}
      onPointerDown={event=>{stop();drag.current=event.pointerType==='mouse'?{x:event.clientX,left:event.currentTarget.scrollLeft,moved:false}:null;}}
      onPointerMove={event=>{const start=drag.current;if(!start||!event.buttons)return;const distance=start.x-event.clientX;if(Math.abs(distance)>5){start.moved=true;event.currentTarget.setPointerCapture(event.pointerId);event.currentTarget.scrollLeft=start.left+distance;}}}
      onPointerUp={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}}
      onPointerCancel={()=>{drag.current=null;}} onDragStart={event=>event.preventDefault()}
      onClickCapture={event=>{if(drag.current?.moved){event.preventDefault();event.stopPropagation();drag.current=null;}}}
      onWheel={event=>{if(Math.abs(event.deltaX)>0||event.shiftKey)stop();}}
      onFocusCapture={()=>{focused.current=true;}} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))focused.current=false;}}
      onKeyDown={event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();stop();if(event.key==='Home')event.currentTarget.scrollLeft=0;else if(event.key==='End')event.currentTarget.scrollLeft=group.current.offsetWidth-event.currentTarget.clientWidth;else moveBy((event.key==='ArrowLeft'?-1:1)*event.currentTarget.clientWidth*0.75);}}}>
      <div className="mt-track">{[false,true].map(copy=><div className="mt-group" ref={copy?undefined:group} key={String(copy)} aria-hidden={copy||undefined}>
        {items.map(item=><a className="mt-item" key={item.id} href={item.href} title={item.detail||item.note} tabIndex={copy?-1:undefined} target={item.href?.startsWith('https:')?'_blank':undefined} rel={item.href?.startsWith('https:')?'noopener noreferrer':undefined}><ItemContent item={item} compact/></a>)}
      </div>)}</div>
    </div>
    <div className="mt-controls">
      <button type="button" onClick={()=>setPaused(value=>!value)} disabled={reduced} aria-label={reduced?'已按系统偏好关闭自动滚动':paused?'播放行情滚动':'暂停行情滚动'} title={reduced?'已按系统偏好关闭自动滚动':paused?'播放':'暂停'} aria-pressed={paused||reduced} className="mt-play"><svg viewBox="0 0 24 24" aria-hidden="true">{paused||reduced?<path d="m8 5 11 7-11 7Z"/>:<path d="M7 5h3v14H7zm7 0h3v14h-3z"/>}</svg></button>
      <button type="button" className="mt-next" onClick={next} aria-label="下一组行情" title="下一组"><Arrow/></button>
      <button type="button" onClick={()=>setExpanded(true)} aria-label="展开行情与数据来源" title="全部行情与来源"><PlatformIcon type="news"/></button>
    </div>
    {expanded&&<Dialog title={`${LABELS[scope]} · 行情与来源`} className="mt-dialog" onClose={()=>setExpanded(false)}><p className="mt-explanation">行情按各自时点展示。股票涨跌较前收，加密涨跌为滚动 24 小时；ETF 溢价和基金限额保留各自口径。</p><div className="mt-details">{items.map(item=><a className="mt-detail" href={item.href} key={item.id} target={item.href?.startsWith('https:')?'_blank':undefined} rel={item.href?.startsWith('https:')?'noopener noreferrer':undefined}><ItemContent item={item}/><small>{item.detail||item.note}</small><Arrow external={item.href?.startsWith('https:')}/></a>)}</div></Dialog>}
  </section>;
}
