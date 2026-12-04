import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { toolEntry, subscribeToolLocation, toolSearch } from './tool-routing.js';
import { Arrow, Emoji, Panel } from '../platform/PlatformUI.jsx';
import { usePublicSnapshot } from '../data/usePublicSnapshot.js';
import { productRoute, subscriptionState } from '../product/product-detail-model.js';
import catalog from '../../catalog/products.v1.json';
import { TOOLS } from './tool-definitions.js';
import { feeDifference, isCoreIndexProduct } from './tool-public-data.js';
import PublicQueries from './PublicQueries.jsx';
import PurchasePaths from './PurchasePaths.jsx';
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
  return <div className={`pt-metric ${prominent ? 'is-prominent' : ''}`}><span>{label}</span><strong>{value}<small>{unit}</small></strong></div>;
}
function Details({ rows }) {
  return <dl className="pt-result-rows">{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function FeeChart({ result }) {
  const width=440,height=160,left=75,right=15,top=20,bottom=28;
  const max=Math.max(...result.scenarios.flatMap(row=>row.points));
  const y = value => height-bottom-value/max*(height-top-bottom);
  const x = index => left+index/result.years*(width-left-right);
  return <svg className="pt-fee-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="两种年费率下的数学情景曲线，不是历史行情">
    {[0,max/2,max].map(value=><g key={value}><line x1={left} x2={width-right} y1={y(value)} y2={y(value)} stroke="#e1e7f1"/><text x={left-7} y={y(value)+4} textAnchor="end">{number(value,0)}</text></g>)}
    {result.scenarios.map((row,index)=><path key={index} d={row.points.map((value,i)=>`${i?'L':'M'}${x(i)},${y(value)}`).join(' ')} fill="none" stroke={index?'#8b6bc4':'#4164ed'} strokeWidth="2.5"/>)}
    <text x={left} y={height-6}>现在</text><text x={width-right} y={height-6} textAnchor="end">第 {result.years} 年</text>
  </svg>;
}
function CalculationResult({ tool, result }) {
  if(tool.id==='entry')return <><p className="pt-result-context">同样花 {number(result.amount,0)} 元，按当前参数计算</p><Metric label={Math.abs(result.difference)<.005?'场内外买入成本基本相同':result.difference<0?'场内比场外多付的成本':'场内比场外少付的成本'} value={number(Math.abs(result.difference))} unit="元" prominent/><div className="pt-two-metrics"><Metric label="场外买入成本" value={number(result.fundCost)} unit="元"/><Metric label="场内买入成本" value={number(result.etfCost)} unit="元"/></div><Details rows={[
    ['场外对应净值金额',`${number(result.fundExposure)} 元`],['场内对应净值金额',`${number(result.etfExposure)} 元`],['场内佣金',`${number(result.commission)} 元`],['折溢价影响（折价为负）',`${signed(result.premiumCost)} 元`],
  ]}/><p className="pt-result-caption">成本包含填写的申购费、佣金及折溢价影响。这里不判断哪种产品未来收益更好。</p></>;
  if(tool.id==='fees')return <><Metric label="期末金额差额 · A 减 B" value={signed(result.difference)} unit="元" prominent/><div className="pt-two-metrics">{result.scenarios.map((row,i)=><Metric key={i} label={`方案 ${i?'B':'A'} · 年费率 ${row.rate}%`} value={number(row.balance)} unit="元"/>)}</div><FeeChart result={result}/><Details rows={result.scenarios.map((row,i)=>[`方案 ${i?'B':'A'} 累计扣费`,`${number(row.paid)} 元`])}/></>;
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
  return <>
    <div className="pt-scenario-caption"><span>{initialValues?'已带入所选产品的年费率，其余是可调整的示例。':'已填好一组示例，改一个数字就能看到结果变化。'}</span><button className="wt-text-button" type="button" onClick={()=>setValues({...tool.initial})}>恢复示例</button></div>
    <div className="pt-calculator-grid">
      <form ref={formRef} tabIndex="-1" className="pt-calculator-fields" autoComplete="off" onSubmit={event=>event.preventDefault()}>{tool.id==='entry'&&<div className="pt-budget-presets"><span>先试一个金额</span>{[10000,50000,100000].map(amount=><button className="wt-button" key={amount} type="button" aria-pressed={Number(values.amount)===amount} onClick={()=>setValues(previous=>({...previous,amount:String(amount)}))}>{amount/10000} 万元</button>)}</div>}<div className="tl-form-grid">{tool.fields.map(field=><Field key={field.key} field={field} value={values[field.key]} onChange={(key,value)=>setValues(previous=>({...previous,[key]:value}))}/>)}</div>{tool.id==='entry'&&<p className="pt-parameter-help">不知道费率？先用示例理解费用差异。实际费率请到购买渠道核对；这里的溢价也是假设值。</p>}<button className="wt-button wt-primary pt-mobile-calculation-action" type="button" onClick={()=>showPart(resultRef)}>查看计算结果<Arrow/></button><p className="pt-temporary-note">输入仅用于当前计算，离开或刷新页面后清空。</p></form>
      <section ref={resultRef} tabIndex="-1" className="pt-results" aria-label="计算结果"><div className="pt-result-content" aria-live="polite">{error ? <p className="pt-error" role="status">{error}</p> : <CalculationResult tool={tool} result={result}/>}</div><button className="wt-button pt-mobile-calculation-action" type="button" onClick={()=>showPart(formRef)}>调整金额与参数<Arrow/></button></section>
    </div>
    <details className="pt-method"><summary>计算口径与说明</summary><p>{tool.note}</p>{tool.source ? <Link href={tool.source[1]}>{tool.source[0]}</Link> : null}</details>
    {tool.learn ? <div className="pt-learn-link"><Link href={tool.learn}>到主站阅读相关教程</Link></div> : null}
  </>;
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
    ['场内折溢价参考',row=>row.product_type==='fund'?'不适用':<><b>{Number.isFinite(row.premium)?`${number(row.premium)}%`:'—'}</b><small>价格 {day(row.premium_quote_as_of||row.quote_as_of)}<br/>净值 {day(row.premium_nav_as_of||row.nav_as_of||row.nav_date)}</small></>],
  ];
  return <>
    <div className="wt-panel-header pt-compare-header"><div><h2><Emoji>🧺</Emoji>先看一组基金有什么不同</h2><p className="tl-description">已选 {products.length} 只{index==='nasdaq'?'纳指 100':'标普 500'}产品；换成你想比较的产品即可。</p></div><div className="pt-compare-toolbar"><div className="wt-tabs" role="group" aria-label="对比指数">{[['nasdaq','纳指 100'],['sp500','标普 500']].map(([key,label])=><button key={key} type="button" aria-pressed={index===key} onClick={()=>{setIndex(key);setCodes(defaultCodes[key]);}}>{label}</button>)}</div><button className="wt-text-button" type="button" onClick={snapshot.refresh} disabled={snapshot.loading}>{snapshot.loading?'读取公开数据…':'刷新数据'}</button></div></div>
    <div className="pt-product-selectors">{codes.map((code,i)=><label key={i}><span>对比产品 {i+1}</span><select className="wt-input" aria-label={`对比产品 ${i+1}`} value={code} autoComplete="off" onChange={event=>setCodes(previous=>previous.map((item,j)=>i===j?event.target.value:item))}>{i===2?<option value="">不比较第三只</option>:null}{options.map(product=><option key={product.code} value={product.code} disabled={codes.some((selected,j)=>j!==i&&selected===product.code)}>{product.code} · {product.name}</option>)}</select></label>)}</div>
    {snapshot.error&&<div className="pt-data-status" role="status">公开数据暂时无法刷新。已有数据保留原日期，缺失指标显示为 —。</div>}
    <div className="pt-fee-insight" aria-live="polite"><div><h3>{feeInsight?`这组产品，每 1 万元的年费用约差 ${number(feeInsight.annualDifference)} 元。`:snapshot.loading?'正在读取这组产品的数据…':'费率数据还不完整，暂不计算费用差。'}</h3><p>{feeInsight?`年费率相差 ${number(feeInsight.points)} 个百分点，按金额不变估算；费用低不代表跟踪更好。`:'你可以先查看已有指标，或点击刷新数据重试。'}</p></div>{feeInsight&&<button className="wt-button" type="button" onClick={()=>onSelect('fees',{feeA:String(feeInsight.low),feeB:String(feeInsight.high)})}>看看长期差多少<Arrow/></button>}</div>
    <p className="pt-table-hint">左右滑动查看完整对比</p>
    <div className="wt-table-scroll pt-comparison-scroll" tabIndex="0" aria-label="产品对比表，可横向滚动"><table className="pt-comparison-table"><thead><tr><th scope="col">比较项目</th>{products.map((product,i)=><th key={product.code} scope="col"><div className="pt-product-identity"><span className="pt-product-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</span><div><span>{product.code}</span><b>{product.name}</b></div></div></th>)}</tr></thead><tbody>{rows.map(([label,render])=><tr key={label}><th scope="row">{label}</th>{products.map(row=><td key={row.code}>{render(row)}</td>)}</tr>)}<tr><th scope="row">进一步了解</th>{products.map(row=><td key={row.code}><Link href={productRoute(row)}>产品详情</Link></td>)}</tr></tbody></table></div>
    <p className="pt-comparison-source">历史额度不能视为当前可买状态。每个指标保留各自日期，不能只凭费用或历史收益选择产品。</p>
    <details className="pt-method"><summary>数据来源与指标说明</summary><p>来源：东方财富基金接口、场内价格快照。额度为代销展示口径；费率未提供独立更新日期。折溢价对照的价格与净值可能跨日。跟踪误差用于观察产品与指数表现的偏离程度，比较时也要核对统计区间。</p></details>
    <div className="pt-next-step"><b>看完差异，下一步：</b><button className="wt-button wt-primary" type="button" onClick={()=>onSelect('availability')}>查额度与溢价<Arrow/></button><button className="wt-button" type="button" onClick={()=>onSelect('entry')}>算买入成本<Arrow/></button></div>
  </>;
}

const mainTasks = [
  {id:'paths',tone:'blue',icon:'🛒',question:'买什么，从哪开始？',action:'购买路径'},
  {id:'compare',tone:'purple',icon:'📊',question:'几只基金，差别在哪里？',action:'产品对比'},
  {id:'availability',tone:'teal',icon:'💰',question:'限额多少？溢价有多高？',action:'额度与溢价'},
  {id:'entry',tone:'blue',icon:'⚖️',question:'买入要多付哪些费用？',action:'买入成本'},
];
const extraQuestions = {
  fees:'费率只差一点，长期差多少？',
  stocks:'买卖一笔美股，手续费多少？',
  fx:'美元资产涨了，人民币收益多少？',
  crypto:'买币再提币，总共扣了多少钱？',
  yield:'APR 和 APY，能直接比吗？',
};
function ToolSelector({ selected, onSelect }) {
  return <section className="pt-selector" aria-label="选择你想解决的问题">
    <div className="pt-featured-tools">{mainTasks.map(item=><button className={`wt-card wt-tone-${item.tone} pt-feature-tool`} type="button" key={item.id} data-tool={item.id} aria-pressed={selected===item.id} onClick={()=>onSelect(item.id)}>
      <span className="pt-tool-icon"><Emoji>{item.icon}</Emoji></span><span className="pt-feature-copy"><b>{item.action}</b><small>{item.question}</small></span><Arrow/>
    </button>)}</div>
  </section>;
}

export default function PublicTools() {
  const search=useSyncExternalStore(subscribeToolLocation,toolSearch);
  const entry=toolEntry(search);
  useEffect(()=>{
    if(entry.search!==search){
      window.history.replaceState(window.history.state,'',`${window.location.pathname}${entry.search}${window.location.hash}`);
      window.dispatchEvent(new Event('wise:page-navigation'));
    }
  },[entry.search,search]);
  return <PublicToolsWorkspace key={search} entry={entry}/>;
}

function PublicToolsWorkspace({entry}) {
  const [selected,setSelected]=useState(entry.selected),[visit,setVisit]=useState(0);
  const [seed,setSeed]=useState(entry.seed);
  const workspaceRef=useRef(null);
  const snapshot=usePublicSnapshot('/api/daily-board',{interval:300000});
  const selectTool=(id,initialValues=null)=>{
    setSelected(id);setSeed(initialValues);setVisit(value=>value+1);
    requestAnimationFrame(()=>{
      workspaceRef.current?.focus({preventScroll:true});
      workspaceRef.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    });
  };
  const compareProduct=row=>{
    const index=isCoreIndexProduct(row,'nasdaq')?'nasdaq':'sp500';
    const codes=[...new Set([row.code,...defaultCodes[index]])].slice(0,3);
    selectTool('compare',{index,codes});
  };
  // Browsers may restore a page from bfcache without remounting React.
  useEffect(()=>{
    const reset=event=>{if(event.persisted){const next=toolEntry(window.location.search);setSelected(next.selected);setSeed(next.seed);setVisit(value=>value+1);}};
    const leaving=()=>flushSync(()=>{setSelected(entry.selected);setSeed(entry.seed);setVisit(value=>value+1);});
    window.addEventListener('pageshow',reset);
    window.addEventListener('pagehide',leaving);
    return()=>{window.removeEventListener('pageshow',reset);window.removeEventListener('pagehide',leaving);};
  },[entry.selected,entry.seed]);
  const tool=TOOLS.find(item=>item.id===selected);
  return <main className="wt-main tl-page pt-page pt-task-page">
    <div className="wt-page-heading"><div><h1>投资工具</h1><p>选产品、找渠道、算清费用。</p></div><nav className="pt-calculator-shortcuts" aria-label="更多计算工具">{TOOLS.filter(item=>extraQuestions[item.id]).map(item=><button key={item.id} type="button" data-tool={item.id} aria-pressed={selected===item.id} onClick={()=>selectTool(item.id)}><Emoji>{item.icon}</Emoji>{item.title}</button>)}</nav></div>
    <ToolSelector selected={selected} onSelect={selectTool}/>
    <div ref={workspaceRef} className="pt-workspace-anchor" tabIndex="-1" aria-label="当前工具结果">
      <Panel className={`pt-workspace pt-tool-${selected}`} tone="blue">
        {tool?.calculate&&<div className="pt-calculator-heading"><h2><Emoji>{tool.icon}</Emoji>{tool.title}</h2><p>{tool.description}</p></div>}
        <div key={`${selected}-${visit}`}>{selected==='paths'?<PurchasePaths onTool={selectTool}/>:selected==='compare'?<ProductCompare snapshot={snapshot} initialSelection={seed} onSelect={selectTool}/>:selected==='availability'?<PublicQueries snapshot={snapshot} initialSelection={seed} onCompare={compareProduct} onCost={()=>selectTool('entry')}/>:<Calculator tool={tool} initialValues={seed}/>}</div>
      </Panel>
    </div>
    <div className="pt-learning-help"><b>继续了解</b><Link href="https://www.wise-invest.org/articles/series/nasdaq-investing">ETF 基础与费用</Link><Link href="https://www.wise-invest.org/articles/index/gCSTzdEB">购买方式教程</Link><Link href="/learn">更多学习内容</Link><span className="pt-privacy">无需提交持仓 · 输入不上传、不保存</span></div>
  </main>;
}
