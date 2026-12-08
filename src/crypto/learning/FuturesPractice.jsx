import { useState } from 'react';
import AdvancedPractice from './AdvancedPractice.jsx';
import { exampleExposure, exampleCosts } from './learning-model.js';

const amount=value=>value.toLocaleString('zh-CN',{maximumFractionDigits:2});
function Choices({label,items,value,onChange}) {
  return <div className="wt-tabs" role="group" aria-label={label}>{items.map(([id,title])=><button key={id} aria-pressed={value===id} onClick={()=>onChange(id)}>{title}</button>)}</div>;
}

export default function FuturesPractice({lesson}) {
  const kind=lesson.interaction.kind;
  return <section className="fl-practice" aria-label="互动示例"><div className="fl-practice-label"><b>动手理解</b><span>教学示例</span></div>{lesson.tryThis&&<p className="fl-try-this">{lesson.tryThis}</p>}{
    kind==='spot-perpetual-comparison'?<SpotComparison/>:
    ['direction-scenario','notional-margin-breakdown','leverage-simulator'].includes(kind)?<Exposure kind={kind}/>:
    kind==='margin-mode-comparison'?<MarginModes/>:
    kind==='liquidation-boundary'?<LiquidationBoundary/>:
    kind==='cost-ledger'?<CostLedger/>:
    ['order-type-matcher','price-role-matcher'].includes(kind)?<DecisionExample kind={kind}/>:
    kind==='risk-budget'?<RiskBudget/>:
    kind==='risk-reward-plan'?<Reward/>:
    <AdvancedPractice kind={kind}/>
  }</section>;
}

function SpotComparison() {
  const [active,setActive]=useState('spot');
  const rows=active==='spot'?[['持有什么','账户中的现货资产余额'],['价格变化','现货资产的市场价值随之变化'],['额外机制','普通现货不涉及永续资金费率']]:[['持有什么','围绕价格变化结算的衍生品仓位'],['价格变化','按多空方向及名义仓位结算盈亏'],['额外机制','涉及保证金、资金费率与强平机制']];
  return <><Choices label="比较交易方式" items={[["spot","普通现货"],["perpetual","永续合约"]]} value={active} onChange={setActive}/><div className="fl-comparison" aria-live="polite">{rows.map(([title,body])=><div key={title}><span>{title}</span><strong>{body}</strong></div>)}</div><p className="fl-caption">切换交易方式，看看持有关系与风险机制如何变化。</p></>;
}

function Exposure({kind}) {
  const [leverage,setLeverage]=useState(5),[change,setChange]=useState(-2),[short,setShort]=useState(false),[basis,setBasis]=useState('notional');
  const result=exampleExposure(leverage,change*(short?-1:1),basis),baseline=exampleExposure(5,change*(short?-1:1),basis);
  const compare=kind==='leverage-simulator',direction=kind==='direction-scenario';
  return <><div className="fl-controls">{compare&&<Choices label="固定条件" items={[["notional","固定仓位 1,000"],["margin","固定保证金 200"]]} value={basis} onChange={setBasis}/>}<Choices label="仓位方向" items={[[false,'做多'],[true,'做空']]} value={short} onChange={setShort}/><Choices label="价格变化" items={[[-2,'下跌 2%'],[2,'上涨 2%']]} value={change} onChange={setChange}/></div>{!direction&&<label className="fl-range">杠杆 <b>{leverage}×</b><input aria-label="教学杠杆倍数" type="range" min="1" max="10" value={leverage} onChange={e=>setLeverage(Number(e.target.value))}/></label>}
    {compare?<div className="fl-scenario-compare" aria-live="polite"><div><span>对照 · 5 倍</span><b>仓位 {amount(baseline.notional)}</b><p>保证金 {amount(baseline.margin)} · 价格盈亏 {amount(baseline.pnl)}</p></div><div><span>调整后 · {leverage} 倍</span><b>仓位 {amount(result.notional)}</b><p>保证金 {amount(result.margin)} · 价格盈亏 <strong>{amount(result.pnl)}</strong></p></div></div>:<div className="fl-metrics" aria-live="polite"><div><span>固定入场名义金额</span><b>1,000 USDT</b></div><div><span>{direction?'假设价格变化':'所需初始保证金'}</span><b>{direction?`100 → ${100+change}`:amount(result.margin)}</b></div><div><span>{short?'空仓':'多仓'}价格盈亏</span><b className={result.pnl<0?'fl-negative':'fl-positive'}>{result.pnl>0?'+':''}{amount(result.pnl)} USDT</b></div></div>}
    <p className="fl-insight" aria-live="polite">{direction?`1,000 × ${Math.abs(change)}% = 20。${short?'做空时，价格下跌对应盈利，上涨对应亏损。':'做多时，价格上涨对应盈利，下跌对应亏损。'}`:basis==='notional'?`仓位保持 1,000，价格盈亏仍为 ${amount(result.pnl)}；杠杆改变了所需初始保证金。`:`保证金保持 200，仓位随倍数变为 ${amount(result.notional)}；同样的涨跌幅对应 ${amount(result.pnl)} 的价格盈亏。`}</p>
    <p className="fl-caption">统一按 USDT 计的线性合约示例。未计费用、资金费与强平，不代表实际可持有到该结果。</p></>;
}

function MarginModes() {
  const [mode,setMode]=useState('isolated'),[loss,setLoss]=useState(120);
  const pool=mode==='isolated'?200:1000;
  return <><Choices label="保证金模式" items={[["isolated","逐仓 · 单独分配"],["cross","全仓 · 共享权益"]]} value={mode} onChange={setMode}/><label className="fl-range">假设浮亏 <b>{loss} USDT</b><input aria-label="教学浮亏金额" type="range" min="0" max="180" step="10" value={loss} onChange={e=>setLoss(Number(e.target.value))}/></label><div className="fl-metrics" aria-live="polite"><div><span>纳入示例的起始保证金</span><b>{amount(pool)}</b></div><div><span>减去浮亏后的权益</span><b>{amount(pool-loss)}</b></div><div><span>{mode==='isolated'?'其余账户余额（不自动追加）':'其中包含的其他可共享余额'}</span><b>800</b></div></div><p className="fl-insight">{mode==='isolated'?'不自动追加时，先观察这笔仓位的 200。其余 800 不自动加入这笔逐仓仓位。':'同样亏损 '+loss+'，只是支持仓位的资金范围扩大了；其他仓位也可能消耗共享权益。'}</p><p className="fl-caption">USDT 教学账户：总计 1,000，单笔分配 200。忽略其他仓位、抵押折扣、费用与维持要求，不据此计算真实强平价。</p></>;
}

function LiquidationBoundary() {
  const [loss,setLoss]=useState(140),[maintenance,setMaintenance]=useState(50);
  const equity=200-loss,buffer=equity-maintenance;
  return <><label className="fl-range">按标记价计的假设浮亏 <b>{loss}</b><input aria-label="边界示例浮亏" type="range" min="0" max="200" step="10" value={loss} onChange={e=>setLoss(Number(e.target.value))}/></label><Choices label="示例维持要求" items={[[50,'维持要求 50'],[80,'维持要求 80']]} value={maintenance} onChange={setMaintenance}/><div className="fl-metrics" aria-live="polite"><div><span>剩余权益 · 200 − {loss}</span><b>{equity}</b></div><div><span>示例维持要求</span><b>{maintenance}</b></div><div><span>权益 − 维持要求</span><b className={buffer<=0?'fl-negative':''}>{buffer>0?'+':''}{buffer}</b></div></div><div className="fl-buffer" role="img" aria-label={`剩余权益 ${equity}，示例维持要求 ${maintenance}`}><span style={{width:`${equity/2}%`}}/><i style={{left:`${maintenance/2}%`}}/></div><p className="fl-insight" aria-live="polite">{buffer>0?`还高于示例维持要求 ${buffer}。观察浮亏或维持要求变化，缓冲如何缩小。`:buffer===0?'权益恰好等于示例维持要求，缓冲为零。':'权益已低于示例维持要求。剩余金额为正，也可能不满足维持条件。'}</p><p className="fl-caption">单位 USDT；维持要求为教学假设。色条表示剩余权益，竖线表示维持要求；真实触发规则、费用与风险档位以平台为准。</p></>;
}

function CostLedger() {
  const [rate,setRate]=useState(0.01),[settlements,setSettlements]=useState(1),[short,setShort]=useState(false);
  const result=exampleCosts({rate,settlements,short});
  return <><div className="fl-controls"><Choices label="费用示例方向" items={[[false,'多仓'],[true,'空仓']]} value={short} onChange={setShort}/><Choices label="每次资金费率" items={[[0.01,'资金费率 +0.01%'],[-0.01,'资金费率 −0.01%']]} value={rate} onChange={setRate}/></div><label className="fl-range">经过结算次数 <b>{settlements} 次</b><input aria-label="资金费结算次数" type="range" min="0" max="6" value={settlements} onChange={e=>setSettlements(Number(e.target.value))}/></label><dl className="fl-ledger" aria-live="polite">{[['假设价格毛盈亏','+6.000'],['开仓费（1,000 × 0.05%）',`−${result.entryFee.toFixed(3)}`],[`平仓费（${short?'994':'1,006'} × 0.05%）`,`−${result.exitFee.toFixed(3)}`],['假设成交滑点成本','−2.000'],[`资金费 · ${result.funding<0?'收取':'支付'}`,`${result.funding<0?'+':'−'}${Math.abs(result.funding).toFixed(3)}`],['计入以上项目后的净结果',result.net.toFixed(3)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="fl-caption">单位 USDT。毛盈亏按参考成交价计算，再单列滑点；真实成交盈亏若已含滑点不可重复扣除。手续费是教学假设，各次资金结算价值假定均为 1,000，真实费率与周期随合约变化。</p></>;
}

function DecisionExample({kind}) {
  const [active,setActive]=useState(0);
  const rows=kind==='order-type-matcher'?[
    ['优先成交','市价单','按可成交的对手报价执行','最终均价可能不同于你看到的最新价；深度不足时可能滑点。'],
    ['控制买入价格','限价买单','限定可接受的最高买入价','教学例：限价 100，卖方报价 101，此刻不能成交；触价后仍受排队和数量影响。'],
    ['到条件才行动','条件单','先检查触发条件，再按设置提交订单','触发不等于成交。还要看触发价格类型、提交的是市价还是限价、是否仅减仓。']
  ]:[
    ['最新价','最近一笔成交的价格','用途：观察实际成交','某笔成交不代表你的整笔订单都能以这个价格成交。'],
    ['指数价','来自指定现货市场的参考价格','用途：提供外部价格参考','成分、权重与异常处理由合约规则定义，不能把它当成可成交报价。'],
    ['标记价','平台按规则计算的参考价格','用途：常用于未实现盈亏和风险评估','最新价与标记价可能不同。止损触发口径和强平口径要分别核对。']
  ];
  return <><Choices label={kind==='order-type-matcher'?'下单意图':'价格口径'} items={rows.map((r,i)=>[i,r[0]])} value={active} onChange={setActive}/><div className="fl-concept" aria-live="polite"><b>{rows[active][1]}</b><p>{rows[active][2]}</p><p className="fl-insight">{rows[active][3]}</p></div></>;
}

function RiskBudget() {
  const [distance,setDistance]=useState(5),[budget,setBudget]=useState(20);
  return <><Choices label="假设风险预算" items={[[20,'预算 20'],[50,'预算 50'],[100,'预算 100']]} value={budget} onChange={setBudget}/><label className="fl-range">每单位止损距离 <b>{distance} USDT</b><input aria-label="教学止损距离" type="range" min="1" max="20" value={distance} onChange={e=>setDistance(Number(e.target.value))}/></label><div className="fl-metrics" aria-live="polite"><div><span>预算 ÷ 止损距离</span><b>{amount(budget/distance)} 单位</b></div><div><span>入场 100 时的名义金额</span><b>{amount(budget/distance*100)}</b></div><div><span>计划价格风险</span><b>{budget} USDT</b></div></div><p className="fl-insight">{budget} ÷ {distance} = {amount(budget/distance)}。在相同预算下，止损距离扩大，允许数量减少。</p><p className="fl-caption">以每单位乘数为 1 的线性合约教学。费用、滑点和跳空可能使实际损失超出预算；真实下单还需核对乘数、最小数量和保证金要求。</p></>;
}

function Reward() {
  const [target,setTarget]=useState(110),[stop,setStop]=useState(95);
  return <><label className="fl-range">假设目标价 <b>{target}</b><input aria-label="教学目标价格" type="range" min="101" max="120" value={target} onChange={e=>setTarget(Number(e.target.value))}/></label><label className="fl-range">假设止损价 <b>{stop}</b><input aria-label="教学止损价格" type="range" min="80" max="99" value={stop} onChange={e=>setStop(Number(e.target.value))}/></label><div className="fl-metrics" aria-live="polite"><div><span>入场 100 → 目标 {target}</span><b>收益距离 {target-100}</b></div><div><span>入场 100 → 止损 {stop}</span><b>风险距离 {100-stop}</b></div><div><span>潜在收益 ÷ 预设风险</span><b>{amount((target-100)/(100-stop))} : 1</b></div></div><p className="fl-insight">目标拉远会增大比例，止损拉远会减小比例。两个位置都需要价格依据，比例本身不给出胜率。</p><p className="fl-caption">线性合约多头教学，数量相同、未计费用。普通止损不是成交价保证，也不保证先于强平成交。</p></>;
}

