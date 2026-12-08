import { Arrow,Emoji,Panel } from './PlatformUI.jsx';
import { sortedWatchRows } from './overview-model.js';
import CryptoCandles from './CryptoCandles.jsx';
import MarketSessionBar from './MarketSessionBar.jsx';
import HomeAdditions from './HomeAdditions.jsx';
import HomeEtfHighlights from './HomeEtfHighlights.jsx';
import HomeLearningCarousel from './HomeLearningCarousel.jsx';
import HomeReading from './HomeReading.jsx';
import './home-overview.css';

export default function PlatformOverview({sentiment,datasets,funds,etfs,favorites,fxQuote,analysis,holdings}) {
  const watch=sortedWatchRows(favorites,[...funds,...etfs]);
  const vix=sentiment?.vix, qqq=sentiment?.nasdaq_pe;
  const quotes=[
    {icon:'🌡️',label:'VIX 恐慌指数',value:vix?.value,tone:'amber',asOf:vix?.as_of||vix?.date,source:vix?.source,observedAt:vix?.observed_at,prefix:vix?.status==='stale'?'历史参考':null},
    {icon:'📊',label:'QQQ 组合 TTM PE',value:qqq?.pe,tone:'purple',asOf:qqq?.as_of,source:qqq?.source,prefix:qqq?.data_status==='stale'||qqq?.data_status==='reference'?'历史披露':'披露'},
    {icon:'💱',label:'美元 / 人民币',value:fxQuote?.value,tone:'teal',asOf:fxQuote?.as_of,source:fxQuote?.source,prefix:fxQuote?.status==='stale'?'历史参考':null},
  ];
  return <div className="wt-home">
    <div className="wt-crypto-chart-grid"><CryptoCandles symbol="BTC"/><CryptoCandles symbol="ETH"/></div>
    <MarketSessionBar/>
    <div className="wt-pulse-grid">
      {quotes.map(({icon,label,value,tone,asOf,source,observedAt,prefix})=><a className={`wt-tone-${tone}`} href="/indices" key={label} title={[source,observedAt].filter(Boolean).join(' · ')||undefined}>
        <Emoji>{icon}</Emoji>
        <div><small>{label}</small><b>{value??'—'}</b><small className="wt-pulse-caption">
          {asOf ? <>{prefix&&`${prefix} · `}<time dateTime={observedAt||asOf}>{asOf.slice(0,10)}</time></> : '日期待确认'}
        </small></div>
        <Arrow/>
      </a>)}
      <a className="wt-tone-blue" href="/nasdaq"><Emoji>🧺</Emoji><div><small>已载入基金 / ETF</small><b>{funds.length+etfs.length||'—'}</b></div><Arrow/></a>
    </div>
    <div className="wt-wide-grid wt-home-main wh-home-focus">
      <HomeEtfHighlights funds={funds} etfs={etfs} datasets={datasets}/>
      <aside className="wt-stack">
        <Panel title="我的关注" icon="⭐" tone="amber" action={<a href="/watchlist">管理自选<Arrow/></a>}>{watch.length?watch.slice(0,4).map(row=><a className="wt-watch-row" href={`/${Object.prototype.hasOwnProperty.call(row,'premium')?'etf':'fund'}/${row.code}`} key={row.code}><Emoji>⭐</Emoji><div><b>{row.name}</b><small>{row.code}</small></div><Arrow/></a>):<div className="wt-empty wt-watch-empty">在基金列表点击星标，把关注的产品留在这里。<a href="/nasdaq">选择基金<Arrow/></a></div>}</Panel>
        <HomeLearningCarousel/>
      </aside>
    </div>
    <div className="wh-home wh-home-mid"><HomeReading/></div>
    <HomeAdditions funds={funds}/>
    <div className="wt-home-analysis"><div className="wt-page-heading"><h2>指数、持仓与市场参考</h2><a href="/indices">完整分析<Arrow/></a></div>{analysis}{holdings}</div>
    <div className="wt-context-grid"><Panel title="指数与汇率" icon="💱" tone="teal"><p>原站的月度收益、溢价历史、PE 参考、指数历史与汇率影响分析继续保留。</p><a className="wt-directory-action" href="/indices">查看全部分析<Arrow/></a></Panel><Panel title="加密市场与快讯" icon="📰" tone="purple"><p>BTC、ETH 行情及 EquationNews 消息流已独立接入，保留数据日期与原始来源。</p><a className="wt-directory-action" href="/crypto">进入加密板块<Arrow/></a></Panel><Panel title="继续系统学习" icon="📚" tone="amber"><p>ETF 学习目录、主站文章和 CHAIN 美股知识体系，通过同一入口继续访问。</p><a className="wt-directory-action" href="/learn">选择学习路线<Arrow/></a></Panel></div>
  </div>;
}
