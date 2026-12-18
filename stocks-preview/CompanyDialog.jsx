import {HOLD_COMPANIES} from '../src/hold/company-coverage.js';
import {useState} from 'react';
import {Arrow,Dialog} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Note,Segments,Icon} from './StockPrimitives.jsx';
import {Quote,Sparkline,QuoteStamp} from './StockQuotes.jsx';
import {useStockQuotes} from '../src/data/useStockQuotes.js';
import {NAMES} from './stock-content.js';
import {EXTRA_NAMES,MU_FINANCIALS,PUBLIC_NEWS,relatedHoldings,dateTime,money} from './stock-model.js';
import {useEarningsCalendar} from './useEarningsCalendar.js';
import {EarningsHistory} from './EarningsResults.jsx';
import {EarningsFocus,EarningsQuestions} from './EarningsStudy.jsx';
import EarningsFollowThrough from './EarningsFollowThrough.jsx';
import {useStockHoldings} from './useStockHoldings.js';
import catalog from './taxonomy.json';
import EarningsCountdown from './EarningsCountdown.jsx';
import {useMarketDate} from './useCountdownClock.js';
import {nextEarningsEvent} from './stock-data-helpers.js';
import {CompanyIndustryContext} from './IndustryRelationships.jsx';
import {matchEarningsResources} from './earnings-resource-model.js';
import {learningHref} from '../src/learn/learning-content.js';
const TABS={overview:'公司概览',earnings:'财报拆解',funds:'国内基金',news:'相关新闻'};

export default function CompanyDialog({symbol,initialTab='overview',event,close,goSector,openProfile}){
 const name=NAMES[symbol]||EXTRA_NAMES[symbol]||symbol;
 const [tab,setTab]=useState(initialTab);
 return <Dialog title={`${symbol} · ${name}`} className="sp-dialog sp-company-dialog" onClose={close}>
  {openProfile&&<div className="sp-profile-entry"><button className="wt-text-button" onClick={()=>openProfile(symbol,tab)}>打开完整公司档案<Arrow/></button></div>}
  <CompanyContent symbol={symbol} initialTab={tab} event={event} goSector={goSector} onTabChange={setTab}/>
 </Dialog>;
}
export function CompanyContent({symbol,initialTab='overview',event,goSector,onTabChange}){
 const [localTab,setLocalTab]=useState(TABS[initialTab]||'公司概览');
 const tab=onTabChange?(TABS[initialTab]||'公司概览'):localTab;
 const mainResearch=matchEarningsResources(symbol,[],undefined,[])[0];
 const setTab=value=>onTabChange?onTabChange(Object.entries(TABS).find(([,label])=>label===value)?.[0]||'overview'):setLocalTab(value);
 const holdingState=useStockHoldings();
 const company=catalog.companies.find(x=>x.symbol===symbol),sector=catalog.sectors.find(s=>s.id===company?.primary_sector_id);
 const products=catalog.sectors.flatMap(s=>s.products).filter(p=>p.company_symbols.includes(symbol));
 const related=relatedHoldings(holdingState.data?.funds,symbol);
 const today=useMarketDate();
 const calendar=useEarningsCalendar();
 const upcoming=event||nextEarningsEvent(calendar.events,symbol,today);
 const {quotes}=useStockQuotes();
 const quote=quotes[symbol];
 const name=NAMES[symbol]||EXTRA_NAMES[symbol]||quote?.name||upcoming?.name||symbol;
 return <>
  <div className="sp-company-summary"><div className="sp-company-brand"><CompanyMark symbol={symbol}/><div><strong>{name}</strong><span>{quote?.name||sector?.label||'公司资料'}</span></div></div><div className="sp-company-price"><Quote symbol={symbol}/><QuoteStamp quote={quote}/></div><Sparkline symbol={symbol}/></div>
  <a className="sp-profile-reading" href={HOLD_COMPANIES.includes(symbol)?`/hold?symbol=${encodeURIComponent(symbol)}`:'/hold/companies'}><div><small>HOLD · 公开披露</small><b>{HOLD_COMPANIES.includes(symbol)?`查看 ${symbol} 的机构持仓与季度变化`:'进入机构持仓检索'}</b><p>{HOLD_COMPANIES.includes(symbol)?'按报告期比较数量，回查 SEC 原件。':`${symbol} 暂未收录可核对的证券映射，不代表机构没有持有。`}</p></div><Arrow/></a>
  <Segments items={Object.values(TABS)} label="公司详情栏目" value={tab} onChange={setTab}/>
  {tab==='公司概览'&&<>
   <div className="sp-company-intro"><h3>这家公司做什么</h3><p>{symbol==='MU'?'美光面向数据中心、终端与汽车等场景，提供 DRAM、NAND 和 NOR 存储产品。观察它时，需要分别看 HBM 的交付、传统存储价格和资本开支。':products.length?`在当前研究目录中，${name}关联${products.slice(0,4).map(p=>p.label).join('、')}。下列产品帮助定位业务，完整经营范围仍以公司披露为准。`:'公司概览待补充，可先查看已收录财报日程与相关新闻。'}</p>{sector&&<button className="wt-text-button" onClick={()=>goSector(sector.id)}>{sector.label}<Arrow/></button>}</div>
   {mainResearch && <a className="sp-profile-reading" href={learningHref(mainResearch.url)} target="_blank" rel="noopener noreferrer">
    <div><small>Wise Invest · 历史财报案例 · {mainResearch.casePeriod}</small><b>{mainResearch.title}</b><p>{mainResearch.reason}</p></div>
    <Arrow external/>
   </a>}
   {upcoming&&<EventStrip event={upcoming}/>}
   <div className="sp-company-product-tags">{products.slice(0,6).map(p=><span key={p.id}>{p.label}</span>)}</div>
   <CompanyIndustryContext symbol={symbol} onSector={goSector}/>
   <FundExposure symbol={symbol} related={related} state={holdingState} compact onMore={()=>setTab('国内基金')}/>
  </>}
  {tab==='财报拆解'&&<>
   {upcoming&&<EventStrip event={upcoming}/>}
   <EarningsFocus symbol={symbol} sector={company?.primary_sector_id}/>
   <EarningsHistory symbol={symbol}/>
   {symbol==='MU'&&<MicronEarnings/>}
   <EarningsQuestions symbol={symbol} sector={company?.primary_sector_id}/>
   <EarningsFollowThrough key={symbol} symbol={symbol} sector={sector} related={related} holdingState={holdingState} onSector={goSector} onFunds={()=>setTab('国内基金')}/>
  </>}
  {tab==='国内基金'&&<FundExposure symbol={symbol} related={related} state={holdingState}/>}
  {tab==='相关新闻'&&<div className="sp-company-news">{PUBLIC_NEWS.filter(n=>n.symbols.includes(symbol)).map(n=><article key={n.id}><a href={n.url} target="_blank" rel="noreferrer">{n.titleZh||n.title}<Arrow external/></a><small>{n.source} · {n.datePrecision==='day'?n.publishedAt:dateTime(n.publishedAt)} {n.datePrecision==='day'?'发布':'北京时间'}</small></article>)}{!PUBLIC_NEWS.some(n=>n.symbols.includes(symbol))&&<Note>本次新闻快照没有收录该公司标题，可先查看财报或公司公告。</Note>}</div>}
  <div className="sp-company-provenance">报价与 QDII 共用已采集数据；缺失时显示注明日期的历史归档，非实时行情。{quote?.url&&<a href={quote.url} target="_blank" rel="noreferrer">Yahoo Finance 原始报价<Arrow external/></a>}</div>
 </>;
}
function EventStrip({event}){return <div className="sp-event-strip"><Icon type="calendar"/><div><EarningsCountdown event={event} showTarget/><b>{event.fiscalPeriod||'财报日程'} · {event.date} 美东</b><span>{event.callAt?`电话会议：${dateTime(event.callAt,event.displayTimezone||'Asia/Shanghai')} ${event.displayTimezone==='America/New_York'?'美东时间':'北京时间'}`:`${event.session==='before'?'盘前':event.session==='after'?'盘后':'时段待定'} · 未提供精确发布时间`}</span></div><a href={event.url} target="_blank" rel="noreferrer">{event.confirmation==='confirmed'?'官方确认':'日历估计'}<Arrow external/></a></div>;}
function MicronEarnings(){const f=MU_FINANCIALS;return <>
 <div className="sp-section-line"><h3>{f.period} 财报结果</h3><span>{f.basis} · {f.released} 发布</span></div>
 <div className="sp-financial-metrics">{[['营收',`$${f.revenueB}B`],['稀释 EPS',money(f.eps)],['毛利率',`${f.grossMargin}%`],['经营现金流',`$${f.operatingCashflowB}B`]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
 <div className="sp-section-line"><h3>业务分部营收</h3><span>占总营收比例</span></div><div className="sp-segment-bars">{f.segments.map((s,i)=><div key={s.name}><header><b>{s.name}</b><span>${s.value.toFixed(3)}B <strong>{(s.value/f.revenueB*100).toFixed(1)}%</strong></span></header><div className="sp-bar-track"><span style={{width:`${s.value/f.revenueB*100}%`}} className={`segment-${i}`}/></div></div>)}</div>
 <div className="sp-guidance"><div><Icon type="earnings"/><h3>{f.guidance.period} 公司指引</h3><span>{f.guidance.basis}</span></div><p>营收 <b>{f.guidance.revenue}</b> · EPS <b>{f.guidance.eps}</b> · 毛利率 <b>{f.guidance.grossMargin}</b></p><small>这是管理层指引，和市场一致预期分开。未接入同口径历史预期，不计算“超预期”。</small></div>
 <a className="sp-original-report" href={f.source} target="_blank" rel="noreferrer">美光官方财报与分部数据<Arrow external/></a>
 </>;}
function FundExposure({symbol,related,state,compact=false,onMore}){
 const rows=compact?related.slice(0,3):related,access=state.data?.access;
 return <section className="sp-fund-exposure"><div className="sp-section-line"><h3>哪些国内基金披露持有 {symbol}</h3>{compact&&related.length>3&&<button className="wt-text-button" onClick={onMore}>查看 {related.length} 只<Arrow/></button>}</div>
  {state.loading?<p className="sp-note">正在读取已授权的持仓快照…</p>:state.error?<p className="sp-note">{state.error}</p>:rows.length?<><div className="sp-table-scroll"><table className="sp-table"><thead><tr><th>基金</th><th>占基金净值</th><th>报告期</th><th>详情</th></tr></thead><tbody>{rows.map(f=><tr key={f.code}><td><b>{f.name}</b><small>{f.code}</small></td><td><strong>{f.weight.toFixed(2)}%</strong><div className="sp-fund-weight"><span style={{width:`${Math.min(f.weight,100)}%`}}/></div></td><td>{f.reportDate||'待核实'}</td><td><a href={`/fund/${f.code}`}>基金详情<Arrow/></a></td></tr>)}</tbody></table></div><p className="sp-exposure-note">财报前关注持仓集中度：占比越高，公司股价波动对净值的影响可能越大。以上是历史披露，当前仓位可能变化；其他持仓和汇率也会影响净值。</p></>:<Note>当前可见基金快照未匹配到 {symbol}，不代表国内没有基金持有。</Note>}
  {!state.loading&&!state.error&&<div className="sp-fund-scope">仅检索当前权限可见的 {access?.visible_count??state.data?.funds?.length??0} 只基金。{access?.locked_count>0?`另有 ${access.locked_count} 只受权限限制。`:''} 持仓来源：基金季报整理 / 东方财富；以原始报告期为准。</div>}
 </section>;
}
