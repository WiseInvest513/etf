import {useState} from 'react';
import {useAuth} from '../auth/AuthProvider.jsx';
import {currentReturnTo} from '../auth/auth-client.js';
import {beijingTime} from '../crypto/crypto-model.js';
import {benchmarkFor,contribution,decimal,finite,signed} from './monitoring-model.js';
import {BrandIcon,Emoji} from '../platform/PlatformUI.jsx';

const COLORS=['#8053c5','#3978ec','#27a696','#eda631','#f07952','#dd5468','#59a45f','#53b6e9','#9182cb','#7390a8'];
const dateText=value=>value?beijingTime(value,{full:true}):'待更新';

export function EstimateCell({estimate,onOpen}){
  return <button className={`pm-estimate-cell ${estimate.status==='stale'?'is-reference':''}`} onClick={onOpen}
    title={`${estimate.label}${estimate.asOf?` · ${dateText(estimate.asOf)}`:''}。点击查看口径、持仓与贡献。`}>
    {finite(estimate.value)?<><span className={estimate.value>0?'pm-rise':estimate.value<0?'pm-fall':''}>{signed(estimate.value)}</span><small>{estimate.kind==='index'?'指数':estimate.status==='stale'?'历史':''}</small></>:estimate.label}<span aria-hidden="true">↗</span>
  </button>;
}
export function ProductSummary({product,row,estimate,subscription,embedded,holdingsDate,onHistory,mobileMarket}){
  const bench=benchmarkFor(product);
  return <section className={`pm-summary${embedded?' is-embedded':''}${mobileMarket?' pm-summary--mobile-market':''}`}>
    {!embedded&&<div className="pm-identity"><div className="pm-product-meta"><code>{product.code}</code><span>{product.product_type==='etf'?'场内 ETF':product.share_class==='unspecified'?'人民币份额':`${product.share_class||''}类`}</span>{bench&&<span>{bench.key==='NDX'?<BrandIcon symbol="NDX"/>:<Emoji>🏛️</Emoji>}{bench.name}</span>}</div><h1>{product.name}</h1><p>{product.product_type==='etf'?'场内交易 · 场内价格与官方净值分开展示':'场外基金 · 人民币份额'} · 费用、持仓与净值按各自日期展示</p></div>}
    {mobileMarket}
    <div className="pm-summary-values">
      <div><small>最新公布净值</small><strong>{decimal(row.nav)}</strong><span>净值日 {row.nav_as_of||row.nav_date||'待更新'}</span></div>
      <div><small>{product.product_type==='etf'?'场内价格涨跌':'已公布净值涨跌'}</small><strong className={(product.product_type==='etf'?row.market_change_pct??row.change_pct:row.day_change)>0?'pm-rise':'pm-fall'}>{signed(product.product_type==='etf'?row.market_change_pct??row.change_pct:row.day_change)}</strong><span>{product.product_type==='etf'?row.quote_as_of||'等待行情':row.day_change_as_of||row.nav_date||'等待披露'}</span></div>
      <div className="pm-summary-reference"><small>{estimate.kind==='index'?'指数参考涨跌':estimate.label}</small><strong className={estimate.value>0?'pm-rise':'pm-fall'}>{signed(estimate.value)}</strong><span>{estimate.asOf?dateText(estimate.asOf):'查看下方数据依据'}{estimate.status==='stale'?' · 上次快照':''}</span></div>
      <div><small>{product.product_type==='etf'?'场内价格':'代销 / 平台额度'}</small><strong className="pm-blue">{product.product_type==='etf'?decimal(row.market_price):row.daily_limit||subscription.label}</strong><span>{product.product_type==='etf'?row.quote_as_of||'等待行情':subscription.label}</span></div>
    </div>
    {embedded&&<div className="pm-summary-footnote"><span>规模 {finite(row.scale)?`${row.scale} 亿元`:'待更新'}</span><span>运作年费 {finite(row.fee_rate)?`${row.fee_rate}%`:'待更新'}</span><span>持仓报告期 {holdingsDate||'待更新'}</span><button onClick={onHistory}>2025全年表现与历史 →</button></div>}
  </section>;
}
export function HoldingsPanel({model,estimate,resource,row={}}){
  const {user,login}=useAuth();
  const [expanded,setExpanded]=useState(false);
  const visibleRows=expanded?model.rows:model.rows.slice(0,6);
  const visiblePriced=visibleRows.filter(holding=>finite(holding.contribution));
  const visibleWeight=visiblePriced.reduce((total,holding)=>total+holding.weight,0);
  const visibleTotal=visiblePriced.length?visiblePriced.reduce((total,holding)=>total+holding.contribution,0):null;
  const max=Math.max(1,...model.rows.map(row=>row.weight));
  const isReference=!model.actual;
  return <div className="pm-monitor-grid">
    <section className="pm-panel pm-holdings"><div className="pm-panel-heading"><h2><Emoji>📈</Emoji>{model.actual?'披露重仓股行情与贡献':model.rows.length?`${model.benchmark.ticker} 参考持仓与行情`:'持仓行情与贡献'}</h2>{model.rows.length>0&&<span className="pm-badge">{isReference?'参考持仓':'披露持仓'}合计 {model.weight.toFixed(2)}%</span>}</div>
      <p className="pm-caption">{isReference&&model.rows.length?'参考 ETF 的历史披露持仓，不代表本基金实际持仓。':''}{model.asOf?` 持仓报告期 ${model.asOf}`:''}{model.source?` · 来源 ${model.source==='eastmoney_quarterly'?'基金季报（东方财富）':model.source}`:''}</p>
      {resource.error&&<div className="pm-notice">{resource.error}</div>}
      {model.stale&&<div className="pm-notice">历史行情参考 · {dateText(estimate.asOf)} · 刷新页面不会改变原始时间。</div>}
      {model.rows.length?<div className="pm-table-scroll"><table className="pm-holdings-table"><thead><tr><th>重仓标的</th><th>持仓占比</th><th>最新价格</th><th>股票涨跌</th><th>贡献（百分点）</th></tr></thead><tbody>{visibleRows.map((row,index)=><tr key={row.symbol}><td><div className="pm-security"><span className="pm-rank">{index+1}</span><div><b>{row.name||row.symbol}</b><small>{row.symbol}</small></div></div></td><td><b>{row.weight.toFixed(2)}%</b><i className="pm-weight-bar"><i style={{width:`${row.weight/max*100}%`,background:row.color||COLORS[index%COLORS.length]}}/></i></td><td title={row.asOf?dateText(row.asOf):'暂无有效行情'}>{finite(row.price)?`${row.currency==='USD'?'$':row.currency+' '}${row.price.toFixed(2)}`:'—'}</td><td className={row.change>0?'pm-rise':row.change<0?'pm-fall':''} title={`${row.status==='fresh'?'行情时间':'参考时间'}：${dateText(row.asOf)}`}>{signed(row.change)}</td><td className={row.contribution>0?'pm-rise':row.contribution<0?'pm-fall':''}>{finite(row.contribution)?`${row.contribution>0?'+':''}${row.contribution.toFixed(4)}`:'—'}</td></tr>)}</tbody><tfoot><tr><td>可见{visibleRows.length}项合计</td><td>{visibleWeight.toFixed(2)}%</td><td colSpan="2">{model.partial?'缺失行情未计入，未放大权重':'按原披露权重计算'}</td><td>{finite(visibleTotal)?`${visibleTotal>0?'+':''}${visibleTotal.toFixed(4)}`:'—'}</td></tr></tfoot></table>{model.rows.length>6&&<button className="pm-expand-holdings" onClick={()=>setExpanded(value=>!value)}>{expanded?'收起持仓 ↑':`展开全部 ${model.rows.length} 项持仓 ↓`}</button>}</div>:<div className="pm-empty">{resource.loading?'正在读取已有持仓快照…':model.benchmark?.key==='RSP'?'等权指数的持仓与市值加权指数不同，等待独立的等权持仓数据。':'暂无这只产品的已验证持仓快照。'}</div>}
    </section>
    <aside className="pm-sidebar"><section className="pm-panel pm-explain"><h2><Emoji>💡</Emoji>如何理解贡献</h2><p><b>贡献 = 持仓权重 × 股票涨跌</b></p><p>例如权重 10%、股票上涨 2%，对组合贡献约 +{contribution(10,2).toFixed(2)} 个百分点。</p><p>这里只汇总已披露且取得行情的部分，不能直接当成完整基金涨跌；汇率、其余仓位和费用需分别考虑。</p></section>
      <section className="pm-panel pm-basis"><h2><Emoji>🔎</Emoji>参考估算依据</h2><b>{estimate.kind==='index'?`${estimate.benchmark.name} · ${estimate.label}`:estimate.label}</b><p>{estimate.kind==='index'?'这里显示跟踪指数的价格涨跌，尚未计入本基金仓位、汇率和费用，不作为基金预计净值。':estimate.kind==='fund'?`使用现有持仓估值快照，行情覆盖权重 ${estimate.coverage??'待确认'}%。`:'有独立、有效的数据后再展示数值。'}</p><dl className="pm-basis-facts">{[['持仓报告期',model.asOf||'待更新'],['净值日期',row.nav_as_of||row.nav_date||'待更新'],['行情时间',estimate.asOf?dateText(estimate.asOf):'待更新'],['计算方式',estimate.kind==='fund'?'披露持仓加权 + 汇率':'指数价格参考']].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {!user&&<button className="pm-button" onClick={()=>login(currentReturnTo())}>登录查看已有基金估算 →</button>}
      </section>
      <a className="pm-learning-link" href="/learn/etf"><Emoji>📚</Emoji>继续了解 ETF 与指数 <span>→</span></a>
    </aside>
  </div>;
}
export function AssetPanel({product,row,model,related}){
  const weights=model.rows.map((h,index)=>({name:h.name||h.symbol,weight:h.weight,color:h.color||COLORS[index%COLORS.length]}));
  const weight=Math.min(model.weight,100);
  const {stops}=weights.reduce((state,h)=>({end:state.end+h.weight,stops:[...state.stops,`${h.color} ${state.end}% ${state.end+h.weight}%`]}),{end:0,stops:[]});
  const gradient=stops.length?`conic-gradient(${stops.join(',')},#e8edf5 ${weight}% 100%)`:'#e8edf5';
  return <div className="pm-monitor-grid"><section className="pm-panel"><div className="pm-panel-heading"><h2><Emoji>🥧</Emoji>{model.actual?'披露持仓结构':'参考持仓结构'}</h2></div><p className="pm-caption">{model.asOf?`报告期 ${model.asOf} · `:''}{model.actual?'仅包括披露持仓，不推断完整资产或行业分布。':model.rows.length?`${model.benchmark.ticker} 历史参考；不是本基金实际资产配置。`:'暂无独立持仓资料。'}</p><div className="pm-allocation"><div className="pm-donut" style={{background:gradient}}><div><small>{model.actual?'披露权重':'参考权重'}</small><strong>{weight.toFixed(2)}%</strong></div></div><div className="pm-allocation-bars">{weights.slice(0,6).map(h=><div key={h.name}><div><b>{h.name}</b><strong>{h.weight.toFixed(2)}%</strong></div><i><i style={{width:`${h.weight/Math.max(...weights.map(w=>w.weight))*100}%`,background:h.color}}/></i></div>)}{!weights.length&&<p className="pm-empty">等待已验证的持仓记录。</p>}</div></div></section>
      <section className="pm-panel pm-facts"><h2><Emoji>📋</Emoji>产品资料</h2>{[['基金代码',product.code],['份额类别',product.product_type==='etf'?'场内 ETF':product.share_class==='unspecified'?'人民币份额':`${product.share_class}类`],['跟踪标的',row.tracking_index||benchmarkFor(product)?.name||(product.categories.includes('us_active')?'主动管理':'待核对')],['运作年费',finite(row.fee_rate)?`${row.fee_rate}%`:'待更新'],['规模',finite(row.scale)?`${row.scale} 亿元`:'待更新'],['规模报告期',row.scale_as_of||row.metadata_as_of||'待更新']].map(([label,value])=><div className="pm-fact" key={label}><small>{label}</small><b>{value}</b></div>)}{related.map(p=><a className="pm-fact" key={p.code} href={`/${p.product_type}/${p.code}`}><small>关联 {p.share_class} 类</small><b>{p.code} →</b></a>)}<p className="pm-notice">费用、规模与持仓按各自披露日期展示。</p></section>
    </div>;
}
