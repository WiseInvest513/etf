import {useMarketDate} from './useCountdownClock.js';
import { lazy,Suspense,useState,useEffect,useLayoutEffect,useRef } from 'react';
import { Arrow, Dialog, Panel } from '../src/platform/PlatformUI.jsx';
import DeferredPage from '../src/platform/DeferredPage.jsx';
import { VIEWS, CHANNELS, NEWS } from './stock-content.js';
import { CompanyButton, CompanyMark, Icon, Note, TextButton } from './StockPrimitives.jsx';
import EarningsWorkspace from './EarningsWorkspace.jsx';
import {useMacroSnapshot} from './useMacroSnapshot.js';
import {useStockRoute,navigateStock} from './useStockRoute.js';
import {stockViewHref} from './stock-routing.js';
import {getStockCompanyPage} from './company-seo.js';
import {STOCK_CALENDAR_VIEW} from '../src/platform/platform-model.js';
import {EARNINGS_SEO,MACRO_SEO} from '../src/seo/seo-content.js';
import {NEXT_EVENTS} from './research-events.js';
import {eventTime} from './event-helpers.js';
import catalog from './taxonomy.json';
import {PUBLIC_NEWS,NEWS_FETCHED_AT,dateTime,OFFICIAL_EVENTS,SECTOR_STYLE,sectorChange} from './stock-model.js';
import {Change} from './StockQuotes.jsx';
import {useStockQuotes} from '../src/data/useStockQuotes.js';

const MacroWorkspace = lazy(() => import('./MacroWorkspace.jsx'));
const SectorWorkspace = lazy(() => import('./SectorWorkspace.jsx'));
const CompaniesWorkspace = lazy(() => import('./CompaniesWorkspace.jsx'));
const EventsWorkspace = lazy(() => import('./EventsWorkspace.jsx'));
const ObservationsWorkspace = lazy(() => import('./ObservationsWorkspace.jsx'));
const PreviewDialog = lazy(() => import('./StockDialogs.jsx'));

const CHANNEL_TONE={all:'blue',macro:'amber',company:'purple',earnings:'teal',wise:'amber'};
const SECTOR_PREVIEW=[
  {id:'ai_chip',label:'AI 芯片',icon:'chip',tone:'purple'},
  {id:'memory',label:'HBM 存储',icon:'memory',tone:'teal'},
  {id:'platform_cloud',label:'云与平台',icon:'cloud',tone:'blue'},
  {id:'power_equipment',label:'电力与散热',icon:'power',tone:'amber'},
];

export default function StocksPreview() {
  const route=useStockRoute(),view=route.view;
  const {quotes}=useStockQuotes();
  const today=useMarketDate();
  const viewTabs=useRef(null);
  useLayoutEffect(()=>{const nav=viewTabs.current,selected=nav?.querySelector('[aria-pressed=true],[aria-current=page]');if(!selected)return;const n=nav.getBoundingClientRect(),s=selected.getBoundingClientRect();if(s.left<n.left||s.right>n.right)nav.scrollLeft+=s.left-n.left-(nav.clientWidth-s.width)/2;},[view]);
  useEffect(()=>{const company=view==='companies'?getStockCompanyPage(route.symbol):undefined;document.title=company?.title||(view==='earnings'?EARNINGS_SEO.title:view==='macro'?(route.indicator||MACRO_SEO).title:`${route.symbol?route.symbol+' · ':''}${VIEWS.find(([key])=>key===view)?.[1]||'事件日历'} · 美股 - WiseTicks`);},[view,route.symbol,route.indicator]);
  const [channel,setChannel]=useState('all');
  const [query,setQuery]=useState('');
  const [filterOpen,setFilterOpen]=useState(false);
  const [dialog,setDialog]=useState(null);
  const macroSnapshot=useMacroSnapshot(view==='macro'||view==='events'||dialog?.type==='macro');
  useEffect(()=>{const close=()=>setDialog(null);window.addEventListener('popstate',close);return()=>window.removeEventListener('popstate',close);},[]);
  const sectorId=route.sector;
  const [feedMode,setFeedMode]=useState('新闻');
  const go=(key,params={},options={})=>{setDialog(null);navigateStock(key,params,options);};
  const openDedicatedView=(event,key)=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    go(key);
  };
  const openCompany=(symbol,tab='overview',event=null)=>setDialog({type:'company',symbol,tab,event});
  const goSector=(id,product)=>go('sectors',{sector:id,product});
  const openProfile=(symbol,tab='overview')=>go('companies',{symbol,tab});
  const openEvent=(event,zone='Asia/Shanghai')=>setDialog({type:'event',event,zone});
  const openMacro=(key,zone)=>setDialog({type:'macro',key,zone});
  const chooseChannel=key=>{setChannel(key);setQuery('');};
  const filtered=view==='news'&&NEWS.filter(x=>(channel==='all'||x.channel===channel)&&`${x.title} ${x.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase()));
  const headlines=view==='news'&&PUBLIC_NEWS.filter(n=>(channel==='all'||n.channel===channel)&&`${n.title} ${n.titleZh||''} ${n.symbols.join(' ')}`.toLowerCase().includes(query.toLowerCase()));

  return <main className="wt-main crypto-workspace stocks-preview">
    <div className="cn-topbar">
      <div ref={viewTabs} className="wt-section-tabs sp-view-tabs" role="group" aria-label="美股内容视图">
        {VIEWS.map(([key,label])=>key==='earnings'||key==='macro'?
          <a key={key} href={stockViewHref(key)} aria-current={view===key?'page':undefined} onClick={event=>openDedicatedView(event,key)}><Icon type={key}/>{label}</a>:
          <button key={key} aria-pressed={view===key} onClick={()=>go(key)}><Icon type={key}/>{label}</button>)}
      </div>
      <button className="wt-button sp-event-entry" aria-pressed={view==='events'} onClick={()=>go(STOCK_CALENDAR_VIEW[0])}><Icon type="calendar"/>{STOCK_CALENDAR_VIEW[1]}</button>
      <TextButton onClick={()=>setDialog({type:'model'})}>内容模型 <Arrow/></TextButton>
    </div>

    {view==='news' ? <div className="cn-news-layout">
      <aside className="cn-channels sp-news-channels" aria-label="美股快讯频道">
        <header className="cn-channel-heading"><h2>频道</h2><span>内容分类</span></header>
        <nav><div className="cn-channel-group">
          {CHANNELS.map(([key,label,icon])=><button key={key} aria-pressed={channel===key} onClick={()=>chooseChannel(key)}>
            <span className={`cn-channel-mark sp-channel-mark wt-tone-${CHANNEL_TONE[key]}`}>{key==='all'?<img src="/learn/etf/wise-etf-mark.svg" width="26" height="26" alt=""/>:<Icon type={icon}/>}</span><span className="cn-channel-name">{label}</span>
          </button>)}
        </div></nav>
        <div className="sp-watched-companies">
          <header><h2>重点公司</h2><TextButton onClick={()=>go('companies')}>全部 <Arrow/></TextButton></header>
          {['NVDA','MSFT','AVGO','MU'].map(symbol=><CompanyButton key={symbol} symbol={symbol} onClick={openCompany}/>)}
        </div>
        <div className="sp-connected-links">
          <span>研究与实操</span>
          <a href="/indices"><Icon type="earnings"/>ETF 与指数<Arrow/></a>
          <a href="/tools?view=paths&category=stocks"><Icon type="tools"/>购买路径与成本<Arrow/></a>
          <a href="/learn/stocks"><Icon type="learn"/>美股入门学习<Arrow/></a>
        </div>
      </aside>

      <section className="cn-feed-panel sp-feed">
        <header className="cn-feed-header">
          <div className="sp-feed-heading"><h1>{channel==='all'?'美股快讯':CHANNELS.find(x=>x[0]===channel)[1]}</h1><div className="sp-feed-mode" role="group" aria-label="新闻内容类型">{['新闻','内容示例'].map(label=><button key={label} aria-pressed={feedMode===label} onClick={()=>setFeedMode(label)}>{label}</button>)}</div></div>
          <button className="cn-search-toggle" aria-label="搜索与筛选" aria-expanded={filterOpen} aria-controls="stock-news-filters" onClick={()=>setFilterOpen(!filterOpen)}><Icon type="search"/><span>搜索</span></button>
        </header>
        {filterOpen&&<div className="cn-filters" id="stock-news-filters"><input className="wt-input" aria-label="搜索美股内容" placeholder="搜索公司、赛道或关键词" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<TextButton onClick={()=>setQuery('')}>清除</TextButton>}</div>}
        <div className="sp-news-list">
          {feedMode==='新闻'?headlines.slice(0,16).map(n=><article key={n.id} className="sp-public-news"><div className="sp-public-news-time">{n.datePrecision==='day'?n.publishedAt:dateTime(n.publishedAt)}<span>{n.datePrecision==='day'?'发布日期':'北京'}</span></div><div><a href={n.url} target="_blank" rel="noreferrer"><h3 title={n.title}>{n.titleZh||n.title}</h3><Arrow external/></a><div className="sp-public-news-meta"><span>{n.source}</span>{n.symbols.map(s=><button key={s} onClick={()=>openCompany(s)}>{s}</button>)}<span>{n.channel==='macro'||n.channel==='earnings'?'官方发布':n.titleZh?'标题译文':'新闻标题'}</span></div></div></article>):filtered.map(item=><NewsRow key={item.id} item={item} onOpen={()=>setDialog({type:'story',item})} onRelated={()=>item.sector?goSector(item.sector):go(item.destination)}/>)}
          {!(feedMode==='新闻'?headlines:filtered).length&&(channel==='wise'?<div className="sp-wise-feed-entry"><Icon type="observations"/><h2>从信息继续到观察</h2><p>查看盘前清单、收盘统计与公司持续跟踪。研究底稿与新闻分开展示。</p><button className="wt-button" onClick={()=>go('observations')}>进入 Wise 观察<Arrow/></button></div>:<p className="cm-empty">本次快照没有匹配内容，可切换频道或查看内容示例。</p>)}
        </div>
        <div className="sp-feed-foot">{feedMode==='新闻'?`标题快照采集于 ${dateTime(NEWS_FETCHED_AT)} 北京时间；保留原文链接。`:'以上为栏目内容示例，非新闻。'}<TextButton onClick={()=>setDialog({type:'model'})}>内容结构 <Arrow/></TextButton></div>
      </section>

      <aside className="cn-observation-sidebar" aria-label="美股关注">
        <Panel title="事件日历" tone="amber" action={<TextButton onClick={()=>go('events')}>全部 <Arrow/></TextButton>}>
          <div className="sp-home-event-list">{NEXT_EVENTS.filter(e=>(e.kind==='macro'||e.kind==='fed')&&(e.endDate||e.date)>=today).slice(0,2).map(e=><button key={e.id} onClick={()=>openEvent(e)}><Icon type="calendar"/><span><b>{e.title}</b><small>{eventTime(e)}</small></span><Arrow/></button>)}</div>
        </Panel>
        <Panel title="科技财报" tone="teal" action={<TextButton onClick={()=>go('earnings')}>全部 <Arrow/></TextButton>}>
          <div className="sp-side-companies">{OFFICIAL_EVENTS.map(x=><div key={x.symbol}><CompanyButton symbol={x.symbol} onClick={s=>openCompany(s,'earnings',x)}/><small>{x.date.slice(5)} 美东</small></div>)}</div>
        </Panel>
        <Panel title="精选赛道" tone="purple" action={<TextButton onClick={()=>go('sectors')}>全部 <Arrow/></TextButton>}>
          <div className="sp-side-sectors">{SECTOR_PREVIEW.map(item=>{
            const sector=catalog.sectors.find(x=>x.id===item.id);
            return <button key={item.id} onClick={()=>goSector(item.id)}><span className={`sp-sector-icon wt-tone-${item.tone}`}><Icon type={SECTOR_STYLE[item.id][1]}/></span><span><b>{item.label}</b><small>等权快照 · {sectorChange(sector.primary_symbols,quotes).date?.slice(5)||'日期暂缺'}</small></span><Change value={sectorChange(sector.primary_symbols,quotes).value}/></button>;
          })}</div>
        </Panel>
        <Panel title="Wise 观察" tone="teal"><button className="sp-observation-side-link" onClick={()=>go('observations',{mode:'专题跟踪',topic:'memory'})}><span><b>存储增长，如何继续验证？</b><small>美光财报基线与下一次观察条件</small></span><Arrow/></button></Panel>
      </aside>
    </div> : view==='earnings' ? <EarningsWorkspace openCompany={openCompany} openEarnings={(company,status)=>setDialog({type:'earnings',company,status})} goSector={goSector}/>
    : <DeferredPage compact>
      {view==='macro' ? <MacroWorkspace key={route.indicator?.slug} indicator={route.indicator} openMacro={openMacro} go={go} snapshot={macroSnapshot}/>
      : view==='sectors' ? <SectorWorkspace sectorId={sectorId} productId={route.product} setSectorId={id=>go('sectors',{sector:id},{scroll:false,replace:true})} openCompany={openCompany} go={go} onNews={()=>{chooseChannel('company');go('news');}}/>
      : view==='companies' ? <CompaniesWorkspace route={route} go={go} goSector={goSector} openCompany={openCompany} openEvent={openEvent}/>
      : view==='events' ? <EventsWorkspace route={route} go={go} openEvent={openEvent} macroSnapshot={macroSnapshot}/>
      : <ObservationsWorkspace route={route} go={go} goSector={goSector} openEvent={openEvent}/>}
    </DeferredPage>}

    <div className="sp-prototype-foot"><Note>{view==='earnings'?'财报日程读取 Nasdaq 批量快照，公司公告用于确认；保留来源、更新时间与缺失提示。':view==='macro'?'宏观读取已核验快照，保留来源、统计参考期与采集状态。':'行情保留共享缓存与历史归档标识，事件日历与新闻保留各自核验日期。'}基金持仓读取现有接口，保留披露日期与权限。</Note><TextButton onClick={()=>setDialog({type:'model'})}>内容模型 <Arrow/></TextButton></div>
    {dialog&&<Suspense fallback={<Dialog title="正在加载详情…" className="sp-dialog" onClose={()=>setDialog(null)}/>}>
      <PreviewDialog dialog={dialog} close={()=>setDialog(null)} go={go} goSector={goSector} openCompany={openCompany} openProfile={openProfile} openMacro={openMacro} macroSnapshot={macroSnapshot}/>
    </Suspense>}
  </main>;
}

function NewsRow({item,onOpen,onRelated}) {
  const tone=CHANNEL_TONE[item.channel];
  const icon=item.id==='pce'?'earnings':item.channel==='macro'?'macro':item.channel==='company'?'chip':'recap';
  return <article className={`cn-story sp-news-row wt-tone-${tone}`}>
    <div className="sp-news-identity">{item.symbol?<CompanyMark symbol={item.symbol}/>:<Icon type={icon}/>}<span>{item.channel==='company'?'产业观察':item.category}</span></div>
    <div className="cn-story-content">
      <div className="cn-story-heading"><h3><button className="cn-story-title" onClick={onOpen}>{item.title}</button></h3><button className="cn-story-open sp-open" aria-label={`查看内容示例：${item.title}`} onClick={onOpen}><Arrow/></button></div>
      {item.id==='infra'&&<div className="sp-industry-path" aria-label="产业链关联示意"><span className="wt-tone-purple"><Icon type="chip"/>GPU</span><Arrow/><span className="wt-tone-blue"><Icon type="sectors"/>数据中心</span><Arrow/><span className="wt-tone-teal"><Icon type="power"/>电力与散热</span></div>}
      <p className="cn-excerpt">{item.text}</p>
      <div className="cn-story-links"><span className="sp-content-tag">{item.tags[0]}</span><span className="sp-related-topic">{item.tags[1]}</span><TextButton onClick={onRelated}>{item.label}<Arrow/></TextButton></div>
    </div>
  </article>;
}
