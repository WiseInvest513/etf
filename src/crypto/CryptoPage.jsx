import { lazy, Suspense, useEffect, useState } from 'react';
import { Arrow, Panel } from '../platform/PlatformUI.jsx';
import { currentCryptoView, CRYPTO_NAVIGATION_EVENT } from './crypto-navigation.js';
import { useCryptoResource } from './useCryptoResource.js';
import { newsPath } from './market-model.js';
import MarketDashboard from './MarketDashboard.jsx';
import { ObservationSidebar } from './MarketObservations.jsx';
import { ChannelNavigation, NewsStream, NewsStreamContent } from './NewsMonitor.jsx';
import { NEWS_CHANNELS } from './news-channels.js';
import './crypto.css';
import './typography.css';
import './research/research.css';
const CryptoResearch=lazy(()=>import('./CryptoResearch.jsx'));

export default function CryptoPage() {
  const [view, setView] = useState(currentCryptoView);
  const market = useCryptoResource('market');
  const [analysisAsset,setAnalysisAsset]=useState(()=>new URLSearchParams(location.search).get('asset')==='ETH'?'ETH':'BTC');
  const [channel, setChannel] = useState(() => { const key = new URLSearchParams(location.search).get('channel'); return NEWS_CHANNELS.some(row => row.key === key) ? key : 'main'; });
  const [coin, setCoin] = useState(() => { const value = new URLSearchParams(location.search).get('coin'); return ['BTC', 'ETH'].includes(value) ? value : ''; });
  const [query, setQuery] = useState(() => (new URLSearchParams(location.search).get('query') || '').slice(0, 80));
  const [draft, setDraft] = useState(query);
  useEffect(()=>{
    const syncNavigation=()=>{
      const params=new URLSearchParams(location.search);
      setView(currentCryptoView());setAnalysisAsset(params.get('asset')==='ETH'?'ETH':'BTC');
      const channelKey=params.get('channel'),coinKey=params.get('coin'),search=(params.get('query')||'').slice(0,80);
      setChannel(NEWS_CHANNELS.some(row=>row.key===channelKey)?channelKey:'main');
      setCoin(['BTC','ETH'].includes(coinKey)?coinKey:'');setQuery(search);setDraft(search);
    };
    window.addEventListener('popstate',syncNavigation);window.addEventListener('wise:page-navigation',syncNavigation);
    return()=>{window.removeEventListener('popstate',syncNavigation);window.removeEventListener('wise:page-navigation',syncNavigation);};
  },[]);
  useEffect(() => { const url = new URL(location.href); for (const [key, value] of Object.entries({ view: view !== 'news' ? view : '', asset:view==='analysis'?analysisAsset:'', channel: channel === 'main' ? '' : channel, coin, query })) { if (value) url.searchParams.set(key, value); else url.searchParams.delete(key); } history.replaceState(history.state, '', url); window.dispatchEvent(new Event(CRYPTO_NAVIGATION_EVENT)); }, [view, analysisAsset, channel, coin, query]);
  const chooseChannel = key => { setChannel(key); setCoin(''); setQuery(''); setDraft(''); };
  const openNews = (search, asset = '') => { chooseChannel('main'); setCoin(asset); setQuery(search); setDraft(search); setView('news'); window.scrollTo({ top: 0, behavior: 'instant' }); };
  return <main className="wt-main crypto-workspace">
    {(market.error || market.data?.status === 'stale') && <div className="wt-data-notice" role="status">{market.error || '行情暂未更新，保留原始时间的上次快照。'}<button className="wt-text-button" onClick={market.refresh}>重试行情</button></div>}

    {view==='analysis'?<Suspense fallback={<p className="cr-caption">正在打开分析工作区…</p>}><CryptoResearch key={analysisAsset} symbol={analysisAsset} onSymbol={setAnalysisAsset} onBack={()=>setView('market')} onNews={openNews} market={market}/></Suspense>:view === 'market' ? <><div className="cn-market-heading"><h1>加密行情</h1><span>市场全貌与阶段观察</span><button className="wt-text-button" onClick={market.refresh}>刷新行情</button></div><MarketDashboard resource={market} moves={<MarketMoves onBrowse={key => { chooseChannel(key); setView('news'); window.scrollTo({ top: 0, behavior: 'instant' }); }} />} onNews={openNews} /></> : <NewsWorkspace key={`${channel}:${coin}:${query}`} channel={channel} coin={coin} query={query} draft={draft} setDraft={setDraft} setCoin={setCoin} setQuery={setQuery} chooseChannel={chooseChannel} market={market} onMarket={() => { setView('market'); window.scrollTo({ top: 0, behavior: 'instant' }); }} />}
  </main>;
}
function MarketMoves({ onBrowse }) {
  const [channel, setChannel] = useState('pricechange');
  return <Panel title="行情异动" className="cm-moves-panel" action={<div className="cm-controls" role="group" aria-label="行情异动频道">{[['pricechange', '价格'], ['major', '重大行情'], ['oi', 'OI']].map(([key, label]) => <button key={key} aria-pressed={channel === key} onClick={() => setChannel(key)}>{label}</button>)}</div>}><NewsStream key={channel} channel={channel} compact onBrowse={() => onBrowse(channel)} /></Panel>;
}
function NewsWorkspace({ channel, coin, query, draft, setDraft, setCoin, setQuery, chooseChannel, market, onMarket }) {
  const feed = useCryptoResource(newsPath({ channel, coin, query }), { delay: 1400, interval: 60000 });
  const [filterOpen, setFilterOpen] = useState(Boolean(coin || query));
  const active = NEWS_CHANNELS.find(row => row.key === channel);
  return <div className="cn-news-layout"><ChannelNavigation channel={channel} onChange={chooseChannel} items={!coin && !query ? feed.data?.data?.items : undefined} /><section className="cn-feed-panel">
    <header className="cn-feed-header"><h1>{channel === 'main' ? '7×24 快讯' : active.label}</h1><div className="cn-feed-actions"><span className="cn-update-label"><i />{feed.error ? '更新暂停' : feed.loading ? '正在连接' : feed.data?.status === 'stale' ? '缓存内容' : '自动更新'}</span><button className="cn-search-toggle" aria-label="搜索与筛选" aria-expanded={filterOpen} aria-controls="crypto-news-filters" onClick={() => setFilterOpen(value => !value)}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.7"/><path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg><span>筛选</span></button></div></header>
    {channel !== 'main' && <p className="cn-description">{active.description}</p>}
    {filterOpen && <div className="cn-filters" id="crypto-news-filters"><select className="wt-input" aria-label="快讯币种筛选" value={coin} onChange={e => setCoin(e.target.value)}><option value="">全部币种</option><option>BTC</option><option>ETH</option></select><form onSubmit={e => { e.preventDefault(); setQuery(draft.trim()); }}><input className="wt-input" aria-label="搜索当前频道" placeholder="搜索当前频道 · 近30天" maxLength={80} value={draft} onChange={e => setDraft(e.target.value)} /><button className="wt-button wt-primary" type="submit">搜索</button></form>{(query || coin) && <button className="wt-text-button" onClick={() => { setCoin(''); setQuery(''); setDraft(''); }}>清除筛选</button>}</div>}
    <NewsStreamContent feed={feed} channel={channel} coin={coin} query={query} />
  </section><ObservationSidebar resource={market} feed={feed} channel={channel} onChannel={chooseChannel} onMarket={onMarket} /></div>;
}

