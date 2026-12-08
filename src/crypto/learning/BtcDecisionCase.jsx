import { Children, useMemo, useState } from 'react';
import CourseIcon from '../../learn/CourseIcon.jsx';
import { Arrow } from '../../platform/PlatformUI.jsx';
import HistoricalCandleChart from './HistoricalCandleChart.jsx';
import { historicalSeries } from './btc-history-model.js';
import { CASE_STEPS, DECISION_DATE, EVIDENCE_KEYS, EVIDENCE_OPTIONS, JUDGMENTS, REPLAY_DAYS, REVISIONS, decisionReferences, planJournal, prerequisiteOrder, revealedCandles } from './btc-decision-model.js';
import './btc-history.css';
import './btc-decision.css';

const price=value=>value.toLocaleString('en-US',{maximumFractionDigits:1});
const label=(options,value)=>options.find(([id])=>id===value)?.[1]||'尚未选择';

function Choices({title,options,value,onChange,disabled=false}) {
  return <fieldset className="fl-decision-choices" disabled={disabled}><legend>{title}</legend>{options.map(([id,text])=><label key={id} className={value===id?'is-selected':''}><input type="radio" name={title} value={id} checked={value===id} onChange={()=>onChange(id)}/><span>{text}</span></label>)}</fieldset>;
}
function Continue({order,onNavigate,children}) {
  return <button className="wt-button wt-primary" onClick={()=>onNavigate(order)}>{children}<Arrow/></button>;
}
function TaskTitle({icon='practice',children}) {return <h4><span className="fl-decision-icon"><CourseIcon name={icon}/></span>{children}</h4>;}
function DecisionWorkspace({replay,gated,children}) {
  return <div className={`fl-decision-grid${gated?' is-gated':''}${replay?' is-replay':''}`}>{replay?Children.toArray(children).reverse():children}</div>;
}

export default function BtcDecisionCase({history,order,state,dispatch,onNavigate}) {
  const series=useMemo(()=>historicalSeries(history.candles),[history]);
  const refs=useMemo(()=>decisionReferences(series),[series]);
  const points=revealedCandles(series,state,order),latest=points.at(-1);
  const required=prerequisiteOrder(state,order),journal=planJournal(points,state,refs);
  const evidence=Object.keys(EVIDENCE_KEYS).filter(key=>state.evidence[key]===EVIDENCE_KEYS[key]).length;
  const completed=[state.judged,state.evidenceSaved,state.locked,state.step===REPLAY_DAYS,state.reviewed];
  const [overlay,setOverlay]=useState('support');
  return <section className="fl-history fl-decision" aria-label="BTC 连续决策案例">
    <header className="fl-history-heading">
      <span className="fl-decision-btc" aria-hidden="true">₿</span>
      <div><h3>同一段 BTC 行情，走完一次判断</h3><p>起点 2024-08-23 收盘 · BTCUSDT 永续 · UTC 日线 · 历史教学片段</p></div>
      <button className="wt-text-button" onClick={()=>{dispatch({type:'reset'});onNavigate(22);}}>重做本案例</button>
    </header>
    <nav className="fl-decision-steps" aria-label="BTC 案例步骤">{CASE_STEPS.map((title,index)=><button key={title} title={completed[index]?'本步已完成':title} aria-current={order===22+index?'step':undefined} onClick={()=>onNavigate(22+index)}><span>{index+1}</span>{title}{completed[index]&&<CourseIcon name="check"/>}</button>)}</nav>
    <p className="fl-history-task"><b>{order<=24?'把时间停在这里':'你的回放进度'}</b>{order<=24?'只用 8 月 23 日及以前的信息。先写下判断，后续走势将在锁定条件后逐日打开。':`已揭晓 ${state.step} / ${REPLAY_DAYS} 根日线 · 当前可见至 ${latest.date} 收盘。`}</p>
    {required?<div className="fl-decision-gate"><TaskTitle icon="review">先留下当时的判断</TaskTitle><p>这一节承接前面的记录。先完成「{CASE_STEPS[required-22]}」，再回来{order===26?'复盘':'继续'}，这样可以对照你在结果出现前想了什么。</p><Continue order={required} onNavigate={onNavigate}>去{CASE_STEPS[required-22]}</Continue></div>:null}
    <DecisionWorkspace gated={Boolean(required)} replay={order===25&&!required}>
      <div className="fl-decision-main">
        <CaseChart points={points} refs={refs} overlay={overlay} setOverlay={setOverlay}/>
        {order<=24&&<EvidenceFacts refs={refs} state={state} dispatch={dispatch} classify={order===23&&!required} onOverlay={setOverlay}/>}
        {order>=25&&!required&&journal.length>0&&<DailyJournal journal={journal} refs={refs} state={state}/>}
      </div>
      {!required&&<aside className="fl-decision-task" aria-label="本节案例任务">
        {order===22&&<>
          <TaskTitle>如果你在当天看盘</TaskTitle>
          <p>收盘上涨 {refs.initial.change.toFixed(2)}%，EMA 刚上穿，上方还有 7 月前高区域。接下来，你倾向怎样描述它？</p>
          <Choices title="我的初始判断" options={JUDGMENTS} value={state.judgment} disabled={state.locked} onChange={value=>dispatch({type:'judgment',value})}/>
          <label className="fl-decision-note">依据是什么？<textarea value={state.reason} maxLength={300} disabled={state.locked} placeholder="可选：写一个支持理由，再写一个让你犹豫的事实。" onChange={e=>dispatch({type:'reason',value:e.target.value})}/></label>
          {!state.judged?<button className="wt-button wt-primary" disabled={!state.judgment} onClick={()=>dispatch({type:'saveJudgment'})}>记录我的判断</button>:<div className="fl-decision-feedback" role="status"><b>已记录：{label(JUDGMENTS,state.judgment)}</b><p>先不判方向对错。下一步检查：这些指标是在互相补充，还是重复讲同一件事？</p><Continue order={23} onNavigate={onNavigate}>核对证据</Continue></div>}
          <small>判断与笔记仅保留在本次页面；刷新或离开后清空。</small>
        </>}
        {order===23&&<>
          <TaskTitle icon="review">给证据找对位置</TaskTitle><p>在图下为四组观察分类。EMA、布林带和成交量，不是四张可以简单相加的“赞成票”。</p>
          <div className="fl-decision-record"><b>你的初始判断</b><span>{label(JUDGMENTS,state.judgment)}</span>{state.reason&&<p>{state.reason}</p>}</div>
          <button className="wt-button wt-primary" disabled={Object.keys(EVIDENCE_KEYS).some(key=>!state.evidence[key])||state.evidenceSaved} onClick={()=>dispatch({type:'saveEvidence'})}>{state.evidenceSaved?'证据已核对':'核对这四组证据'}</button>
          {state.evidenceSaved&&<div className="fl-decision-feedback" role="status"><b>{evidence} / 4 组分类一致</b><p>图下已给出逐项解释。成交量提供不同于收盘价的活动信息；OI 没有收录，不能补成“资金入场”。</p><Continue order={24} onNavigate={onNavigate}>写下确认与失效</Continue></div>}
        </>}
        {order===24&&<>
          <TaskTitle icon="order">什么会让你改变看法？</TaskTitle><p>无论你倾向哪边，先为“继续走强”写一组可被推翻的条件。规则从下一根完整日线开始核对。</p>
          <Choices title="走强确认条件" value={state.confirmation} disabled={state.locked} options={confirmationOptions(refs)} onChange={value=>dispatch({type:'confirmation',value})}/>
          <Choices title="停止沿用走强假设" value={state.invalidation} disabled={state.locked} options={invalidationOptions(refs)} onChange={value=>dispatch({type:'invalidation',value})}/>
          <p className="fl-decision-rule">只看 UTC 日线收盘，盘中穿越不算确认。边界固定在现在，回放中不随新指标移动；失效后不自动恢复原假设。</p>
          {!state.locked?<button className="wt-button wt-primary" onClick={()=>dispatch({type:'lock'})}>锁定条件，准备回放</button>:<div className="fl-decision-feedback" role="status"><b>判断和条件已锁定</b><p>后面可以记录观点如何变化，原始条件会一直保留。</p><Continue order={25} onNavigate={onNavigate}>进入逐日回放</Continue></div>}
          <small>这是观察计划，不是成交指令。实际交易还需核对数量、止损执行、费用与强平距离。</small><a className="fl-link" href="/tools?view=risk">用风险工具核对数量<Arrow/></a>
        </>}
        {order===25&&<>
          <TaskTitle icon="market">先看变化，再决定下一步</TaskTitle>
          <PlanRecord refs={refs} state={state}/>
          <div className="fl-decision-replay" aria-live="polite"><b>{latest.date} · 已揭晓 {state.step} / {REPLAY_DAYS} 日</b><progress className="fl-progress" max={REPLAY_DAYS} value={state.step} aria-label="BTC 案例揭晓进度"/><p>{state.step===0?'条件已锁定。第一根未来日线仍然隐藏，点击后才会出现。':dailyReading(latest,refs,journal.at(-1))}</p></div>
          {[2,4].includes(state.step)&&<div className="fl-decision-checkpoint"><b>暂停一下：只根据已揭晓的行情</b><p>{state.step===2?'连续两日小幅收涨，等于走强已确认了吗？先对照你写的收盘条件。':'价格已明显变化。你的失效条件是否成立？别等新交叉替你回答。'}</p><Choices title={`第 ${state.step} 日的新判断`} options={REVISIONS} value={state.checkpoints[state.step]||''} disabled={Boolean(state.checkpoints[state.step])} onChange={value=>dispatch({type:'checkpoint',value})}/>{state.checkpoints[state.step]&&<small>已留下这次判断；原始条件不变。</small>}</div>}
          {state.step<REPLAY_DAYS?<button className="wt-button wt-primary" disabled={[2,4].includes(state.step)&&!state.checkpoints[state.step]} onClick={()=>dispatch({type:'advance'})}>揭开下一日<Arrow/></button>:<Continue order={26} onNavigate={onNavigate}>对照我的判断复盘</Continue>}
          <small>逐日展示真实 OHLCV。这里不模拟成交，也不将价格变化计作账户盈亏。</small>
        </>}
        {order===26&&<>
          <TaskTitle icon="review">最后一个问题，先由你解释</TaskTitle><p>你已经看到了后续走势。回到最初那根金叉，下面哪种解释站得住？</p>
          <Choices title="我的复盘解释" options={[
            ['prediction','后来回落，说明当时的金叉计算错了'],
            ['lag','金叉描述已发生的价格变化；失效条件可能比下一次交叉更早出现'],
            ['cause','后来出现死叉，所以可以确定是指标导致了下跌'],
          ]} value={state.review} disabled={state.reviewed} onChange={value=>dispatch({type:'review',value})}/>
          <button className="wt-button wt-primary" disabled={!state.review||state.reviewed} onClick={()=>dispatch({type:'saveReview'})}>{state.reviewed?'已展开案例解析':'核对解释，展开复盘'}</button>
          {state.reviewed&&<div className="fl-decision-feedback" role="status"><b>{state.review==='lag'?'你抓住了关键':'先区分“描述”与“预测”'}</b><p>8 月 23 日上穿和 8 月 29 日下穿都是真实计算结果。它们并未给后续走势作保证，也不能单凭 K 线解释下跌的市场原因。</p><b>本案例 5 步已完成 · 下方对照你的记录</b></div>}
        </>}
      </aside>}
    </DecisionWorkspace>
    {order===26&&!required&&state.reviewed&&<Debrief refs={refs} state={state} journal={journal}/>}
    <details className="fl-history-method"><summary>真实数据、参考线与案例口径</summary>
      <p>Binance USDⓈ-M BTCUSDT 永续成交价日线，UTC 00:00–23:59:59.999。EMA10/20 从完整历史预热后截取；布林带为 20 日收盘均值 ± 2 倍总体标准差；量比为当日成交量 ÷ 不含当日的前 20 日均量。</p>
      <p>前低观察区固定取 7 月 18、19、25 日低点；前高区域取 7 月 21、22、27 日高点。斐波那契固定取 7 月 29 日高点至 8 月 5 日低点，比例线仅作位置参考，不自动构成支撑或买卖信号。所有锚点在判断日前已发生；属于教学选例，不是自动识别或代表性回测。</p>
      <p>本案例练习如何核对判断，不评判谁“猜中方向”。后续价格只在对应步骤揭晓；同根日线不包含高低点先后、实际成交、OI 或清算原因。</p>
      <a href={history.sourceUrl} target="_blank" rel="noreferrer">Binance 数据说明<Arrow external/></a><a href={history.archives.find(item=>item.url.includes('2024-08.zip'))?.url} target="_blank" rel="noreferrer">2024 年 8 月原始档案<Arrow external/></a>
      <a href="https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/ema" target="_blank" rel="noreferrer">EMA 原理<Arrow external/></a><a href="https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/bollinger-bands" target="_blank" rel="noreferrer">布林带原理<Arrow external/></a>
    </details>
  </section>;
}

const confirmationOptions=refs=>[['close',`一日收盘 > ${price(refs.initial.high)}（8/23 高点）`],['hold',`连续两日收盘 > ${price(refs.support.high)}（前低区上沿）`]];
const invalidationOptions=refs=>[['zone',`收盘 < ${price(refs.support.low)}（前低区下沿）`],['low',`收盘 < ${price(refs.initial.low)}（8/23 低点）`]];

function CaseChart({points,refs,overlay,setOverlay}) {
  const latest=points.at(-1),[cursor,setCursor]=useState(null),[ema,setEma]=useState(true),[bands,setBands]=useState(true);
  const selected=(cursor?.through===latest.date&&points.find(row=>row.date===cursor.date))||latest;
  const select=date=>setCursor({date,through:latest.date});
  const region=overlay==='fib'?{type:'fib',...refs.swing,ratio:.618}:['support','resistance'].includes(overlay)?{type:'zone',...refs[overlay]}:null;
  return <div className="fl-decision-chart">
    <div className="fl-history-toolbar"><div className="fl-history-price"><time>{selected.date}</time><b>{price(selected.close)} <small>USDT</small></b></div><div className="fl-history-toggles"><button aria-pressed={ema} onClick={()=>setEma(v=>!v)}><i className="fl-h-ema-key"/>EMA 10 / 20</button><button aria-pressed={bands} onClick={()=>setBands(v=>!v)}><i className="fl-h-band-key wt-tone-teal"/>布林带</button></div></div>
    <div className="fl-history-ohlc">{[['开',selected.open],['高',selected.high],['低',selected.low],['收',selected.close]].map(([title,value])=><span key={title}>{title} <b>{price(value)}</b></span>)}</div>
    <HistoricalCandleChart points={points} selectedDate={selected.date} anchorDate={selected.date} onSelect={select} ema={ema} bands={bands} overlay={region}/>
    <div className="fl-history-legend"><span className="fl-h-ema-key">蓝 · EMA10 {price(selected.ema10)}</span><span className="fl-h-slow-key wt-tone-purple">紫 · EMA20 {price(selected.ema20)}</span><span className="fl-h-band-key wt-tone-teal">青 · 布林 20, 2</span></div>
    <label className="fl-history-date"><span>回看已知日线</span><input type="range" min="0" max={points.length-1} value={points.indexOf(selected)} aria-label="BTC 连续案例已知日期" onChange={e=>select(points[Number(e.target.value)].date)}/><time>{selected.date}</time></label>
    <label className="fl-decision-overlay">图上叠加<select className="wt-input" aria-label="案例参考线" value={overlay} onChange={e=>setOverlay(e.target.value)}><option value="support">前低观察区</option><option value="resistance">前高压力观察区</option><option value="fib">7/29 → 8/5 斐波那契</option><option value="none">仅看均线与布林带</option></select></label>
  </div>;
}

function EvidenceFacts({refs,state,dispatch,classify,onOverlay}) {
  const {initial,support,resistance,swing}=refs,fib=swing.levels.find(item=>item.ratio===.618).value;
  const rows=[
    {id:'trend',icon:'market',tone:'blue',title:'趋势与波动',fact:`EMA10 ${price(initial.ema10)} > EMA20 ${price(initial.ema20)}；收盘 ${price(initial.close)} > 上轨 ${price(initial.bb.upper)}。`,meaning:'短均线刚上穿长均线，收盘位于上轨外。两项都基于价格，不能当作独立胜率证据。'},
    {id:'volume',icon:'fund',tone:'teal',title:'成交活跃度',fact:`当日成交量是此前 20 日均量的 ${initial.volumeRatio.toFixed(2)} 倍。`,meaning:'成交比近期均值活跃，但每一笔成交都有买卖双方，不能据此判断净流入或杠杆增减。'},
    {id:'levels',icon:'order',tone:'purple',title:'价格所在位置',fact:`收盘高于前低区 ${price(support.low)}–${price(support.high)} 及 61.8% 参考线 ${price(fib)}；仍低于前高区 ${price(resistance.low)}–${price(resistance.high)}。`,meaning:'支撑压力与回撤线回答“在哪里”。换锚点会改变参考价，不代表在这里一定反转。'},
    {id:'oi',icon:'review',tone:'purple',title:'还缺什么',fact:'这个历史档案没有 OI、资金费率和清算记录。',meaning:'缺失就保留未知。不能把放量自动解释为多头加仓，也不能推断后面是否发生强平。'},
  ];
  return <div className="fl-decision-evidence" aria-label="8 月 23 日证据板">{rows.map(row=><section key={row.id} className={`wt-tone-${row.tone}`}><h4><CourseIcon name={row.icon}/>{row.title}</h4><p>{row.fact}</p>
    {classify&&<label>这组信息属于<select className="wt-input" aria-label={`${row.title}分类`} value={state.evidence[row.id]||''} disabled={state.locked} onChange={e=>dispatch({type:'evidence',key:row.id,value:e.target.value})}><option value="">选择一个分类</option>{EVIDENCE_OPTIONS.map(([id,text])=><option value={id} key={id}>{text}</option>)}</select></label>}
    {classify&&state.evidenceSaved?<div className="fl-decision-evidence-answer"><b>{state.evidence[row.id]===EVIDENCE_KEYS[row.id]?'分类一致':'应归为'+label(EVIDENCE_OPTIONS,EVIDENCE_KEYS[row.id])}</b><p>{row.meaning}</p></div>:!classify&&<details><summary>这是什么意思？</summary><p>{row.meaning}</p></details>}
    {row.id==='levels'&&<button className="wt-text-button" onClick={()=>onOverlay('fib')}>在图上看回撤线<Arrow/></button>}
  </section>)}</div>;
}
function PlanRecord({refs,state}) {
  return <div className="fl-decision-record"><b>已锁定的原始记录</b><dl><div><dt>判断</dt><dd>{label(JUDGMENTS,state.judgment)}</dd></div><div><dt>确认</dt><dd>{label(confirmationOptions(refs),state.confirmation)}</dd></div><div><dt>失效</dt><dd>{label(invalidationOptions(refs),state.invalidation)}</dd></div></dl></div>;
}
function dailyReading(row,refs,status) {
  const close=row.close>refs.initial.high?'高于':row.close===refs.initial.high?'等于':'低于';
  return `收盘 ${price(row.close)}，${close}起点高点 ${price(refs.initial.high)}；EMA10 ${row.ema10>row.ema20?'仍高于':'已低于'} EMA20。${status.event}。`;
}
function DailyJournal({journal,refs,state}) {
  return <div className="fl-decision-journal"><h4><CourseIcon name="review"/>逐日核对 · 按你锁定的规则</h4><div className="fl-decision-table"><table><thead><tr><th>UTC 日期</th><th>收盘 / USDT</th><th>前 20 日量比</th><th>规则结果</th></tr></thead><tbody>{journal.map(row=><tr key={row.date}><td>{row.date.slice(5)}</td><td>{price(row.close)}</td><td>{row.volumeRatio.toFixed(2)}×</td><td>{row.event}</td></tr>)}</tbody></table></div><p>确认线：{state.confirmation==='close'?price(refs.initial.high):price(refs.support.high)}；失效线：{price(state.invalidation==='zone'?refs.support.low:refs.initial.low)}。失效优先，不把盘中触及算成收盘确认。</p></div>;
}
function Debrief({refs,state,journal}) {
  const confirmation=journal.find(row=>row.event==='确认条件成立'),failure=journal.find(row=>row.event==='失效条件成立');
  const lostZone=journal.find(row=>row.close<refs.support.low),lostFib=journal.find(row=>row.close<refs.swing.levels.find(level=>level.ratio===.618).value),death=journal.find(row=>row.cross==='death');
  const intraday=journal.find(row=>row.high>refs.initial.high&&row.close<=refs.initial.high),inside=journal.find(row=>row.close<row.bb.upper&&row.close>row.bb.lower);
  return <section className="fl-decision-debrief" aria-label="BTC 案例复盘解析">
    <TaskTitle icon="review">把你的判断，放回真实时间线</TaskTitle>
    <div className="fl-decision-review-grid"><PlanRecord refs={refs} state={state}/><div className="fl-decision-record"><b>之后你怎样修正</b>{[2,4].map(step=><p key={step}>{journal[step-1].date}：{label(REVISIONS,state.checkpoints[step])}</p>)}{state.reason&&<p>最初依据：{state.reason}</p>}</div></div>
    <div className="fl-decision-findings">
      <div><span>01</span><div><h4>先问规则有没有成立</h4><p>{confirmation?`${confirmation.date}，你选择的连续收盘条件成立。但这只是当时满足了条件，不是持续上涨保证。`:`你选择的“收盘越过起点高点”在这段回放内始终没有成立。${intraday.date} 盘中最高 ${price(intraday.high)}，收盘 ${price(intraday.close)}；触及和收盘确认是两回事。`}{failure&&` ${failure.date} 收盘 ${price(failure.close)}，达到你预设的失效条件。`}</p></div></div>
      <div><span>02</span><div><h4>价格位置变化，比交叉更早</h4><p>{lostZone.date} 收盘跌回前低观察区下方；{lostFib.date} 又低于固定波段的 61.8% 参考价。{death.date} 才出现 EMA10/20 死叉。均线平滑了价格，也会滞后；等所有指标都同意，和按既定边界处理，是不同的规则。</p></div></div>
      <div><span>03</span><div><h4>布林带与量能，各自回答什么</h4><p>{inside.date} 收盘 {price(inside.close)}，已经回到当日上轨 {price(inside.bb.upper)} 内。上轨随均价与波动变化；越轨不保证延续，回到轨内也不自动等于反转。它和 EMA 都基于价格，不能叠加成胜率。</p><p>8 月 27 日量比约 {journal.find(row=>row.date==='2024-08-27').volumeRatio.toFixed(2)} 倍，只能支持“成交较活跃”的观察；缺少 OI 和清算数据，不能补成资金流向或下跌原因。</p></div></div>
      <div><span>04</span><div><h4>复盘的是判断过程</h4><p>倾向上涨、区间或暂不判断，都要有可核对的依据。关键是有没有保留冲突、按原口径承认失效；事后猜对一次方向，不能证明方法有稳定胜率。本案例没有假设成交，因此不计算“本来可以赚多少”。</p></div></div>
    </div>
    <div className="fl-decision-transfer"><CourseIcon name="check"/><p>下次看盘，依次留下：<b>当时事实 → 我的假设 → 确认条件 → 失效边界 → 新事实与修正</b>。需要执行时，再把风险预算、数量与费用补齐。</p></div>
  </section>;
}
