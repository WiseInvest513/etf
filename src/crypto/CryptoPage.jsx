import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { Arrow, Panel } from '../platform/PlatformUI.jsx';
import { PAGE_NAVIGATION_EVENT } from '../navigation/page-navigation.js';
import { currentCryptoUrl, navigateCrypto, normalizeCryptoLocation, readCryptoNavigation, subscribeCryptoView } from './crypto-navigation.js';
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
  const href = useSyncExternalStore(subscribeCryptoView, currentCryptoUrl);
  const { pathname, search } = new URL(href);
  const { view, symbol: analysisAsset } = readCryptoNavigation(pathname, search);
  const params = new URLSearchParams(search);
  const channelKey = params.get('channel');
  const coinKey = params.get('coin');
  const channel = NEWS_CHANNELS.some(row => row.key === channelKey) ? channelKey : 'main';
  const coin = ['BTC', 'ETH'].includes(coinKey) ? coinKey : '';
  const query = (params.get('query') || '').slice(0, 80);
  const [draft, setDraft] = useState(query);
  const market = useCryptoResource('market');
  useEffect(normalizeCryptoLocation, [href]);
  useEffect(() => {
    const syncDraft = () => setDraft((new URLSearchParams(window.location.search).get('query') || '').slice(0, 80));
    const events = ['popstate', 'pageshow', PAGE_NAVIGATION_EVENT];
    events.forEach(event => window.addEventListener(event, syncDraft));
    return () => events.forEach(event => window.removeEventListener(event, syncDraft));
  }, []);
  const setView = nextView => navigateCrypto({ view: nextView });
  const setAnalysisAsset = symbol => navigateCrypto({ view: 'analysis', symbol });
  const setCoin = value => navigateCrypto({ coin: value });
  const setQuery = value => navigateCrypto({ query: value });
  const chooseChannel = key => { navigateCrypto({ channel: key, coin: '', query: '' }); setDraft(''); };
  const openNews = (value, asset = '') => { navigateCrypto({ view: 'news', channel: 'main', coin: asset, query: value }); setDraft(value); window.scrollTo({ top: 0, behavior: 'instant' }); };
  return <main className="wt-main crypto-workspace">
    {(market.error || market.data?.status === 'stale') && <div className="wt-data-notice" role="status">{market.error || '行情暂未更新，保留原始时间的上次快照。'}<button className="wt-text-button" onClick={market.refresh}>重试行情</button></div>}

    {view==='analysis'?<Suspense fallback={<p className="cr-caption">正在打开分析工作区…</p>}><CryptoResearch key={analysisAsset} symbol={analysisAsset} onSymbol={setAnalysisAsset} onBack={()=>setView('market')} onNews={openNews} market={market}/></Suspense>:view === 'market' ? <><div className="cn-market-heading"><h1>加密行情</h1><span>市场全貌与阶段观察</span><button className="wt-text-button" onClick={market.refresh}>刷新行情</button></div><MarketDashboard resource={market} moves={<MarketMoves onBrowse={key => { navigateCrypto({ view: 'news', channel: key, coin: '', query: '' }); setDraft(''); window.scrollTo({ top: 0, behavior: 'instant' }); }} />} onNews={openNews} /></> : <NewsWorkspace key={`${channel}:${coin}:${query}`} channel={channel} coin={coin} query={query} draft={draft} setDraft={setDraft} setCoin={setCoin} setQuery={setQuery} chooseChannel={chooseChannel} market={market} onMarket={() => { setView('market'); window.scrollTo({ top: 0, behavior: 'instant' }); }} />}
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

