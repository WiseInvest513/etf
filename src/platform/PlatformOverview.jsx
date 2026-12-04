import { Arrow,BrandIcon,Emoji,Panel } from './PlatformUI.jsx';
import { sortedWatchRows } from './overview-model.js';
import { formatPercent } from '../data/model.js';
import {usePublicSnapshot} from '../data/usePublicSnapshot.js';
import CryptoCandles from './CryptoCandles.jsx';
import MarketSessionBar from './MarketSessionBar.jsx';
import {encyclopediaHref} from '../etf/index-content.js';
import { beijingTime,priceText } from '../crypto/crypto-model.js';
import HomeAdditions from './HomeAdditions.jsx';
import HomeEtfHighlights from './HomeEtfHighlights.jsx';
import HomeLearningCarousel from './HomeLearningCarousel.jsx';
import './home-overview.css';

function Trend({history}) {
  const values=(history||[]).map(row=>row.close).filter(Number.isFinite);
  if(values.length<2)return null;
  const lo=Math.min(...values),span=Math.max(...values)-lo||1;
  const points=values.map((value,i)=>`${i/(values.length-1)*110},${36-(value-lo)/span*30}`).join(' ');
  return <svg className="wt-sparkline" viewBox="0 0 110 40" aria-hidden="true"><polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"/></svg>;
}
export default function PlatformOverview({sentiment,datasets,funds,etfs,favorites,usdcny,analysis,holdings}) {
  const qqq=usePublicSnapshot('/api/market/charts/QQQ',{interval:120000});
  const dow=usePublicSnapshot('/api/market/charts/DJI',{interval:120000});
  const watch=sortedWatchRows(favorites,[...funds,...etfs]);
  const quotes=[{symbol:'NDX',title:'纳斯达克100',tone:'blue',data:sentiment?.ndx_price,indexKey:'NDX'},
    {symbol:'SPX',title:'标普500',tone:'teal',data:sentiment?.spx_price,indexKey:'SPX'},
    {symbol:'QQQ',title:'QQQ · 纳指100 ETF',tone:'purple',data:qqq.data?{...qqq.data,history:qqq.data.candles}:null,indexKey:'NDX',resource:qqq},
    {symbol:'DJI',title:'道琼斯工业指数',tone:'blue',data:dow.data?{...dow.data,history:dow.data.candles}:null,indexKey:'DJI',resource:dow}];
  return <div className="wt-home">
    <div className="wt-quote-grid">{quotes.map(item=>{const value=item.data?.price,change=item.data?.change_pct;return <a className={`wt-card wt-quote wt-tone-${item.tone} ${item.symbol==='NDX'?'wt-quote-featured':''}`} href={encyclopediaHref(item.indexKey)} key={item.symbol}><div className="wt-asset-heading"><BrandIcon symbol={item.symbol}/><div><b>{item.title}</b><small>{item.symbol==='QQQ'?'美股 · 指数ETF':'美股 · 指数行情'}</small></div><Arrow/></div><strong className="wt-quote-price">{priceText(value,{currency:item.symbol==='QQQ'})}</strong><div className="wt-quote-foot"><span className={`wt-change ${change<0?'is-down':'is-up'}`}>{formatPercent(change)}</span><span>{item.symbol}</span><Trend history={item.data?.history}/></div><small className="wt-quote-date">{item.data?.as_of?beijingTime(item.data.as_of,{full:true}):item.resource?.loading?'正在加载…':'暂无有效数据'}{item.resource?.meta?.status==='stale'||item.resource?.error?' · 上次快照':''}</small></a>;})}</div>
    <div className="wt-crypto-chart-grid"><CryptoCandles symbol="BTC"/><CryptoCandles symbol="ETH"/></div>
    <MarketSessionBar/>
    <div className="wt-pulse-grid">{[['🌡️','VIX 恐慌指数',sentiment?.vix?.value,'/indices','amber'],['📊','QQQ 组合 TTM PE',sentiment?.nasdaq_pe?.pe,'/indices','purple'],['💱','美元 / 人民币',usdcny,'/indices','teal'],['🧺','已载入基金 / ETF',funds.length+etfs.length||null,'/nasdaq','blue']].map(([emoji,label,value,href,tone])=><a className={`wt-tone-${tone}`} href={href} key={label}><Emoji>{emoji}</Emoji><div><small>{label}</small><b>{value??'—'}</b></div><Arrow/></a>)}</div>
    <div className="wt-wide-grid wt-home-main wh-home-focus"><HomeEtfHighlights funds={funds} etfs={etfs} datasets={datasets}/>
    <aside className="wt-stack"><Panel title="我的关注" icon="⭐" tone="amber" action={<a href="/watchlist">管理自选<Arrow/></a>}>{watch.length?watch.slice(0,4).map(row=><a className="wt-watch-row" href={`/${Object.prototype.hasOwnProperty.call(row,'premium')?'etf':'fund'}/${row.code}`} key={row.code}><Emoji>⭐</Emoji><div><b>{row.name}</b><small>{row.code}</small></div><Arrow/></a>):<div className="wt-empty wt-watch-empty">在基金列表点击星标，把关注的产品留在这里。<a href="/nasdaq">选择基金<Arrow/></a></div>}</Panel><HomeLearningCarousel/></aside></div>
    <HomeAdditions funds={funds}/>
    <div className="wt-home-analysis"><div className="wt-page-heading"><h2>指数、持仓与市场参考</h2><a href="/indices">完整分析<Arrow/></a></div>{analysis}{holdings}</div>
    <div className="wt-context-grid"><Panel title="指数与汇率" icon="💱" tone="teal"><p>原站的月度收益、溢价历史、PE 参考、指数历史与汇率影响分析继续保留。</p><a className="wt-directory-action" href="/indices">查看全部分析<Arrow/></a></Panel><Panel title="加密市场与快讯" icon="📰" tone="purple"><p>BTC、ETH 行情及 EquationNews 消息流已独立接入，保留数据日期与原始来源。</p><a className="wt-directory-action" href="/crypto">进入加密板块<Arrow/></a></Panel><Panel title="继续系统学习" icon="📚" tone="amber"><p>ETF 学习目录、主站文章和 CHAIN 美股知识体系，通过同一入口继续访问。</p><a className="wt-directory-action" href="/learn">选择学习路线<Arrow/></a></Panel></div>
  </div>;
}
