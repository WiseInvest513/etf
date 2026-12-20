import {useMemo,useState} from 'react';
import {Arrow,BrandIcon,Panel} from '../platform/PlatformUI.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import {useCryptoResource} from './useCryptoResource.js';
import {buildLiveChartPoints,summarizeLiveTrend,chartIntervalLabels} from './research/live-chart.js';
import {analyzeKeyLevels} from './research/key-levels.js';
import ResearchChart from './research/ResearchChart.jsx';
import MultiTimeframe from './research/MultiTimeframe.jsx';
import VolumeProfile from './research/VolumeProfile.jsx';
import {EMA_COLORS} from './research/chart-options.js';
import AssetDerivatives from './AssetDerivatives.jsx';
import {learningHref} from '../learn/learning-content.js';
import {CRYPTO_ASSET_PAGES,getCryptoAssetPage} from './crypto-seo.js';

const number=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
const date=v=>v?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v)):'—';
const methodNames={swing_high:'摆动高点',swing_low:'摆动低点',pivot:'枢轴点',fibonacci:'区间回撤',hvn:'估算成交密集区'};
const riskTools = [
  { view: 'risk', icon: 'shield', title: '风险预算与数量', description: '根据风险预算和止损距离计算数量' },
  { view: 'reward', icon: 'market', title: '风险回报比', description: '对照入场、止损和目标价格' },
  { view: 'leverage', icon: 'active', title: '杠杆情景', description: '查看价格变动与保证金的关系' },
];

export default function CryptoResearch({symbol,onSymbol,onBack,onNews,market}) {
 const [interval,setInterval]=useState('4h'),[selectedKeys,setSelectedKeys]=useState(['ema20','ema50']);
 const [regionId,setRegionId]=useState(null),[allRegions,setAllRegions]=useState(false);
 const resource=useCryptoResource(`analysis?symbol=${symbol}&interval=${interval}`);
 const model=useMemo(()=>{try{const candles=resource.data?.data?.candles;if(!candles?.length)return null;return {points:buildLiveChartPoints(candles),levels:analyzeKeyLevels(candles)};}catch{return {error:true};}},[resource.data]);
 const trend=useMemo(()=>model?.points?summarizeLiveTrend(model.points,['ema20','ema50']):null,[model]);
 const closed=model?.points?.filter(p=>p.state==='closed')||[],last=closed.at(-1),prior=closed.slice(-21,-1),average=prior.length===20?prior.reduce((sum,p)=>sum+p.volume,0)/20:null;
 const regions=model?.levels&&last?[...model.levels.levels].sort((a,b)=>Math.abs(a.price-last.close)-Math.abs(b.price-last.close)).slice(0,3).sort((a,b)=>b.price-a.price):[];
 const selectedRegion=model?.levels?.levels.find(region=>region.id===regionId)||null;
 const shownRegions=allRegions?[...(model?.levels?.levels||[])].sort((a,b)=>b.price-a.price):regions;
 const stale=Boolean(model?.points)&&(Boolean(resource.error)||resource.data?.status==='stale');
 return <section className="cr-workspace" aria-label={`${symbol} 深入分析`}>
  <header className="wt-page-heading cr-heading">
    <div className="cr-page-title">
      <h1><BrandIcon symbol={symbol}/>{getCryptoAssetPage(symbol).heading}</h1>
      <p>查看价格与成交量、关键价格区域和衍生品持仓。</p>
    </div>
    <button type="button" className="wt-text-button cr-back" onClick={onBack}><Arrow/>返回加密行情</button>
  </header>
  <div className="cr-layout"><Panel title={`${symbol} / USDT · 现货`} className="cr-price-panel" action={
    <div className="cr-chart-actions">
      <div className="cm-controls cr-asset-switch" role="group" aria-label="深入分析币种">
        {CRYPTO_ASSET_PAGES.map(({symbol:asset}) => <button key={asset} type="button" aria-pressed={symbol===asset} onClick={()=>onSymbol(asset)}><BrandIcon symbol={asset}/>{asset}</button>)}
      </div>
      <button type="button" className="wt-text-button" disabled={resource.loading} onClick={resource.refresh}>{resource.loading?'读取中…':'刷新数据'}</button>
    </div>
  }>
   <div className="cr-chart-toolbar">
     <div className="cm-controls" role="group" aria-label="K 线周期">
       {Object.entries(chartIntervalLabels).map(([key,label])=><button key={key} type="button" aria-pressed={interval===key} onClick={()=>setInterval(key)}>{label}</button>)}
     </div>
     <div className="cr-ema-controls" role="group" aria-label="均线显示">
       {['ema10','ema20','ema50'].map(key=><button key={key} type="button" style={{'--ema-color':EMA_COLORS[key]}} aria-pressed={selectedKeys.includes(key)} onClick={()=>setSelectedKeys(previous=>previous.includes(key)?previous.filter(k=>k!==key):[...previous,key])}><i/>{key.toUpperCase()}</button>)}
     </div>
   </div>
   {stale&&<p className="cr-status" role="status">历史快照 · 数据核对于 {date(resource.data?.checked_at)}（北京）。</p>}
   {model?.points?<ResearchChart key={`${symbol}:${interval}`} points={model.points} selectedKeys={selectedKeys} symbol={symbol} stale={stale} region={selectedRegion}/>:<div className="cr-empty" role="status">{resource.loading?'正在读取真实 K 线与成交量…':model?.error?'数据结构暂不完整，无法生成分析。':'K 线暂时无法获取。可稍后重试或先查看相关动态。'}</div>}
   <div className="cr-source"><a href="https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints" target="_blank" rel="noreferrer">Binance Spot · 数据口径<Arrow external/></a><span>检查于 {date(resource.data?.checked_at)}（北京） · USDT 报价</span></div>
  </Panel><aside className="cr-side"><Panel title="周期概览" className="cr-summary-panel" action={<span className="cr-interval">{chartIntervalLabels[interval]}</span>}>
   {last?<><div className="cr-last"><span>最近已收盘价</span><strong>{number(last.close)}<small>USDT</small></strong><time>{date(last.closedAt)}（北京）</time></div><dl className="cr-facts"><div><dt>均线位置</dt><dd>{trend.ordering?.state==='short_above_long'?'EMA20 高于 EMA50':trend.ordering?.state==='short_below_long'?'EMA20 低于 EMA50':'均线相交 / 样本不足'}</dd></div><div><dt>收盘价相对 EMA20</dt><dd>{trend.comparisons[0].distancePercent==null?'—':`${trend.comparisons[0].distancePercent>0?'+':''}${number(trend.comparisons[0].distancePercent)}%`}</dd></div><div><dt>本根成交量 / 前 20 根均量</dt><dd>{average>0?`${number(last.volume/average)} 倍`:'—'}</dd></div></dl><p className="cr-caption">只使用已收盘 K 线。均线位置与放量描述历史变化，不代表下一步涨跌。</p></>:<p className="cr-caption">数据就绪后显示已收盘价格、均线位置和成交量对照。</p>}
  </Panel><Panel title="风险分析工具" tone="purple">
    <nav className="cr-actions cr-risk-actions" aria-label="相关工具">
      {riskTools.map(tool => <a key={tool.view} href={`/tools?view=${tool.view}`}>
        <span className="cr-action-icon"><PlatformIcon type={tool.icon}/></span>
        <span><b>{tool.title}</b><small>{tool.description}</small></span><Arrow/>
      </a>)}
    </nav>
    <p className="cr-caption">工具使用可改示例；输入不上传、不保存。</p>
  </Panel></aside></div>
  <div className="cr-lower"><Panel title="价格附近的关键区域" tone="purple" action={<span className="cr-caption">{model?.levels?.sampleCount||'—'} 根已收盘 K 线</span>}>
   {regions.length?<><p className="cr-caption">点击区域，在主图标记并核对形成依据。单位 USDT · {stale?'历史快照':'当前快照'}。</p><div className="cr-regions">{shownRegions.map(region=><button key={region.id} aria-pressed={region.id===selectedRegion?.id} onClick={()=>setRegionId(region.id===regionId?null:region.id)}><span>{region.lower>last.close?'上方参考':region.upper<last.close?'下方参考':'价格所在区域'}</span><strong>{number(region.lower)===number(region.upper)?number(region.price):`${number(region.lower)} – ${number(region.upper)}`}</strong><small>{region.methods.map(m=>methodNames[m]).join(' · ')}</small></button>)}</div><button className="wt-text-button" aria-expanded={allRegions} onClick={()=>setAllRegions(!allRegions)}>{allRegions?'只看最近三个区域':`查看全部 ${model.levels.levels.length} 个区域`}</button></>:<p className="cr-caption">需要至少 200 根连续已收盘 K 线才能计算参考区域。</p>}
   {selectedRegion&&<div className="cr-region-evidence"><h3>这个区域包含哪些依据</h3><ul>{selectedRegion.evidence.map((item,index)=><li key={index}><b>{methodNames[item.method]} · {number(item.price)}</b><span>{item.method==='fibonacci'?`${item.label.startsWith('upswing')?'低点至高点后的回撤':'高点至低点后的反弹'} ${(Number(item.label.split('_')[1])*100).toFixed(1)}%`:item.method==='pivot'?`枢轴 ${item.label}`:item.method==='hvn'?'估算成交量密集节点':'经左右各 5 根确认的摆动点'}</span><small>锚点 {date(item.anchorAt)} · 确认 {date(item.confirmedAt)}（北京）</small></li>)}</ul></div>}
   <details className="cr-method"><summary>这些区域怎样得到？</summary><p>沿用 Crypto 的 OHLCV 算法：最近至多 500 根已收盘 K 线，组合已确认摆动点、枢轴点、区间回撤和估算成交密集区，再把接近的价格合并为区域。摆动点需右侧 5 根确认；图表缩放不改变计算样本。</p><p>枢轴以最新已收盘根的高、低、收计算；斐波那契取该窗口最高与最低影线，按先后顺序区分回撤与反弹，不是人工选定的一段趋势。候选区域最大价差不超过末根收盘价的 0.5%。</p><p>成交分布由每根 K 线的高低区间分摊估算，并非逐笔交易分布。区域不表示挂单、必然支撑或买卖信号。</p><a href="/learn/futures">到学习中心用 BTC 历史案例理解指标<Arrow/></a></details>
   <details className="cr-method"><summary>展开估算成交分布 · POC / 价值区域</summary><VolumeProfile key={`${symbol}:${interval}:${model?.levels?.confirmedAt}`} model={model?.levels} symbol={symbol}/></details>
  </Panel><Panel title="继续跟踪" tone="teal"><nav className="cr-actions"><button onClick={()=>onNews('',symbol)}><span><b>{symbol} 相关动态</b><small>对照新闻与价格变化</small></span><Arrow/></button><a href="/tools?view=paths&category=crypto"><span><b>查看产品与交易渠道</b><small>渠道资料与主站操作教程</small></span><Arrow/></a><a href="/learn/futures"><span><b>合约学习与练习</b><small>从保证金、K 线到交易计划</small></span><Arrow/></a><a href={learningHref('https://www.wise-invest.org/articles/series/crypto-basics')} target="_blank" rel="noopener noreferrer"><span><b>主站加密学习</b><small>阅读加密入门系列</small></span><Arrow external/></a></nav></Panel></div>
  <MultiTimeframe key={symbol} symbol={symbol} interval={interval} onInterval={setInterval}/>
  <Panel title="衍生品资金与持仓" className="cr-derivatives"><AssetDerivatives symbol={symbol} liquidation={market.data?.data?.liquidation} failed={Boolean(market.error)||market.data?.status!=='fresh'}/></Panel>
 </section>;
}
