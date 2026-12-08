import {useState} from 'react';
import {replayOutcome,teachingPlan} from './advanced-learning-model.js';
import {LabChart,LabChoices,LabMetrics,LabNote,LabRange} from './LearningLabUI.jsx';
const f=n=>Number(n.toFixed(2));

export function RegimeLab() {
  const [scene,setScene]=useState(0),[answer,setAnswer]=useState(null);
  const scenes=[{prices:[100,103,101,105,103,107],answer:'trend',reason:'已知高点 103 → 105 → 107、低点 100 → 101 → 103 都在抬高；这是当前结构的描述。'},{prices:[100,104,100,104,101,103],answer:'range',reason:'价格反复在 100–104 一带往返，还没有形成持续抬高的高低点。'},{prices:[100,104,100,104,102,106],answer:'breakout',reason:'最后一个已知收盘高于先前 104，但后续是否维持还没有数据。突破观察不等于已经证明趋势延续。'}];
  const current=scenes[scene];
  return <><LabChoices label="结构判断情景" items={[[0,'图 A'],[1,'图 B'],[2,'图 C']]} value={scene} onChange={v=>{setScene(v);setAnswer(null);}}/><LabChart series={[{label:'已知收盘序列',values:current.prices}]} band={scene===0?undefined:{low:100,high:104}} label="先描述看得到的结构，再选择一种表述"/><LabChoices label="你的结构判断" items={[["trend","高低点抬高"],["range","区间往返"],["breakout","突破后待观察"]]} value={answer} onChange={setAnswer}/><LabNote>{answer?`${answer===current.answer?'这与当前事实一致。':'再对照高低点与区域。'}${current.reason}`:'先比较高点、低点与末次收盘。选择描述后，再核对依据。'}</LabNote><p className="fl-caption">教学价格点不代表真实历史；这里不给出下一步走势，也没有把图形分类转换成下单信号。</p></>;
}

export function EvidenceLab() {
  const [selected,setSelected]=useState([0,1]);
  const facts=[['价格高于 EMA 3','price','价格类事实；近期位置偏上。'],['EMA 3 高于 EMA 9','price','仍来自同一组收盘价格，与上一条并不完全独立。'],['成交量低于前四期均量','volume','参与活跃度没有同步增强，保留这个冲突。'],['OI 数据缺失','unknown','缺失不是支持，也不是反对；需要补数据。']];
  const groups=new Set(selected.map(i=>facts[i][1]).filter(v=>v!=='unknown'));
  return <><div className="fl-lab-checklist">{facts.map(([title,,note],i)=><label key={title}><input type="checkbox" checked={selected.includes(i)} onChange={()=>setSelected(previous=>previous.includes(i)?previous.filter(v=>v!==i):[...previous,i])}/><span><b>{title}</b><small>{note}</small></span></label>)}</div><LabMetrics items={[["已纳入的观察",`${selected.length} 项`],["有数据的维度",`${groups.size} 类`],["已保留的冲突",selected.includes(2)?'成交量偏弱':'尚未纳入']]}/><LabNote>{selected.length===0?'先选择要放进判断的事实。':`不要把 ${selected.length} 项观察当作 ${selected.length} 票。${selected.includes(0)&&selected.includes(1)?'两个均线条件都来自价格，不能当作两个完全独立的证据。':''}${selected.includes(2)?'量能偏弱需要保留；结论应写“价格偏强，但量能尚未配合”。':''}${selected.includes(3)?' OI 留空，等待核对。':''}`}</LabNote><p className="fl-caption">这是一块证据整理板，不计算胜率或综合评分。缺失数据与冲突信息都要留在判断里。</p></>;
}

export function TriggerLab() {
  const [step,setStep]=useState(0),[rule,setRule]=useState('close');
  const steps=[{price:105,close:null,title:'盘中越过 104'},{price:103,close:103,title:'这一根收在 103'},{price:105,close:105,title:'下一根收在 105'},{price:99,close:99,title:'之后收在 99'}];
  const current=steps[step];
  const status=step===3?'原假设失效':rule==='touch'?step===1?'触及条件曾成立，但收盘已回区间内':'触及条件已出现':current.close===null?'触发关注，等待收盘':current.close>104?'满足预先选定的收盘确认':'本根未满足收盘确认';
  return <><LabChoices label="预先选择确认规则" items={[["close","收盘高于 104"],["touch","盘中触及 104"]]} value={rule} onChange={setRule}/><div className="fl-lab-timeline">{steps.map((item,i)=><button key={item.title} aria-pressed={step===i} onClick={()=>setStep(i)}><span>0{i+1}</span>{item.title}</button>)}</div><LabChart series={[{label:'已揭示的价格',values:steps.slice(0,step+1).map(item=>item.price)}]} levels={[{label:'触发观察',value:104},{label:'收盘失效边界',value:100,tone:'teal'}]} label="触发、确认、失效：按预先定义的条件核对"/><LabNote>{status}。{step===3?'失效出现后，不能临时把失效线向下搬，继续声称原条件仍成立。':rule==='touch'?'触及会更早满足，但也更容易包含短暂越界。条件成立不是成交指令。':'将盘中变化与已收盘结果分开。确认规则要先确定，不能看到结果后再更换口径。'}</LabNote><p className="fl-caption">教学观察规则：区域上沿 104，下沿 100；用“收盘低于 100”作为这份观察假设的失效条件，不等同于真实止损订单。</p></>;
}

const replays=[
 [{open:100,high:102,low:99,close:101},{open:101,high:104,low:100,close:103},{open:103,high:108,low:102,close:107},{open:107,high:111,low:105,close:109}],
 [{open:100,high:102,low:99,close:101},{open:101,high:102,low:99,close:100},{open:94,high:96,low:92,close:95},{open:95,high:99,low:94,close:98}],
 [{open:100,high:102,low:99,close:101},{open:101,high:111,low:94,close:103},{open:103,high:105,low:100,close:104}]
];
export function ReplayLab() {
  const [stop,setStop]=useState(95),[target,setTarget]=useState(110),[budget,setBudget]=useState(20),[scenario,setScenario]=useState(0),[step,setStep]=useState(0),[locked,setLocked]=useState(false);
  const plan={entry:100,stop,target,budget},numbers=teachingPlan(plan),bars=replays[scenario].slice(0,step),result=replayOutcome(bars,plan);
  const finished=result.status!=='open'||step===replays[scenario].length;
  const messages={open:step===0?'先锁定参数，再逐根揭示。未展示的价格不用于当前判断。':result.status==='open'?`尚未触及两个退出位置。按当前收盘计的示例浮动盈亏为 ${f(result.pnl)} USDT。`:'',target:`首次触及目标；按目标价 ${result.price} 简化计算的价格盈亏为 ${f(result.pnl||0)} USDT。`,stop:`首次触及止损；按止损价简化计算的价格盈亏为 ${f(result.pnl||0)} USDT。`,'gap-stop':`下一根开在 ${result.price}，越过止损 ${stop}。按开盘价演示的价格盈亏为 ${f(result.pnl||0)} USDT，可能超出预设 ${budget} 的预算。`,ambiguous:'同一根 K 线同时触及止损与目标。OHLC 没有先后顺序，结果无法确定；需要更细粒度数据，不能默认先止盈。'};
  return <><fieldset className="fl-lab-plan" disabled={locked}><legend>模拟多头 · 入场价固定 100</legend><LabChoices label="教学回放情景" items={[[0,'情景 A'],[1,'情景 B'],[2,'情景 C']]} value={scenario} onChange={setScenario}/><LabRange label="计划止损价" min={90} max={98} value={stop} onChange={setStop}/><LabRange label="计划目标价" min={104} max={112} value={target} onChange={setTarget}/><LabChoices label="计划价格风险预算" items={[[20,'20 USDT'],[50,'50 USDT']]} value={budget} onChange={setBudget}/></fieldset><LabMetrics items={[["预算反推数量",f(numbers.quantity)],["名义金额",f(numbers.notional)],["收益距离 / 风险距离",`${f(numbers.rewardRisk)} : 1`]]}/>
    <LabChart bars={bars} levels={[{label:'入场',value:100,tone:'blue'},{label:'止损',value:stop,tone:'purple'},{label:'目标',value:target,tone:'teal'}]} label={step===0?'尚未揭示后续 K 线':`只显示已揭示的 ${step} 根教学 K 线`}/>
    {bars.length>0&&<p className="fl-caption">本根：开 {bars.at(-1).open} · 高 {bars.at(-1).high} · 低 {bars.at(-1).low} · 收 {bars.at(-1).close}</p>}
    <div className="fl-lab-actions">{!locked?<button className="wt-button wt-primary" onClick={()=>setLocked(true)}>锁定计划，开始回放</button>:<button className="wt-button wt-primary" disabled={finished} onClick={()=>setStep(v=>v+1)}>揭示下一根 · {step} / {replays[scenario].length}</button>}<button className="wt-button" disabled={!locked&&step===0} onClick={()=>{setLocked(false);setStep(0);}}>重置并重新计划</button></div>
    <LabNote>{messages[result.status]}{finished&&result.status==='open'?' 这段样本已结束；尚未退出的仓位不能算成一笔已实现收益。':''}</LabNote><p className="fl-caption">人工构造的教学路径，非历史回测。忽略手续费、资金费与订单深度；同根触及先后不确定时不计盈亏。单次结果不证明策略表现，也不连接任何交易账户。</p></>;
}

export function GraduationLab() {
  const [caseId,setCaseId]=useState(0),[picked,setPicked]=useState([]),[review,setReview]=useState(false);
  const issues=[['distance','止损与数量不匹配'],['missing','缺少费用与成交假设'],['probability','把回报比当成胜率'],['ready','关键假设已写明，仍需真实规则核对']];
  const cases=[{text:'入场 100，止损 90，数量 4，声称风险预算 20；目标 120，声称“回报比 2:1，所以胜率约 67%”；未提费用或滑点。',required:['distance','missing','probability'],reason:'4 × (100 − 90) = 40，已经超过 20 的预算；2:1 只比较价格距离，不给出胜率；费用与成交假设也缺失。'}, {text:'假设多头入场 100、止损 95、目标 110，价格风险预算 20，数量 4。明确未计手续费与资金费，滑点或跳空可能超预算；不根据 2:1 推算胜率，真实合约乘数和最小数量还需核对。',required:['ready'],reason:'4 × 5 = 20，算术与所写预算相符，也说明了费用和成交边界。这只是结构较完整的教学计划，不代表适合执行或具备盈利能力。'}];
  const current=cases[caseId],correct=picked.length===current.required.length&&current.required.every(id=>picked.includes(id));
  return <><LabChoices label="复核计划案例" items={[[0,'计划 A'],[1,'计划 B']]} value={caseId} onChange={v=>{setCaseId(v);setPicked([]);setReview(false);}}/><p className="fl-case-brief">{current.text}</p><div className="fl-lab-checklist">{issues.map(([id,label])=><label key={id}><input type="checkbox" checked={picked.includes(id)} onChange={()=>{setPicked(previous=>previous.includes(id)?previous.filter(v=>v!==id):[...previous,id]);setReview(false);}}/><span>{label}</span></label>)}</div><button className="wt-button wt-primary" disabled={!picked.length} onClick={()=>setReview(true)}>核对我的复核</button>{review&&<LabNote>{correct?'核对一致。':'还有需要重新核对的地方。'}{current.reason}</LabNote>}<p className="fl-caption">练习目标是能指出算术、证据与执行边界，完成课程不等于交易资质或盈利能力。</p></>;
}
