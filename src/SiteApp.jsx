import { lazy, useEffect, useSyncExternalStore } from "react";
import { AuthProvider } from "./auth/AuthProvider.jsx";
import WiseLoginGate from "./auth/WiseLoginGate.jsx";
import { resolveLocalAuthBypass } from "./data/model.js";
import { LEARNING_ROUTE_META } from "./learn/learning-route-meta.js";
import { legacyDestination } from "./navigation/legacy-routes.js";
import { pageVisits, PAGE_NAVIGATION_EVENT } from "./navigation/page-navigation.js";
import DeferredPage from "./platform/DeferredPage.jsx";
import PlatformLayout from "./platform/PlatformLayout.jsx";
import { COST_TOOL_SEO, EARNINGS_SEO, MACRO_SEO } from "./seo/seo-content.js";
import { macroPageFromPath } from "../stocks-preview/macro-pages.js";
import { stockCompanyPageFromPath } from "../stocks-preview/company-seo.js";
import { cryptoAssetPageFromPath } from "./crypto/crypto-seo.js";
import "./platform/wiseticks-v2.css";
import "./platform/ui-tokens.css";
import "./product/product-monitoring.css";
import "./etf/etf-research.css";
import "./etf/etf-typography.css";
import "./platform/platform-header.css";

const Changelog = lazy(() => import('./changelog/Changelog.jsx'));
const MainApp = lazy(() => import("./App.jsx"));
const AdminPage = lazy(() => import("./App.jsx").then(({ AdminPage }) => ({ default: AdminPage })));
const CryptoPage = lazy(() => import("./crypto/CryptoPage.jsx"));
const IndexEncyclopedia = lazy(() => import("./etf/IndexEncyclopedia.jsx"));
const EtfLearningPage = lazy(() => import("./learn/EtfLearningPage.jsx"));
const LearningTopicPage = lazy(() => import("./learn/LearningTopicPage.jsx"));
const FuturesLearningPage = lazy(() => import("./learn/FuturesLearningPage.jsx"));
const LearningHubPage = lazy(() => import("./learn/LearningHubPage.jsx"));
const ProductDetailPage = lazy(() => import("./product/ProductDetailPage.jsx"));
const QDIIPage = lazy(() => import("./QDIIPage.jsx"));
const HoldPage = lazy(() => import("./hold/HoldPage.jsx"));
const StocksPage = lazy(() => import("./stocks/StocksPage.jsx"));
const IPOPage = lazy(() => import("./ipo/IPOPage.jsx"));
const ToolsPage = lazy(() => import("./tools/PublicTools.jsx"));

const LOCAL_AUTH_BYPASS = resolveLocalAuthBypass({
  isDev: import.meta.env.DEV,
  flag: import.meta.env.VITE_LOCAL_AUTH_BYPASS,
  hostname: typeof window === "undefined" ? "" : window.location.hostname,
});

function NoIndexShell({title,description,children}) {
  useEffect(()=>{
    document.title=title;
    const upsert=(selector,tag,attrs)=>{
      let node=document.head.querySelector(selector);
      if(!node){node=document.createElement(tag);document.head.appendChild(node);}
      Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,value));
    };
    upsert('meta[name="robots"]','meta',{name:"robots",content:"noindex,follow"});
    if(description) upsert('meta[name="description"]','meta',{name:"description",content:description});
  },[title,description]);
  return children;
}

function NotFoundPage() {
  useEffect(()=>{
    document.title="页面不存在 - WiseTicks";
    const upsert=(selector,tag,attrs)=>{
      let node=document.head.querySelector(selector);
      if(!node){node=document.createElement(tag);document.head.appendChild(node);}
      Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,value));
    };
    upsert('meta[name="robots"]','meta',{name:"robots",content:"noindex,follow"});
    upsert('meta[name="description"]','meta',{name:"description",content:"这个地址在 WiseTicks 上不存在。"});
    const canonical=document.head.querySelector('link[rel="canonical"]');
    if(canonical) canonical.remove();
  },[]);
  return (
    <main style={{maxWidth:720,margin:"80px auto",padding:"0 24px",fontFamily:'Inter,"PingFang SC","Microsoft YaHei",sans-serif',color:"#182238"}}>
      <p style={{color:"#2d68dc",fontWeight:800,fontSize:12,letterSpacing:".12em"}}>404</p>
      <h1 style={{fontSize:36,letterSpacing:"-0.04em"}}>页面不存在</h1>
      <p style={{color:"#667389",lineHeight:1.8}}>这个地址没有对应的页面。请回到首页，或从今日额度和今日溢价继续查看公开数据。</p>
      <p><a href="/" style={{color:"#2164d7"}}>回到首页</a> · <a href="/guide" style={{color:"#2164d7"}}>怎么买</a> · <a href="/today/qdii-limits" style={{color:"#2164d7"}}>今日额度</a> · <a href="/etf?sort=premium&direction=desc" style={{color:"#2164d7"}}>今日溢价</a></p>
    </main>
  );
}

export default function SiteApp({initialStocksPage}) {
  return <AuthProvider localBypass={LOCAL_AUTH_BYPASS}>
    <PlatformLayout>
      <AppRoutes initialStocksPage={initialStocksPage}/>
    </PlatformLayout>
  </AuthProvider>;
}

function LegacyPageRedirect({destination}){
  useEffect(()=>{
    window.history.replaceState(null,'',destination);
    window.dispatchEvent(new Event(PAGE_NAVIGATION_EVENT));
  },[destination]);
  return <main className="wt-main"><p role="status">正在打开合并后的页面… <a href={destination}>继续查看</a></p></main>;
}

function AppRoutes({initialStocksPage}) {
  const StockPage = initialStocksPage || StocksPage;
  const {pathname:path,visit}=useSyncExternalStore(pageVisits.subscribe,pageVisits.getSnapshot);
  const destination=legacyDestination(path,window.location.search);
  if(destination)return <LegacyPageRedirect destination={destination + window.location.hash}/>;
  if(path==='/changelog')return <DeferredPage><Changelog/></DeferredPage>;
  if(path==='/etf/encyclopedia')return <DeferredPage><IndexEncyclopedia/></DeferredPage>;
  if(path==="/hold" || path.startsWith("/hold/"))return <DeferredPage><HoldPage key={visit}/></DeferredPage>;
  if(path==="/crypto" || cryptoAssetPageFromPath(path))return <DeferredPage><CryptoPage/></DeferredPage>;
  if(path==="/tools")return <DeferredPage><ToolsPage key={visit}/></DeferredPage>;
  if(path===COST_TOOL_SEO.path)return <DeferredPage><ToolsPage key={visit} landing="cost"/></DeferredPage>;
  if(path==="/today/qdii-limits")return <DeferredPage><ToolsPage key={visit} landing="limits"/></DeferredPage>;
  if(path==="/stocks" || path===EARNINGS_SEO.path || path===MACRO_SEO.path || macroPageFromPath(path) || stockCompanyPageFromPath(path))return <DeferredPage><StockPage/></DeferredPage>;
  if(path==="/ipo" || path==="/ipo/history" || /^\/ipo\/(us|hk|cn)(?:\/[A-Za-z0-9][A-Za-z0-9._-]{0,127})?$/.test(path))return <DeferredPage><IPOPage key={path} path={path}/></DeferredPage>;
  if(path==="/learn/futures")return <DeferredPage><FuturesLearningPage key={visit}/></DeferredPage>;
  if(path==="/learn")return <DeferredPage><LearningHubPage/></DeferredPage>;
  if(LEARNING_ROUTE_META.some(page=>page.path===path))return <DeferredPage><LearningTopicPage path={path}/></DeferredPage>;
  if(path.startsWith("/learn/etf/articles/")) return <DeferredPage><EtfLearningPage path={path}/></DeferredPage>;
  const productMatch=path.match(/^\/(fund|etf)\/(\d{6})\/?$/);
  if(productMatch) return <DeferredPage><ProductDetailPage key={path} type={productMatch[1]} code={productMatch[2]}/></DeferredPage>;
  if(path==="/admin") return <DeferredPage><AdminPage/></DeferredPage>;
  if(path==="/login") return <NoIndexShell title="登录 - WiseTicks" description="登录后查看 QDII 估值。公开额度和溢价无需登录。"><WiseLoginGate><DeferredPage><MainApp localAuthBypass={LOCAL_AUTH_BYPASS}/></DeferredPage></WiseLoginGate></NoIndexShell>;
  if(path==="/qdii") return <NoIndexShell title="登录后查看 QDII 估值 - WiseTicks" description="登录后查看 QDII 估值。公开额度和溢价无需登录。"><WiseLoginGate title="登录后查看 QDII 估值"><DeferredPage><QDIIPage/></DeferredPage></WiseLoginGate></NoIndexShell>;
  const normalized=path.replace(/\/$/, "") || "/";
  const publicTabs=["/","/guide","/nasdaq","/sp500","/etf","/active","/watchlist","/onchain","/indices"];
  if(publicTabs.includes(normalized)) return <DeferredPage compact><MainApp localAuthBypass={LOCAL_AUTH_BYPASS}/></DeferredPage>;
  return <NotFoundPage/>;
}
