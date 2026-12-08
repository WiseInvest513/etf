import {useState} from 'react';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Icon,Note,Segments} from './StockPrimitives.jsx';
import {companyName} from './company-directory.js';
import {dateTime,addDays,money,pct} from './stock-data-helpers.js';
import {useMarketDate} from './useCountdownClock.js';
import {useEarningsResults} from './useEarningsResults.js';
import {selectResults,resultOutcome} from './earnings-research-model.js';
import {EarningsReviewGuide} from './EarningsStudy.jsx';

const OUTCOME={beat:'高于预期',miss:'低于预期',inline:'符合预期',missing:'预期缺失'};
const BASIS='EPS 和预期为 Nasdaq 配对数据，来源未逐条标明 GAAP / 调整后口径，不与公司 GAAP 指标混算；预期差沿用来源值。';
function Outcome({report}) {const type=resultOutcome(report);return <span className={`sp-eps-outcome is-${type}`}>{OUTCOME[type]}{type!=='missing'&&Number.isFinite(report.surprisePct)&&<b>{pct(report.surprisePct)}</b>}</span>;}
export function EarningsHistory({symbol}) {
  const state=useEarningsResults(),company=state.data?.companies?.find(c=>c.symbol===symbol);
  const reports=[...(company?.reports||[])].sort((a,b)=>b.released.localeCompare(a.released)),latest=reports[0];
  return <section className="sp-earnings-history"><div className="sp-section-line"><h3>最近已收录的一季</h3><span>EPS 对照 · Nasdaq 配对口径</span></div>
    {state.loading?<Note>读取财报结果快照…</Note>:!company?.reports?.length?<Note>{state.error?'财报结果暂时读取失败，请稍后重试。阅读提纲仍可查看。':'尚未收录该公司的 EPS 配对结果，可先按下方提纲核对公司披露。'}</Note>:<>
      <div className="sp-latest-result"><div className="sp-latest-period"><b>财季末 {latest.periodEnd}</b><span>{latest.released} 发布{company.status!=='available'?' · 历史快照待更新':''}</span></div><dl><div><dt>实际 EPS</dt><dd>{money(latest.eps)}</dd></div><div><dt>市场预期 EPS</dt><dd>{money(latest.consensus)}</dd></div><div><dt>与这份预期对照</dt><dd><Outcome report={latest}/></dd></div></dl></div>
      <details className="sp-history-disclosure"><summary>展开近四季对照与数据口径<Arrow/></summary><div className="sp-table-scroll"><table className="sp-table"><thead><tr><th>财季末 / 发布日</th><th>EPS</th><th>预期 EPS</th><th>预期差</th></tr></thead><tbody>{reports.map(r=><tr key={r.released+r.periodEnd}><td>{r.periodEnd}<small>{r.released}</small></td><td>{money(r.eps)}</td><td>{money(r.consensus)}</td><td><Outcome report={r}/></td></tr>)}</tbody></table></div><Note>{BASIS}</Note></details>
      <div className="sp-results-source"><span>采集 {dateTime(company.lastSuccessAt)} 北京{company.status!=='available'||state.error?' · 待更新':''}</span><a href={company.url} target="_blank" rel="noreferrer">Nasdaq 原始数据<Arrow external/></a></div>
      <p className="sp-result-context">来源未区分 GAAP / 调整后 EPS，勿与公司公告的不同口径直接混比。高于预期仍需结合收入、现金流与指引核验。</p>
    </>}
  </section>;
}
export default function EarningsResults({openCompany}) {
  const state=useEarningsResults(),today=useMarketDate();
  const [query,setQuery]=useState(''),[range,setRange]=useState('180'),[outcome,setOutcome]=useState('all'),[scope,setScope]=useState('最近一季'),[sort,setSort]=useState('date'),[limit,setLimit]=useState(30);
  const companies=state.data?.companies||[];
  const rows=selectResults(companies,{query,from:range==='all'?null:addDays(today,-Number(range)),to:today,outcome,latest:scope==='最近一季',sort,nameFor:companyName});
  const loaded=companies.filter(c=>c.reports.length),comparable=rows.filter(r=>r.outcome!=='missing');
  return <>
    <div className="sp-list-toolbar sp-results-controls"><label className="sp-list-search"><Icon type="search"/><input aria-label="搜索财报结果" placeholder="公司名称或代码" value={query} onChange={e=>setQuery(e.target.value)}/></label><Segments items={['最近一季','近四季']} label="结果季度范围" value={scope} onChange={setScope}/><select aria-label="结果发布日期" value={range} onChange={e=>setRange(e.target.value)}><option value="90">近 90 天发布</option><option value="180">近 180 天发布</option><option value="365">近一年发布</option><option value="all">全部已收录日期</option></select><select aria-label="EPS 预期筛选" value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="all">全部预期结果</option>{Object.entries(OUTCOME).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><select aria-label="结果排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="date">发布日从近到远</option><option value="surprise">预期差从高到低</option></select></div>
    <div className="sp-earnings-status" role="status"><span>已取得 <b>{loaded.length}</b> 家 · 当前 <b>{rows.length}</b> 季度记录 · {comparable.length} 条可对照{state.error&&<em>读取失败，暂用已载入数据</em>}</span><button className="wt-text-button" onClick={state.refresh} disabled={state.loading}>刷新快照</button></div>
    <EarningsReviewGuide/>
    <Panel className="sp-table-panel sp-data-panel sp-earnings-results"><div className="sp-table-scroll"><table className="sp-table"><thead><tr><th>公司 / 财季末</th><th>发布日期</th><th>EPS</th><th>市场预期 EPS</th><th>预期差</th><th>研究入口</th></tr></thead><tbody>{rows.slice(0,limit).map(row=><tr key={row.company.symbol+row.released+row.periodEnd}><td><button className="sp-result-company" onClick={()=>openCompany(row.company.symbol,'earnings')}><CompanyMark symbol={row.company.symbol}/><span><b>{row.company.symbol} {companyName(row.company.symbol)!==row.company.symbol?companyName(row.company.symbol):''}</b><small>财季末 {row.periodEnd}</small></span></button></td><td>{row.released}<small>{row.company.status==='stale'?'历史快照 · 待更新':'已发布'}</small></td><td>{money(row.eps)}</td><td>{money(row.consensus)}</td><td><Outcome report={row}/></td><td><button className="wt-text-button" onClick={()=>openCompany(row.company.symbol,'earnings')}>近四季 / 研究问题<Arrow/></button></td></tr>)}</tbody></table></div>
    {!rows.length&&<p className="cm-empty">{state.loading?'正在读取财报结果…':'当前没有匹配结果，可调整发布日期或筛选条件。'}</p>}
    {rows.length>limit&&<button className="wt-text-button sp-results-more" onClick={()=>setLimit(limit+30)}>展开更多 {Math.min(30,rows.length-limit)} 条<Arrow/></button>}
    <Note>{BASIS} 目前补齐 EPS 对照；营收、业务分部和指引只展示已核验的公司披露。日常股价涨跌不作为财报后表现。</Note></Panel>
  </>;
}
