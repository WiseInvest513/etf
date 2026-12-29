import { referenceReading } from '../product/premium-reference.js';
import { wiseArrival } from '../navigation/wise-arrival.js';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { toolEntry, subscribeToolLocation, toolSearch } from './tool-routing.js';
import { trackToolOpen } from './tool-events.js';
import { Arrow, Emoji, Panel } from '../platform/PlatformUI.jsx';
import { DirectoryWorkspace, DirectorySidebar } from '../platform/DirectoryWorkspace.jsx';
import { retryOldQuotas } from './quota-history.js';
import { usePublicSnapshot } from '../data/usePublicSnapshot.js';
import { productRoute, subscriptionState } from '../product/product-detail-model.js';
import { COST_TOOL_SEO, TODAY_FAQS, TODAY_PAGE_META } from '../seo/seo-content.js';
import { navigateWithinSite } from '../navigation/page-navigation.js';
import catalog from '../../catalog/products.v1.json';
import { TOOLS } from './tool-definitions.js';
import { feeDifference, isCoreIndexProduct } from './tool-public-data.js';
import PublicQueries from './PublicQueries.jsx';
import PurchasePaths from './PurchasePaths.jsx';
import ToolGuide from './ToolGuide.jsx';
import './public-tools.css';
import '../platform/learning-tools.css';
import './purchase-paths.css';

const number = (value, digits = 2) => Number.isFinite(value) ? value.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—';
const percent = value => `${number(value)}%`;
const signed = value => `${value > 0 ? '+' : ''}${number(value)}`;
const day = value => value ? String(value).slice(0, 10) : '时点未提供';

function Link({ href, children }) {
  const external = href.startsWith('https://');
  return <a className="tl-jump" href={href} {...(external ? { target:'_blank', rel:'noopener noreferrer' } : {})}>{children}<Arrow external={external}/></a>;
}

function Field({ field, value, onChange }) {
  const id = useId();
  return <div className="tl-field"><label htmlFor={id}>{field.label}</label>{field.options ?
    <select id={id} className="wt-input" value={value} onChange={event => onChange(field.key, event.target.value)}>{field.options.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select> :
    <input id={id} className="wt-input" type="number" autoComplete="off" min={field.min} max={field.max} step={field.step} value={value} onChange={event => onChange(field.key, event.target.value)} />}
  </div>;
}

function Metric({ label, value, unit, prominent = false }) {
  return <div className={`pt-metric ${prominent ? 'is-prominent' : ''}`}><span>{label}</span><strong>{value}{unit && <small>{unit}</small>}</strong></div>;
}
function Details({ rows }) {
  return <dl className="pt-result-rows">{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
const chartNumber = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 });
function ProjectionChart({ series, years, label }) {
  const width = 440, height = 140, left = 66, right = 12, top = 14, bottom = 24;
  const max = Math.max(1, ...series.flatMap(row => row.points));
  const y = value => height - bottom - value / max * (height - top - bottom);
  const x = year => left + year / years * (width - left - right);
  return <figure className="pt-projection-chart">
    <figcaption>{series.map(row => <span key={row.name} className={row.dashed ? 'is-dashed' : undefined}>{row.name}</span>)}</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {[0, max / 2, max].map(value => <g key={value}>
        <line x1={left} x2={width-right} y1={y(value)} y2={y(value)}/>
        <text x={left-7} y={y(value)+4} textAnchor="end">{chartNumber.format(value)}</text>
      </g>)}
      {series.map(row => <path key={row.name} d={row.points.map((value, i) => `${i ? 'L' : 'M'}${x(i)},${y(value)}`).join(' ')} fill="none" className={row.dashed ? 'is-dashed' : undefined}/>)}
      <text x={left} y={height-5}>现在</text><text x={width-right} y={height-5} textAnchor="end">第 {years} 年</text>
    </svg>
  </figure>;
}

function durationLabel(months) {
  if (months === null) return '60 年内未达标';
  if (months === 0) return '起始本金已达标';
  const years = Math.floor(months / 12);
  const remainder = months % 12;
  return [years ? `${years} 年` : null, remainder ? `${remainder} 个月` : null].filter(Boolean).join(' ');
}

function DcaResult({ result, target }) {
  const years = result.months / 12;
  const series = [
    { name: '估算资产', points: result.points.map(point => point.balance) },
    { name: '累计投入', points: result.points.map(point => point.invested), dashed: true },
  ];
  return <>
    <Metric label={`${years} 年后估算金额`} value={number(result.endBalance)} unit="元" prominent/>
    <div className="pt-two-metrics">
      <Metric label="累计投入（元）" value={number(result.invested)}/>
      <Metric label="情景损益（元）" value={signed(result.gain)}/>
    </div>
    <section className="pt-dca-target" aria-label="目标倒推">
      <h4>目标 {number(Number(target), Number(target) % 1 === 0 ? 0 : 2)} 元</h4>
      <dl>
        <div>
          <dt>{years} 年达标所需月投</dt>
          <dd>{number(result.targetContribution)} <small>元 / 月</small><small className="pt-dca-plan-total">累计投入 {number(result.targetPlanInvested)} 元</small></dd>
        </div>
        <div>
          <dt>按当前月投首次达标</dt>
          <dd>{durationLabel(result.targetMonths)}{result.investedAtGoal !== null && <small className="pt-dca-plan-total">累计投入 {number(result.investedAtGoal)} 元</small>}</dd>
        </div>
      </dl>
    </section>
    <ProjectionChart series={series} years={years} label="估算资产与累计投入的逐年对照，按填写的假设计算"/>
    <p className="pt-result-caption">按固定净年化回报与月末投入估算。实际回报会波动。</p>
  </>;
}
function CalculationResult({ tool, result, values }) {
  if (tool.id === 'dca') return <DcaResult result={result} target={values.target}/>;
  if(tool.id==='risk')return <><Metric label="按输入条件折算的数量" value={result.quantity.toLocaleString('zh-CN',{maximumSignificantDigits:8})} unit="股 / 币" prominent/><div className="pt-two-metrics"><Metric label="对应名义金额" value={number(result.notional)}/><Metric label="预设风险预算" value={number(result.budget)}/></div><Details rows={[["每股 / 币止损距离",number(result.distance,4)],["止损距离 / 入场价",percent(result.stopPercent)]]}/><p className="pt-result-caption">这是数量测算，金额均以输入的报价币计算。费用、滑点与跳空可能使实际损失超过预算。</p></>;
  if(tool.id==='reward')return <><Metric label="风险 : 目标回报" value={`1 : ${number(result.ratio)}`} prominent/><div className="pt-two-metrics"><Metric label="每股 / 币预设风险" value={number(result.distance,4)}/><Metric label="每股 / 币目标回报" value={number(result.reward,4)}/></div><Details rows={[["固定盈亏条件下的理论保本胜率",percent(result.breakeven)]]}/><p className="pt-result-caption">理论保本胜率是数学门槛，不是这次交易的成功概率。</p></>;
  if(tool.id==='leverage')return <><Metric label="假设平仓损益" value={signed(result.pnl)} prominent/><div className="pt-two-metrics"><Metric label="初始保证金" value={number(result.margin)}/><Metric label="相对初始保证金" value={`${signed(result.roe)}%`}/></div><Details rows={[["按交易方向计算的价格变化",`${signed(result.move)}%`],["折算数量",result.quantity.toLocaleString('zh-CN',{maximumSignificantDigits:8})]]}/><p className="pt-result-caption">未计费用、资金费率与强平。固定名义金额时，提高杠杆会减少保证金，不改变同一价格波动下的绝对损益。</p></>;
  if(tool.id==='entry')return <><p className="pt-result-context">同样花 {number(result.amount,0)} 元，按当前参数计算</p><Metric label={Math.abs(result.difference)<.005?'场内外买入成本基本相同':result.difference<0?'场内比场外多付的成本':'场内比场外少付的成本'} value={number(Math.abs(result.difference))} unit="元" prominent/><div className="pt-two-metrics"><Metric label="场外买入成本" value={number(result.fundCost)} unit="元"/><Metric label="场内买入成本" value={number(result.etfCost)} unit="元"/></div><Details rows={[
    ['场外对应净值金额',`${number(result.fundExposure)} 元`],['场内对应净值金额',`${number(result.etfExposure)} 元`],['场内佣金',`${number(result.commission)} 元`],['折溢价影响（折价为负）',`${signed(result.premiumCost)} 元`],
  ]}/><p className="pt-result-caption">成本包含填写的申购费、佣金及折溢价影响。这里不判断哪种产品未来收益更好。</p></>;
  if(tool.id==='fees')return <><Metric label="期末金额差额 · A 减 B" value={signed(result.difference)} unit="元" prominent/><div className="pt-two-metrics">{result.scenarios.map((row,i)=><Metric key={i} label={`方案 ${i?'B':'A'} · 年费率 ${row.rate}%`} value={number(row.balance)} unit="元"/>)}</div><ProjectionChart series={result.scenarios.map((row, index) => ({name: index ? '方案 B' : '方案 A', points: row.points, dashed: index === 1}))} years={result.years} label="两种年费率下的假设金额曲线"/><Details rows={result.scenarios.map((row,i)=>[`方案 ${i?'B':'A'} 累计扣费`,`${number(row.paid)} 元`])}/></>;
  if(tool.id==='stocks')return <><Metric label="本次交易名义金额" value={`$${number(result.amount)}`} prominent/><div className="pt-two-metrics">{result.scenarios.map(row=><Metric key={row.key} label={`方案 ${row.key} · 买卖合计费用`} value={`$${number(row.roundTrip)}`}/>)}</div><Details rows={result.scenarios.flatMap(row=>[
    [`方案 ${row.key} · 单次费用`, `$${number(row.oneWay)}`],[`方案 ${row.key} · 往返费用 / 成交额`,percent(row.effective)],[`方案 ${row.key} · 覆盖填写费用的卖出价`,`$${number(row.breakEven,4)} / 股`],
  ])}/></>;
  if(tool.id==='fx')return <><Metric label="人民币口径收益率" value={`${signed(result.total)}%`} prominent/><div className="pt-two-metrics"><Metric label="美元资产收益率" value={`${signed(result.asset)}%`}/><Metric label="美元兑人民币变化" value={`${signed(result.fx)}%`}/></div><Details rows={[
    ['资产价格贡献',`${signed(result.assetContribution)} 元`],['汇率单独贡献',`${signed(result.fxContribution)} 元`],['价格 × 汇率交互贡献',`${signed(result.interaction)} 元`],['期末人民币金额',`${number(result.final)} 元`],
  ]}/></>;
  if(tool.id==='crypto')return <><Metric label="扣除成本后的基准价值" value={number(result.net)} unit="报价币" prominent/><div className="pt-two-metrics"><Metric label="总成本" value={number(result.cost)} unit="报价币"/><Metric label="成本占预算" value={percent(result.effective)}/></div><Details rows={[
    ['交易手续费',number(result.fee)],['不利成交价偏离的影响',number(result.slipCost)],['提币总费用',number(result.transfer)],
  ]}/><p className="pt-result-caption">结果为按基准价格折算的价值，不是收到的代币数量。</p></>;
  return <><Metric label="APY · 有效年收益率" value={`${number(result.apy,3)}%`} prominent/><Metric label="APR · 名义年利率" value={`${number(result.apr,3)}%`}/><Details rows={[
    ['不复利 · 一年利息',number(result.simple)],['按选定频次复利 · 一年利息',number(result.compound)],['复利增加的金额',number(result.extra)],
  ]}/><p className="pt-result-caption">金额均与示例本金使用同一计价单位。</p></>;
}

function Calculator({ tool, initialValues }) {
  const [values,setValues]=useState(()=>({...tool.initial,...initialValues}));
  const formRef=useRef(null),resultRef=useRef(null);
  const showPart=ref=>{
    ref.current?.focus({preventScroll:true});
    ref.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  };
  let result,error;
  try { result=tool.calculate(values); } catch(exception) { error=exception.message; }
  const changeValue = (key, value) => setValues(previous => ({ ...previous, [key]: value }));
  return <div className="pt-calculator-grid">
    <form ref={formRef} tabIndex="-1" className="pt-calculator-fields" aria-label="测算参数" autoComplete="off" onSubmit={event=>event.preventDefault()}>
      <div className="pt-calc-section-heading">
        <h3>测算参数</h3>
        <button className="wt-text-button" type="button" onClick={()=>setValues({...tool.initial})}>恢复示例</button>
      </div>
      {initialValues && <p className="pt-parameter-help">已带入所选产品的年费率，其余是可调整的示例。</p>}
      {tool.id==='entry' && <div className="pt-budget-presets"><span>先试一个金额</span>{[10000,50000,100000].map(amount=><button className="wt-button" key={amount} type="button" aria-pressed={Number(values.amount)===amount} onClick={()=>changeValue('amount',String(amount))}>{amount/10000} 万元</button>)}</div>}
      <div className="tl-form-grid">
        {tool.fields.map(field => <Field key={field.key} field={field} value={values[field.key]} onChange={changeValue}/>)}
      </div>
      {tool.id==='dca' && <div className="pt-budget-presets pt-return-presets" role="group" aria-label="比较不同回报假设">
        <span>试算净年化回报</span>
        {[0, 4, 6, 8].map(rate => <button className="wt-button" key={rate} type="button" aria-pressed={values.annualReturn !== '' && Number(values.annualReturn) === rate} onClick={() => changeValue('annualReturn', String(rate))}>{rate}%</button>)}
      </div>}
      {tool.id==='entry' && <p className="pt-parameter-help">不知道费率？先用示例理解费用差异。实际费率请到购买渠道核对；这里的溢价也是假设值。</p>}
      <button className="wt-button wt-primary pt-mobile-calculation-action" type="button" onClick={()=>showPart(resultRef)}>查看计算结果<Arrow/></button>
      <p className="pt-temporary-note">输入仅用于当前计算，离开或刷新页面后清空。</p>
    </form>
    <section ref={resultRef} tabIndex="-1" className="pt-results" aria-label="计算结果">
      <div className="pt-calc-section-heading"><h3>测算结果</h3></div>
      <div className="pt-result-content" aria-live="polite">{error ? <p className="pt-error" role="status">{error}</p> : <CalculationResult tool={tool} result={result} values={values}/>}</div>
      <button className="wt-button pt-mobile-calculation-action" type="button" onClick={()=>showPart(formRef)}>调整金额与参数<Arrow/></button>
    </section>
  </div>;
}

const defaultCodes={nasdaq:['019172','016452','019524'],sp500:['017641','050025','161125']};
function ProductCompare({ snapshot, initialSelection, onSelect }) {
  const [index,setIndex]=useState(initialSelection?.index||'nasdaq'),[codes,setCodes]=useState(initialSelection?.codes||defaultCodes[initialSelection?.index||'nasdaq']);
  const board=snapshot.meta;
  const live=new Map([...(board?.funds?.data||[]),...(board?.etfs?.data||[])].map(row=>[row.code,row]));
  const options=catalog.products.filter(product=>isCoreIndexProduct(product,index));
  const products=codes.filter(Boolean).map(code=>{
    const identity=catalog.products.find(product=>product.code===code);
    return {...identity,...live.get(code)};
  });
  const feeInsight=feeDifference(products);
  const value=(row,key,unit='%',dateKey)=> <><b className={key==='rolling_1y'&&Number.isFinite(row[key])?(row[key]>0?'pt-positive':row[key]<0?'pt-negative':''):undefined}>{Number.isFinite(row[key])?`${key==='rolling_1y'?signed(row[key]):number(row[key])}${unit}`:'—'}</b>{dateKey&&<small>{day(row[dateKey])}</small>}</>;
  const rows=[
    ['产品类型', row=>row.product_type==='etf'?'场内 ETF':'场外基金'],
    ['年运作费率',row=>value(row,'fee_rate')],
    ['基金规模',row=>value(row,'scale',' 亿元','scale_as_of')],
    ['近一年滚动收益',row=>value(row,'rolling_1y','%','rolling_1y_as_of')],
    ['跟踪误差',row=>value(row,'track_error','%','track_error_as_of')],
    ['代销申购额度',row=>row.product_type==='etf'?'不适用':<><b>{row.subscription_snapshot_status==='fresh'?'':'历史 / 待更新 · '}{subscriptionState(row)==='suspended'?'暂停申购':row.daily_limit||'待确认'}</b><small>{day(row.subscription_as_of)}</small></>],
    ['场内折溢价参考',row=>{
      if(row.product_type==='fund') return '不适用';
      const r=referenceReading(row);
      return <><b>{r.label} {r.available?`${number(r.value)}%`:'—'}</b><small>价格 {r.quote||'待确认'}<br/>{r.basis==='IOPV 参考'?'IOPV':'净值'} {r.ref||'待确认'}</small></>;
    }],
  ];
  return <>
    <div className="wt-panel-header pt-compare-header"><div><h2><Emoji>🧺</Emoji>先看一组基金有什么不同</h2><p className="tl-description">已选 {products.length} 只{index==='nasdaq'?'纳指 100':'标普 500'}产品；换成你想比较的产品即可。</p></div><div className="pt-compare-toolbar"><div className="wt-tabs" role="group" aria-label="对比指数">{[['nasdaq','纳指 100'],['sp500','标普 500']].map(([key,label])=><button key={key} type="button" aria-pressed={index===key} onClick={()=>{setIndex(key);setCodes(defaultCodes[key]);}}>{label}</button>)}</div><button className="wt-text-button" type="button" onClick={snapshot.refresh} disabled={snapshot.loading}>{snapshot.loading?'读取公开数据…':'刷新数据'}</button></div></div>
    <div className="pt-product-selectors">{codes.map((code,i)=><label key={i}><span>对比产品 {i+1}</span><select className="wt-input" aria-label={`对比产品 ${i+1}`} value={code} autoComplete="off" onChange={event=>{
      const value=event.target.value;
      setCodes(previous=>previous.map((item,j)=>i===j?value:item));
      if(event.isTrusted && value && !codes.includes(value)) wiseArrival?.record('compare_add');
    }}>{i===2?<option value="">不比较第三只</option>:null}{options.map(product=><option key={product.code} value={product.code} disabled={codes.some((selected,j)=>j!==i&&selected===product.code)}>{product.code} · {product.name}</option>)}</select></label>)}</div>
    {snapshot.error&&<div className="pt-data-status" role="status">公开数据暂时无法刷新。已有数据保留原日期，缺失指标显示为 —。</div>}
    <div className="pt-fee-insight" aria-live="polite"><div><h3>{feeInsight?`这组产品，每 1 万元的年费用约差 ${number(feeInsight.annualDifference)} 元。`:snapshot.loading?'正在读取这组产品的数据…':'费率数据还不完整，暂不计算费用差。'}</h3><p>{feeInsight?`年费率相差 ${number(feeInsight.points)} 个百分点，按金额不变估算；费用低不代表跟踪更好。`:'你可以先查看已有指标，或点击刷新数据重试。'}</p></div>{feeInsight&&<button className="wt-button" type="button" onClick={()=>onSelect('fees',{feeA:String(feeInsight.low),feeB:String(feeInsight.high)})}>看看长期差多少<Arrow/></button>}</div>
    <p className="pt-table-hint">左右滑动查看完整对比</p>
    <div className="wt-table-scroll pt-comparison-scroll" tabIndex="0" aria-label="产品对比表，可横向滚动"><table className="pt-comparison-table"><thead><tr><th scope="col">比较项目</th>{products.map((product,i)=><th key={product.code} scope="col"><div className="pt-product-identity"><span className="pt-product-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</span><div><span>{product.code}</span><b>{product.name}</b></div></div></th>)}</tr></thead><tbody>{rows.map(([label,render])=><tr key={label}><th scope="row">{label}</th>{products.map(row=><td key={row.code}>{render(row)}</td>)}</tr>)}<tr><th scope="row">进一步了解</th>{products.map(row=><td key={row.code}><Link href={productRoute(row)}>产品详情</Link></td>)}</tr></tbody></table></div>
    <p className="pt-comparison-source">历史额度不能视为当前可买状态。每个指标保留各自日期，不能只凭费用或历史收益选择产品。</p>
    <details className="pt-method"><summary>数据来源与指标说明</summary><p>来源：东方财富基金接口、场内价格快照。额度为代销展示口径；费率未提供独立更新日期。折溢价对照的价格与净值可能跨日。跟踪误差用于观察产品与指数表现的偏离程度，比较时也要核对统计区间。</p></details>
    <div className="pt-next-step"><b>看完差异，下一步：</b><button className="wt-button wt-primary" type="button" onClick={()=>onSelect('availability')}>查额度与溢价<Arrow/></button><button className="wt-button" type="button" onClick={()=>onSelect('entry')}>算买入成本<Arrow/></button></div>
  </>;
}

const toolsById = new Map(TOOLS.map(tool => [tool.id, tool]));
const riskTools = ['risk', 'reward', 'leverage'].map(id => toolsById.get(id));
const toolGroups = [
  { title: '查询与比较', tone: 'blue', tools: [
    { id: 'paths', title: '购买路径', icon: '🛒' },
    { ...toolsById.get('compare'), title: '产品对比', icon: '📊' },
    { id: 'availability', title: '额度与溢价', icon: '💰' },
    { ...toolsById.get('entry'), title: '买入成本' },
  ] },
  { title: '风险与杠杆', tone: 'purple', tools: riskTools },
  { title: '费用与收益', tone: 'teal', tools: ['dca', 'fees', 'stocks', 'fx', 'crypto', 'yield'].map(id => toolsById.get(id)) },
];

function ToolDirectory({ selected, onSelect, landingPage }) {
  return <DirectorySidebar className="pt-tool-directory" aria-label="投资工具目录">
    {landingPage ? <b className="pt-directory-title">投资工具</b> : <h1 className="pt-directory-title">投资工具</h1>}
    <div className="pt-directory-groups">
      {toolGroups.map(group => <section className={`pt-directory-group wt-tone-${group.tone}`} key={group.title}>
        <h2>{group.title}</h2>
        <ul>{group.tools.map(tool => <li key={tool.id}>
          <button type="button" data-tool={tool.id} aria-pressed={selected === tool.id} onClick={() => onSelect(tool.id)}>
            <Emoji>{tool.icon}</Emoji><span>{tool.title}</span>
          </button>
        </li>)}</ul>
      </section>)}
    </div>
    <select className="wt-input pt-directory-select" aria-label="选择工具" value={selected} onChange={event => onSelect(event.target.value)}>
      {toolGroups.map(group => <optgroup label={group.title} key={group.title}>
        {group.tools.map(tool => <option value={tool.id} key={tool.id}>{tool.title}</option>)}
      </optgroup>)}
    </select>
  </DirectorySidebar>;
}

export default function PublicTools({ landing } = {}) {
  const search=useSyncExternalStore(subscribeToolLocation,toolSearch);
  const entry=useMemo(()=>toolEntry(search, landing),[search,landing]);
  useEffect(()=>{
    if(entry.search!==search){
      window.history.replaceState(window.history.state,'',`${window.location.pathname}${entry.search}${window.location.hash}`);
      window.dispatchEvent(new Event('wise:page-navigation'));
    }
  },[entry.search,search]);
  const limitsPage=landing==='limits'?TODAY_PAGE_META.limits:null;
  const costPage=landing==='cost'?COST_TOOL_SEO:null;
  return <PublicToolsWorkspace key={`${landing || 'tools'}:${entry.search}`} entry={entry} limitsPage={limitsPage} costPage={costPage}/>;
}

function PublicToolsWorkspace({entry, limitsPage, costPage}) {
  const [selected,setSelected]=useState(entry.selected),[visit,setVisit]=useState(0);
  const [seed,setSeed]=useState(entry.seed);
  const workspaceRef=useRef(null);
  const snapshot=usePublicSnapshot('/api/daily-board',{interval:300000,revalidate:Boolean(limitsPage),retryOnce:limitsPage?retryOldQuotas:undefined});
  const selectTool = (id, initialValues = null, fromWorkspace = false) => {
    if (id === selected && initialValues === null) return;
    if (costPage && id !== 'entry') {
      trackToolOpen(id, fromWorkspace);
      navigateWithinSite(id==='paths'?'/tools':`/tools?view=${id==='availability'?'query':id}`);
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const workspace = workspaceRef.current;
    const offset = parseFloat(getComputedStyle(workspace).scrollMarginTop);
    const startAboveViewport = workspace.getBoundingClientRect().top < offset - 2;
    const changeTool = () => {
      setSelected(id);
      setSeed(initialValues);
      setVisit(value => value + 1);
    };
    if (startAboveViewport || fromWorkspace) {
      flushSync(changeTool);
      if (startAboveViewport) workspace.scrollIntoView({ behavior: 'instant', block: 'start' });
      if (fromWorkspace) workspace.focus({ preventScroll: true });
    } else {
      changeTool();
    }
    if (id !== selected) trackToolOpen(id, fromWorkspace);
  };
  const openRelatedTool = (id, initialValues) => selectTool(id, initialValues, true);
  const compareProduct=row=>{
    const index=isCoreIndexProduct(row,'nasdaq')?'nasdaq':'sp500';
    const codes=[...new Set([row.code,...defaultCodes[index]])].slice(0,3);
    openRelatedTool('compare',{index,codes});
    if (codes.length >= 2) wiseArrival?.record('compare_add');
  };
  // Browsers may restore a page from bfcache without remounting React.
  useEffect(()=>{
    const reset=()=>{
      setSelected(entry.selected);
      setSeed(entry.seed);
      setVisit(value=>value+1);
    };
    const restore=event=>{if(event.persisted)reset();};
    const leaving=()=>flushSync(reset);
    window.addEventListener('pageshow',restore);
    window.addEventListener('pagehide',leaving);
    return()=>{window.removeEventListener('pageshow',restore);window.removeEventListener('pagehide',leaving);};
  },[entry.selected,entry.seed]);
  const tool = toolsById.get(selected);
  const landingPage=limitsPage||costPage;
  return <main className={`wt-main tl-page pt-page pt-task-page${limitsPage && selected === 'availability' ? ' pt-limits-landing' : ''}${costPage ? ' pt-cost-landing' : ''}`}>
    {limitsPage && <div className="wt-page-heading"><div><h1>{limitsPage.heading}</h1><p>{limitsPage.description}</p></div></div>}
    <DirectoryWorkspace className="pt-workbench">
      <ToolDirectory selected={selected} onSelect={selectTool} landingPage={landingPage}/>
      <div className="pt-work-column">
        <div ref={workspaceRef} className="pt-workspace-anchor" tabIndex="-1" aria-label="当前工具">
          <Panel className={`pt-workspace pt-tool-${selected}`} tone="blue">
            {tool?.calculate && <div className="pt-calculator-heading">{costPage ? <h1><Emoji>{tool.icon}</Emoji>{tool.title}</h1> : <h2><Emoji>{tool.icon}</Emoji>{tool.title}</h2>}<p>{tool.description}</p></div>}
            <div key={`${selected}-${visit}`}>{selected==='paths'?<PurchasePaths onTool={openRelatedTool} initialCategory={seed?.category}/>:selected==='compare'?<ProductCompare snapshot={snapshot} initialSelection={seed} onSelect={openRelatedTool}/>:selected==='availability'?<PublicQueries snapshot={snapshot} initialSelection={seed} limitsLanding={Boolean(limitsPage)} onCompare={compareProduct} onCost={()=>openRelatedTool('entry')}/>:<Calculator tool={tool} initialValues={seed}/>}</div>
          </Panel>
        </div>
        <ToolGuide key={selected} selected={selected} tool={tool} limitsFaq={limitsPage && selected === 'availability' ? TODAY_FAQS.limits : null}/>
      </div>
    </DirectoryWorkspace>
  </main>;
}
