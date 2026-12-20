import { useState } from 'react';
import { Arrow, Emoji, Panel } from './PlatformUI.jsx';
import { subscribableHomeFunds } from './overview-model.js';
import { homeNews, upcomingHomeEvents } from './home-model.js';
import { formatPercent } from '../data/model.js';
import { usePublicSnapshot } from '../data/usePublicSnapshot.js';
import { selectStockQuotes, stockQuoteLabel } from '../data/stock-quotes.js';
import { useCryptoResource } from '../crypto/useCryptoResource.js';
import { newsPath } from '../crypto/market-model.js';
import { beijingTime, priceText } from '../crypto/crypto-model.js';
import HomeVisuals from './HomeVisuals.jsx';
import { PUBLIC_NEWS, QUOTES, OFFICIAL_EVENTS, SECTOR_STYLE, EXTRA_NAMES, NEWS_FETCHED_AT } from '../../stocks-preview/stock-model.js';
import { RESEARCH_EVENTS } from '../../stocks-preview/research-events.js';
import { eventTime } from '../../stocks-preview/event-helpers.js';
import { earningsCountdown } from '../../stocks-preview/earnings-countdown.js';
import { useCountdownClock } from '../../stocks-preview/useCountdownClock.js';
import { Icon } from '../../stocks-preview/StockPrimitives.jsx';
import { NAMES } from '../../stocks-preview/stock-content.js';
import { stockViewHref } from '../../stocks-preview/stock-routing.js';
import { COST_TOOL_SEO } from '../seo/seo-content.js';
import './home.css';

const CHANNELS = [['all','综合'],['stocks','美股'],['macro','宏观'],['crypto','Web3']];
const SECTORS = [
  {id:'ai_chip', symbols:['NVDA','AVGO']}, {id:'memory', symbols:['MU','WDC']},
  {id:'platform_cloud', symbols:['MSFT','AMZN']}, {id:'power_equipment', symbols:['VRT','ETN']},
];
const SYMBOLS = [...new Set(SECTORS.flatMap(s => s.symbols))];
const QUOTE_PATH = `/api/market/stock-quotes?symbols=${encodeURIComponent([...SYMBOLS].sort().join(','))}`;
const companyAssets = {
  NVDA: new URL('../../stocks-preview/assets/nvidia.ico', import.meta.url).href,
  AVGO: new URL('../../stocks-preview/assets/broadcom.png', import.meta.url).href,
  MU: new URL('../../stocks-preview/assets/micron.png', import.meta.url).href,
  MSFT: new URL('../../stocks-preview/assets/microsoft.ico', import.meta.url).href,
  AMZN: new URL('../../stocks-preview/assets/amzn.ico', import.meta.url).href,
  VRT: new URL('../../stocks-preview/assets/vrt.ico', import.meta.url).href,
};
const companyName = symbol => NAMES[symbol] || EXTRA_NAMES[symbol] || symbol;

function CompanyLogo({symbol}) {
  const [failed, setFailed] = useState(false);
  return <span className="wh-company-logo" aria-hidden="true">{companyAssets[symbol] && !failed ? <img src={companyAssets[symbol]} alt="" width="28" height="28" onError={() => setFailed(true)}/> : symbol.slice(0,2)}</span>;
}
function Change({value}) {
  return <span className={Number.isFinite(value) ? value > 0 ? 'wh-up' : value < 0 ? 'wh-down' : '' : ''}>{formatPercent(value)}</span>;
}
function Link({href, children, className=''}) {
  const external = /^https?:/.test(href);
  return <a className={className} href={href} {...(external ? {target:'_blank',rel:'noopener noreferrer'} : {})}>{children}<Arrow external={external}/></a>;
}
function SectionHeading({id, icon, title, description, href, link}) {
  return <header className="wh-section-heading" id={id}><div><h2><Emoji>{icon}</Emoji>{title}</h2><span>{description}</span></div><Link href={href}>{link}</Link></header>;
}
function NewsPanel({resource}) {
  const [channel,setChannel] = useState('all');
  const rows = homeNews(PUBLIC_NEWS,resource.data?.data?.items,channel,3);
  const cryptoNote = resource.error || resource.data?.status==='stale' ? 'Web3 上次快讯 · 更新待恢复' : 'Web3 复用已有快讯流';
  return <Panel title="市场动态" icon="📰" className="wh-news" action={<span className="wh-subtle">按板块选取已收录内容</span>}>
    <div className="wh-tabs" role="group" aria-label="首页资讯频道">{CHANNELS.map(([key,label])=><button key={key} data-channel={key} aria-pressed={channel===key} onClick={()=>setChannel(key)}>{label}</button>)}</div>
    <ol className="wh-news-list">{rows.map(row=><li key={row.id} data-channel={row.channel}><div className="wh-news-meta"><span className={`wh-tag wh-tag-${row.channel}`}><span aria-hidden="true">{row.channel==='stocks'?'📈':row.channel==='macro'?'🏛️':'🪙'}</span> {CHANNELS.find(([key])=>key===row.channel)?.[1]}</span><time dateTime={row.publishedAt} title={beijingTime(row.publishedAt,{full:true})}>{beijingTime(row.publishedAt)}</time>{row.archived&&<span className="wh-news-archive">已收录</span>}</div><Link href={row.url} className="wh-news-title">{row.title}</Link>{row.symbols.filter(symbol=>typeof symbol==='string').length>0&&<div className="wh-news-symbols" aria-label="关联标的">{row.symbols.filter(symbol=>typeof symbol==='string').slice(0,3).map(symbol=><span key={symbol}>{symbol}</span>)}</div>}</li>)}</ol>
    {!rows.length&&<p className="wh-empty">{resource.loading&&channel==='crypto'?'正在读取快讯…':'当前频道暂未收录内容。'}</p>}
    <div className="wh-panel-foot"><span>{channel==='crypto' ? cryptoNote : `美股资料收录于 ${beijingTime(NEWS_FETCHED_AT)}${channel==='all' ? ` · ${cryptoNote}` : ''}`}</span><Link href={channel==='crypto'?'/crypto?view=news':stockViewHref(channel==='macro'?'macro':'news')}>更多动态</Link></div>
  </Panel>;
}
function HomeAgenda({now}) {
  const events = upcomingHomeEvents(RESEARCH_EVENTS.filter(e=>e.kind!=='earnings'),now,3);
  const checkedDates = [...new Set(events.map(event=>event.checkedOn).filter(Boolean))].sort();
  const emoji = {fed:'🏛️',macro:'📊',market:'🗓️'};
  return <Panel title="近期事件" icon="📅" tone="purple" className="wh-agenda" action={<Link href="/stocks?view=events">事件日历</Link>}>
    <ul>{events.map(e=><li key={e.id}><span className={`wh-event-icon wh-tag-${e.kind}`} aria-hidden="true">{e.title.includes('PCE')?'🧺':e.title.includes('CPI')?'🛒':emoji[e.kind]||'📅'}</span><div><time dateTime={e.at||e.date}>{eventTime(e)}</time><Link href={e.url}>{e.title}</Link><small>{e.referencePeriod||e.source} · 官方日程</small></div></li>)}</ul>
    {!events.length&&<p className="wh-empty">尚未收录后续官方日程。</p>}
    {checkedDates.length>0&&<p className="wh-agenda-checked">日程核对日期 <time dateTime={checkedDates[0]}>{checkedDates[0]}</time>{checkedDates.length>1&&<> 至 <time dateTime={checkedDates.at(-1)}>{checkedDates.at(-1)}</time></>}</p>}
    <div className="wh-agenda-links">
      <Link className="wt-tone-purple" href={stockViewHref('macro')}><Emoji>🏛️</Emoji><span>宏观数据</span></Link>
      <Link className="wt-tone-teal" href="/stocks/earnings"><Emoji>📋</Emoji><span>财报日历</span></Link>
    </div>
  </Panel>;
}

const HOME_TOOLS = [
  { icon:'⚖️', tone:'blue', title:'产品对比', description:'比较基金费率、规模与跟踪误差', href:'/tools?view=compare' },
  { icon:'🧮', tone:'purple', title:'买入成本', description:'算清申购费、佣金与折溢价', href:COST_TOOL_SEO.path },
  { icon:'🌱', tone:'teal', title:'定投计算器', description:'估算本金和回报，倒推目标所需月投', href:'/tools?view=dca' },
];

function HomeTools() {
  return <Panel title="常用工具" icon="🧰" className="wh-home-tools" action={<Link href="/tools">全部工具</Link>}>
    <ul className="wh-tool-list">{HOME_TOOLS.map(tool => <li key={tool.href} className={`wt-tone-${tool.tone}`}>
      <Link className="wh-tool-entry" href={tool.href}><span className="wh-tool-icon"><Emoji>{tool.icon}</Emoji></span><span><b>{tool.title}</b><small>{tool.description}</small></span></Link>
    </li>)}</ul>
  </Panel>;
}

function StocksOverview({now}) {
  const resource = usePublicSnapshot(QUOTE_PATH,{interval:60000});
  const quotes = selectStockQuotes(SYMBOLS,resource.data,QUOTES,Boolean(resource.error),now);
  const events = upcomingHomeEvents(OFFICIAL_EVENTS,now,3);
  return <>
    <SectionHeading id="home-stocks" icon="📈" title="美股 · 公司与产业" description="沿着赛道看公司，沿着财报看变化" href={stockViewHref('sectors')} link="全部赛道"/>
    <Panel className="wh-stocks-panel"><div className="wh-sectors">{SECTORS.map(sector=>{const [name,icon,tone]=SECTOR_STYLE[sector.id];return <section key={sector.id} className={`wh-sector wt-tone-${tone}`}><Link className="wh-sector-title" href={stockViewHref('sectors',{sector:sector.id})}><span><Icon type={icon}/>{name}</span></Link>{sector.symbols.map(symbol=>{const quote=quotes[symbol];return <a className="wh-company-row" key={symbol} href={stockViewHref('companies',{symbol})}><CompanyLogo symbol={symbol}/><span className="wh-company-name"><b>{symbol}</b><small>{companyName(symbol)}</small></span><span className="wh-company-price"><b>{priceText(quote?.price)}</b><Change value={quote?.changePct}/></span><small className="wh-quote-stamp">{quote?`${beijingTime(quote.asOf,{full:true})} · ${stockQuoteLabel(quote)}`:'报价暂缺'}</small></a>;})}</section>;})}</div><p className="wh-note wh-sector-note">公司涨跌为常规交易时段；不同报价保留各自时间。</p></Panel>
    <div className="wh-earnings-strip"><div className="wh-earnings-intro"><span>📊 财报跟踪</span><b>下一次披露，看什么？</b><Link href={stockViewHref('earnings')}>财报日历</Link></div>{events.map(event=>{const countdown=earningsCountdown(event,now);return <a className="wh-earnings-item" href={stockViewHref('companies',{symbol:event.symbol,tab:'earnings'})} key={event.symbol}><div><CompanyLogo symbol={event.symbol}/><b>{companyName(event.symbol)} <small>{event.symbol}</small></b><span className={`wh-countdown wt-tone-${countdown.tone}`}>⏳ {countdown.label}</span></div><p>{countdown.target} · {countdown.schedule}</p><small>{event.symbol==='MU'?'关注 HBM 交付、存储定价与资本开支':'关注定制 AI 芯片、网络业务与下一季指引'}</small></a>;})}{!events.length&&<p className="wh-empty">尚未收录后续财报日程。</p>}</div>
  </>;
}

function ProductMap({funds}) {
  const groups=[
    {key:'nasdaq',title:'纳指基金',icon:'🧺',subtitle:'纳指相关 · 核对各产品跟踪标的',index:'NDX'},
    {key:'sp500',title:'标普基金',icon:'🌎',subtitle:'标普系列 · 区分宽基与行业指数',index:'SPX'},
    {key:'active',title:'主动管理基金',icon:'🔎',subtitle:'海外配置 · 主动管理'},
  ];
  return <>
    <SectionHeading icon="🧭" title="找到自己的基金研究入口" description="纳指、标普与主动管理，沿着不同方向继续研究" href="/indices" link="ETF 总览"/>
    <div className="wh-product-map">{groups.map(group=>{
      const rows=funds.filter(row=>row._category===group.key);
      const available=subscribableHomeFunds(rows,{category:group.key});
      return <Panel key={group.key} title={group.title} icon={group.icon} className={`wh-products-${group.key}`} action={<Link href={`/${group.key}`}>全部 {rows.length} 只</Link>}>
        <p className="wh-note">{group.subtitle}</p>
        {available.length > 0 && <div className="wh-product-availability"><span><i/>最近有效快照可申购 <b>{available.length}</b> 只</span><small>含限额产品</small></div>}
        <ul className="wh-product-list">{available.slice(0,2).map(model=><li key={model.code}><a href={model.href}><b>{model.name}</b><div className="wh-product-meta"><small>{model.code}</small><span className={`wh-subscription wh-subscription-${model.status}`}>{model.label}</span></div><div className="wh-product-quota"><span>代销 / 平台额度</span><strong>{model.limit}</strong></div><div className="wh-product-dates"><small>额度日期 {model.date}</small>{model.nav!==null&&model.navDate&&<small>净值 {model.nav.toFixed(4)} · {model.navDate}</small>}</div></a></li>)}</ul>
        {!available.length&&<p className="wh-empty">暂无已确认可申购的产品，可到完整列表核对。</p>}
        <div className="wh-panel-foot"><span>下单前核对实际渠道额度</span>{group.index?<Link href={`/etf/encyclopedia?index=${group.index}`}>指数百科</Link>:<Link href="/tools?view=compare">比较产品</Link>}</div>
      </Panel>;
    })}</div>
  </>;
}

export default function HomeAdditions({funds}) {
  const news=useCryptoResource(newsPath({channel:'main'}));
  const market=useCryptoResource('market');
  const now=useCountdownClock();
  return <div className="wh-home wh-additions">
    <SectionHeading icon="📰" title="市场动态与近期关注" description="把美股、宏观与 Web3 的已收录信息连接起来" href="/crypto" link="Web3 快讯"/>
    <div className="wh-main-grid wh-home-actions"><NewsPanel resource={news}/><HomeAgenda now={now}/></div>
    <ProductMap funds={funds}/>
    <StocksOverview now={now}/>
    <SectionHeading icon="🪙" title="Web3 · 我们的市场观察" description="在 BTC、ETH 行情之外，继续观察杠杆、情绪与长期周期" href="/crypto?view=market" link="完整加密行情"/>
    <HomeVisuals resource={market}/>
    <HomeTools/>
  </div>;
}
