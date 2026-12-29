import { lazy,Suspense,useEffect,useRef,useState,useSyncExternalStore } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { currentReturnTo } from '../auth/auth-client.js';
import { pageVisits, navigateWithinSite } from '../navigation/page-navigation.js';
import { PRIMARY_NAV,ETF_NAV,IPO_NAV,HOLD_NAV,CRYPTO_VIEWS,SECTION_NAV_ICONS,TOOL_LINKS,PLATFORM_PAGE_META,PLATFORM_ROUTE_META,activeSection } from './platform-model.js';
import {currentCryptoView,subscribeCryptoView} from '../crypto/crypto-navigation.js';
import { HOME_SEO, SITE_ORIGIN } from '../seo/seo-content.js';
import { stockCompanyPageFromPath } from '../../stocks-preview/company-seo.js';
import { CRYPTO_ASSET_PAGES, cryptoAssetPageFromPath } from '../crypto/crypto-seo.js';
import { assetStructuredData, homeStructuredData, platformWebPageStructured } from '../seo/asset-structured.js';
import { Arrow,Dialog,Emoji } from './PlatformUI.jsx';
import PlatformFooter from './PlatformFooter.jsx';
import MarketTicker from './MarketTicker.jsx';
import WiseWordmark from './WiseWordmark.jsx';
import {tickerScope} from './market-ticker-model.js';
import './platform.css';
import './section-tabs.css';
import {Appearance, useAppearance} from './appearance.js';
import './appearance.css';
import PlatformIcon from './PlatformIcon.jsx';
import productCatalog from '../../catalog/products.v1.json';

const INTERNAL_PATHS=new Set(['/',...PRIMARY_NAV.map(([,href])=>href),...ETF_NAV.map(([,href])=>href),...IPO_NAV.map(([,href])=>href),...HOLD_NAV.map(([,href])=>href),...PLATFORM_ROUTE_META.map(page=>page.path)]);
const cryptoViewHref = key => key === 'analysis' ? CRYPTO_ASSET_PAGES[0].path : `/crypto?view=${key}`;
const searchEntries=[...PRIMARY_NAV,...ETF_NAV,...IPO_NAV,...HOLD_NAV,...CRYPTO_VIEWS.map(([key,label])=>[`Web3 · ${label}`,cryptoViewHref(key)]),...TOOL_LINKS.map(i=>[i.title,i.href])];
const PlatformAccount=lazy(()=>import('./PlatformAccount.jsx'));
export default function PlatformLayout({children}) {
  const {pathname}=useSyncExternalStore(pageVisits.subscribe,pageVisits.getSnapshot);
  const cryptoView=useSyncExternalStore(subscribeCryptoView,currentCryptoView);
  const {user,loading,login}=useAuth();
  const [menu,setMenu]=useState(false),[dialog,setDialog]=useState(null),[query,setQuery]=useState(''),[channel,setChannel]=useState('wechat');
  const section=activeSection(pathname);
  const stockCompany = stockCompanyPageFromPath(pathname);
  const cryptoAsset = cryptoAssetPageFromPath(pathname);
  const assetPage = stockCompany || cryptoAsset;
  const tickerPath = stockCompany ? '/stocks' : cryptoAsset ? '/crypto' : pathname;
  const marketScope=tickerScope(tickerPath,section);
  const detailCode=pathname.match(/^\/(?:fund|etf)\/(\d{6})$/)?.[1];
  const detailProduct=detailCode?productCatalog.products.find(product=>product.code===detailCode):null;
  const secondaryPath=detailProduct?.product_type==='etf'?'/etf':detailProduct?.categories.includes('us_active')?'/active':detailProduct?.categories.includes('nasdaq_passive')?'/nasdaq':detailProduct?.categories.includes('sp500_passive')?'/sp500':pathname;
  const ipoSection=pathname.match(/^\/ipo\/(us|hk|cn)(?:\/|$)/)?.[1];
  const ipoPath=ipoSection?`/ipo/${ipoSection}`:pathname;
  const holdPath=pathname.startsWith('/hold/institutions')?'/hold/institutions'
    :/^\/hold\/(?:people|celebrities)(?:\/|$)/.test(pathname)?'/hold'
    :pathname.startsWith('/hold/companies')||pathname==='/hold'&&new URLSearchParams(location.search).has('symbol')?'/hold/companies':pathname;
  const themed=section==='持仓'||section==='IPO'||section==='更新日志';
  const {dark,toggle}=useAppearance(themed);
  const themeButton=themed&&<button type="button" className="wt-icon-button wt-theme" onClick={toggle} aria-label={dark?'切换浅色':'切换深色'} title={dark?'切换浅色':'切换深色'}><PlatformIcon type={dark?'sun':'moon'}/></button>;
  const secondaryRef=useRef(null);
  useEffect(()=>{
    const rail=secondaryRef.current,target=rail?.querySelector('[aria-current=page]');
    if(!target)return;
    const reveal=()=>{
      const bounds=rail.getBoundingClientRect(),item=target.getBoundingClientRect();
      if(item.left<bounds.left+5)rail.scrollLeft-=bounds.left+5-item.left;
      else if(item.right>bounds.right-5)rail.scrollLeft+=item.right-bounds.right+5;
    };
    reveal();
    const resize=new ResizeObserver(reveal);
    resize.observe(rail);
    return()=>resize.disconnect();
  },[secondaryPath,cryptoView,holdPath,ipoPath]);
  useEffect(()=>{
    const meta=assetPage || PLATFORM_ROUTE_META.find(item=>item.path===pathname) || (pathname==='/'?HOME_SEO:null);
    if(!meta)return;
    document.title=meta.title;
    const tags=[['meta[name="description"]','meta',{name:'description',content:meta.description}],['meta[property="og:title"]','meta',{property:'og:title',content:meta.title}],['meta[property="og:description"]','meta',{property:'og:description',content:meta.description}],['meta[property="og:url"]','meta',{property:'og:url',content:`${SITE_ORIGIN}${meta.path}`}],['meta[name="robots"]','meta',{name:'robots',content:meta.robots||'index,follow'}],['link[rel="canonical"]','link',{rel:'canonical',href:`${SITE_ORIGIN}${meta.path}`}],['meta[name="twitter:title"]','meta',{name:'twitter:title',content:meta.title}],['meta[name="twitter:description"]','meta',{name:'twitter:description',content:meta.description}]];
    for(const [selector,tag,attrs] of tags){const node=document.head.querySelector(selector)||document.createElement(tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,value);if(!node.isConnected)document.head.append(node);}
    // These pages use the same schema on a direct load and a client-side visit.
    // Specialised products, articles and IPO details keep their own metadata.
    const isHome=pathname==='/', isPlatform=PLATFORM_PAGE_META.some(page=>page.path===meta.path);
    if (!assetPage && !isHome && !isPlatform) return;
    const marker = assetPage ? 'data-wise-asset-detail' : isHome ? 'data-wise-home' : 'data-wiseticks-platform';
    const structured = assetPage ? assetStructuredData(assetPage) : isHome ? homeStructuredData(meta) : platformWebPageStructured(meta);
    const schema = document.head.querySelector(`script[${marker}]`) || document.createElement('script');
    document.head.querySelectorAll('script[type="application/ld+json"]').forEach(node=>{if(node!==schema)node.remove();});
    schema.type='application/ld+json';
    schema.setAttribute(marker,'true');
    schema.textContent=JSON.stringify(structured);
    if (!schema.isConnected) document.head.append(schema);
    return ()=>schema.remove();
  },[pathname,assetPage]);
  const onNavigation=e=>{
    const anchor=e.target.closest('a[href]');
    if(!anchor||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||anchor.target||anchor.download)return;
    const url=new URL(anchor.href);
    if((section==='持仓'&&url.pathname===pathname&&location.search)||url.origin!==location.origin||!INTERNAL_PATHS.has(url.pathname)||url.hash||url.search)return;
    e.preventDefault();setMenu(false);setDialog(null);navigateWithinSite(url.pathname);window.scrollTo({top:0,behavior:'instant'});
  };
  return <div className={`wt-platform${section==='ETF'?' wt-section-etf':''}${dark?' wt-night':''}`} onClick={onNavigation}>
    <a className="wt-skip" href="#wt-content">跳到内容</a>
    <header className="wt-header"><div className="wt-header-inner"><a className="wt-wordmark" href="/" aria-label="WiseTicks 首页"><img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="30" height="30" alt=""/><WiseWordmark/></a>
      <nav className="wt-primary-nav" aria-label="主导航">{PRIMARY_NAV.map(([label,href])=><a key={label} href={href} aria-current={section===label?'page':undefined}>{label}</a>)}</nav>
      <div className="wt-mobile-actions">{themeButton}<button className="wt-button wt-primary" onClick={()=>user?setDialog('account'):login(currentReturnTo())}>{user?'我的账号':'登录'}</button><button className="wt-icon-button" aria-label="更多入口" aria-expanded={menu} aria-controls="wt-header-utilities" onClick={()=>setMenu(v=>!v)}>☰</button></div>
      <div className={`wt-utilities ${menu?'is-open':''}`} id="wt-header-utilities">
        {themeButton}
        <button className="wt-icon-button" aria-label="搜索网站内容" onClick={()=>setDialog('search')}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.7"/><path d="m15 15 6 6" stroke="currentColor" strokeWidth="1.7"/></svg></button>
        <a className="wt-button wt-vip" href="https://vip.wise-invest.org/join" target="_blank" rel="noopener noreferrer"><Emoji>👑</Emoji>加入 VIP</a>
        <button className="wt-button" onClick={()=>{if(window.WiseCommunityPopup){window.WiseCommunityPopup.open();}else{window.dispatchEvent(new Event('wise-community:opening'));setDialog('community');}}}><Emoji>💬</Emoji>加入群聊</button>
        <button className="wt-button wt-primary wt-desktop-account" disabled={loading} onClick={()=>user?setDialog('account'):login(currentReturnTo())}>{loading?'确认登录中…':user?user.name||'我的账号':'登录 / 注册'}</button>
      </div>
    </div></header>
    {section==='ETF'&&<nav className="wt-secondary-nav" aria-label="ETF 栏目"><div className="wt-secondary-inner wt-section-tabs" ref={secondaryRef}>{ETF_NAV.map(([label,href])=><a key={href} href={href} aria-current={secondaryPath===href?'page':undefined}><PlatformIcon type={SECTION_NAV_ICONS[href]}/>{label}</a>)}</div></nav>}
    {section==='Web3'&&<nav className="wt-secondary-nav" aria-label="Web3 栏目"><div className="wt-secondary-inner wt-section-tabs" ref={secondaryRef}>{CRYPTO_VIEWS.map(([key,label])=><a key={key} href={cryptoViewHref(key)} aria-current={cryptoView===key?'page':undefined}><PlatformIcon type={SECTION_NAV_ICONS[key]}/>{label}</a>)}</div></nav>}
    {section==='IPO'&&<nav className="wt-secondary-nav" aria-label="IPO 栏目"><div className="wt-secondary-inner wt-section-tabs" ref={secondaryRef}>{IPO_NAV.map(([label,href])=><a key={href} href={href} aria-current={ipoPath===href?'page':undefined}><PlatformIcon type={SECTION_NAV_ICONS[href]}/>{label}</a>)}</div></nav>}
    {section==='持仓'&&<nav className="wt-secondary-nav" aria-label="持仓栏目"><div className="wt-secondary-inner wt-section-tabs" ref={secondaryRef}>{HOLD_NAV.map(([label,href])=><a key={href} href={href} aria-current={holdPath===href?'page':undefined}><PlatformIcon type={SECTION_NAV_ICONS[href]}/>{label}</a>)}</div></nav>}
    <div id="wt-content" className={`wt-route wt-section-${section==='ETF'?'etf':section==='工具'?'tools':section==='学习'?'learn':'other'}`}>{marketScope&&<MarketTicker key={`${marketScope}:${tickerPath}`} scope={marketScope} path={tickerPath}/>} <Appearance.Provider value={dark}>{children}</Appearance.Provider></div>
    <PlatformFooter/>
    {dialog==='search'&&<Dialog title="查找内容与工具" onClose={()=>setDialog(null)}><input className="wt-input" aria-label="搜索栏目与工具" placeholder="搜索 ETF、汇率、学习…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="wt-dialog-links">{searchEntries.filter(([label])=>label.includes(query)).filter(([,href],index,all)=>all.findIndex(([,target])=>target===href)===index).map(([label,href])=><a key={href} href={href}>{label}<Arrow/></a>)}</div></Dialog>}
    {dialog==='account'&&<Suspense fallback={null}><PlatformAccount onClose={()=>setDialog(null)}/></Suspense>}
    {dialog==='community'&&<Dialog title="加入我们的社群" onClose={()=>{setDialog(null);window.dispatchEvent(new Event('wise-community:closed'));}}><div className="wt-tabs" role="group" aria-label="社群渠道">{[['wechat','微信群聊'],['telegram','Telegram']].map(([key,label])=><button key={key} onClick={()=>setChannel(key)} aria-pressed={channel===key}>{label}</button>)}</div><img className="wt-community-qr" src={channel==='wechat'?'/草料图片.png':'/电报图片.png'} alt={channel==='wechat'?'微信群聊二维码':'Telegram 群聊二维码'}/>{channel==='telegram'&&<a className="wt-button wt-primary" href="https://t.me/WiseInvest513Chat" target="_blank" rel="noopener noreferrer">打开 Telegram 群聊<Arrow external/></a>}</Dialog>}
  </div>;
}
