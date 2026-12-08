import { useEffect, useRef, useState } from 'react';
import { Arrow, Panel } from './PlatformUI.jsx';
import { homeLearningHref } from './home-learning-links.js';

// Verified against the public series directory on 2026-11-25. Covers: learning/SOURCES.txt.
const SERIES = [
  {slug:'nasdaq-investing',label:'纳指与标普',title:'纳指与标普：从入门到长期持有',tone:'blue',cover:'nasdaq-investing.webp',
    description:'认识指数、比较基金，把购买路径与长期投入串起来。',steps:['认识指数','选择产品','开始持有']},
  {slug:'us-stock-zero-to-one',label:'美股入门',title:'从 0 到 1，开始购买美股',tone:'purple',cover:'us-stock-zero-to-one.webp',
    description:'从账户准备、券商选择，到入金和第一笔交易。',steps:['账户准备','券商入金','第一笔交易']},
  {slug:'binance',label:'币安使用',title:'币安：从入门到使用',tone:'amber',cover:'binance.jpg',
    description:'综合开户教程已可读；注册认证、入金买币等分篇筹备中。',steps:['了解平台','开户认证','入金买币']},
  {slug:'hk-stock-funding',label:'港卡与券商',title:'港卡与券商开户入金指南',tone:'teal',cover:'hk-stock-funding.webp',
    description:'理清开户材料、账户费用，逐步核对银行与券商入金。',steps:['准备材料','开户核对','资金到账']},
];

export default function HomeLearningCarousel() {
  const [active,setActive]=useState(0);
  const [paused,setPaused]=useState(false);
  const [hovered,setHovered]=useState(false);
  const [focused,setFocused]=useState(false);
  const [available,setAvailable]=useState(false);
  const root=useRef(null),start=useRef(null),swiped=useRef(false);
  useEffect(()=>{
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible=false;
    const update=()=>setAvailable(visible&&!document.hidden&&!motion.matches);
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();},{threshold:0.2});
    observer.observe(root.current);
    document.addEventListener('visibilitychange',update);
    motion.addEventListener('change',update);
    return()=>{observer.disconnect();document.removeEventListener('visibilitychange',update);motion.removeEventListener('change',update);};
  },[]);
  const playing=available&&!paused&&!hovered&&!focused;
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setTimeout(()=>setActive(index=>(index+1)%SERIES.length),6500);
    return()=>window.clearTimeout(timer);
  },[playing,active]);
  const move=delta=>setActive(index=>(index+delta+SERIES.length)%SERIES.length);
  const pointerUp=event=>{
    if(!start.current)return;
    const dx=event.clientX-start.current.x,dy=event.clientY-start.current.y;
    start.current=null;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){swiped.current=true;setPaused(true);move(dx<0?1:-1);}
  };
  return <div ref={root} className="wh-learning-shell" role="region" aria-label="四条系统学习路线" aria-roledescription="轮播"
    onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)}
    onFocusCapture={()=>setFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
    <Panel title="从这里开始学习" icon="📚" className={`wh-learning wh-learning-${SERIES[active].tone}`}
      action={<a href={homeLearningHref('/articles?view=series')} target="_blank" rel="noopener noreferrer">全部专栏<Arrow external/></a>}>
      <div className="wh-learning-viewport" onPointerDown={event=>{if(event.pointerType==='touch'){swiped.current=false;start.current={x:event.clientX,y:event.clientY};}}}
        onPointerUp={pointerUp} onPointerCancel={()=>{start.current=null;}}
        onClickCapture={event=>{if(swiped.current){event.preventDefault();swiped.current=false;}}}>
        <div className="wh-learning-track" style={{transform:`translateX(-${active*100}%)`}} aria-live={playing?'off':'polite'}>
          {SERIES.map((series,index)=><article key={series.slug} className={`wh-learning-slide wh-learning-${series.tone}`} inert={index!==active} aria-hidden={index!==active} aria-label={`${index+1} / ${SERIES.length}`} aria-roledescription="幻灯片">
            <a href={homeLearningHref(`/articles/series/${series.slug}`)} target="_blank" rel="noopener noreferrer">
              <div className="wh-learning-cover"><img src={`/wiseticks/learning/${series.cover}`} alt="" width="640" height="360" loading="lazy" decoding="async"/></div>
              <h3>{series.title}</h3><p>{series.description}</p>
              <div className="wh-learning-steps">{series.steps.map((step,i)=><span key={step}>{i>0&&<i aria-hidden="true">›</i>}{step}</span>)}</div>
              <span className="wh-learning-cta">{series.slug==='binance'?'查看综合教程':'进入学习专栏'}<Arrow external/></span>
            </a>
          </article>)}
        </div>
      </div>
      <div className="wh-learning-controls">
        <button type="button" className="wh-carousel-arrow is-prev" aria-label="上一个专栏" onClick={()=>move(-1)}><Arrow/></button>
        <div className="wh-learning-dots" role="group" aria-label="选择学习专栏">{SERIES.map((series,index)=><button key={series.slug} type="button" aria-label={series.label} aria-pressed={active===index} onClick={()=>setActive(index)}><span/></button>)}</div>
        <span className="wh-learning-count">{String(active+1).padStart(2,'0')} / 04</span>
        <button type="button" className="wh-carousel-arrow" aria-label="下一个专栏" onClick={()=>move(1)}><Arrow/></button>
        <button type="button" className="wh-carousel-pause" aria-label={paused?'开启自动轮播':'暂停自动轮播'} aria-pressed={paused} onClick={()=>setPaused(value=>!value)}>{paused?'▶':'Ⅱ'}</button>
      </div>
    </Panel>
  </div>;
}
