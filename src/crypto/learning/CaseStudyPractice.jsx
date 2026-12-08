import { useState } from 'react';
import CourseIcon from '../../learn/CourseIcon.jsx';
import { pricePosition, retracedPercent } from './case-study-model.js';
const number=value=>value.toLocaleString('en-US',{maximumFractionDigits:1});
const positionLabels={above:'区域上方',inside:'区域内',below:'区域下方'};

export function CaseStudyControls({topic,side,setSide,basis,setBasis,zone,swings,swing,setSwing,ratio,setRatio,selected}) {
  if(!['support','fibonacci','volume'].includes(topic))return null;
  return <section className="fl-case-practice" aria-label="历史案例操作">
    <h4><CourseIcon name="practice"/>{topic==='support'?'用真实高低点圈一个观察区':topic==='fibonacci'?'换一组真实锚点，看看参考价怎么变':'先把真实成交量放在同一把尺子上'}</h4>
    {topic==='support'?<>
      <div className="fl-case-fields"><label>观察区域<select value={side} onChange={e=>setSide(e.target.value)}><option value="support">前低：观察支撑</option><option value="resistance">前高：观察压力</option></select></label><label>取值方式<select value={basis} onChange={e=>setBasis(e.target.value)}><option value="wick">影线极值</option><option value="body">实体边缘（开 / 收盘）</option></select></label></div>
      {zone?<p>教学选区：{zone.samples.map(row=>`${row.date.slice(5)} · ${number(row.value)}`).join(' / ')} USDT。将这三个{side==='support'?'低位':'高位'}取值的最小值至最大值画为区域；从 {zone.from} 收盘后才具备完整依据。</p>:<p role="status">截至 {selected.date}，这组观察点还未全部出现，暂不画区。选择后面的已知日期，或逐日揭开再观察。</p>}
    </>:topic==='fibonacci'?<>
      <div className="fl-case-fields"><label>已知的起点 → 末点<select value={swing?.id||''} disabled={!swings.length} onChange={e=>setSwing(e.target.value)}>{!swings.length&&<option value="">当前日期尚无完整锚点</option>}{swings.map(item=><option key={item.id} value={item.id}>{item.start.slice(5)} {item.direction==='up'?'低':'高'} → {item.end.slice(5)} {item.direction==='up'?'高':'低'}</option>)}</select></label><label>强调的回撤比例<select value={ratio} onChange={e=>setRatio(Number(e.target.value))}>{[.236,.382,.5,.618].map(value=><option key={value} value={value}>{Number((value*100).toFixed(1))}%{value===.5?'（补充参考）':''}</option>)}</select></label></div>
      {swing?<p>起点 {number(swing.first)} → 末点 {number(swing.last)} USDT。本例按{ swing.direction==='up'?'上涨后的回吐':'下跌后的反弹回补'}计算；锚点是人工选取的真实日内极值，不宣称当时已确认转折。水平线仅从末点日期开始展示。</p>:<p role="status">截至 {selected.date} 尚无完整的这组锚点，不用后面的高低点补画现在的参考线。</p>}
    </>:<p>蓝色虚线固定为所选日期之前 20 日的平均成交量，不包含当天。改变观察日期，比较这根柱子与基准；不是盘中随时间调整的量比。</p>}
  </section>;
}

function EvidenceCheck({topic,selected,zone}) {
  const [answer,setAnswer]=useState(null);
  const result=pricePosition(selected,zone);
  const options=topic==='support'?Object.entries(positionLabels):[['activity','同一合约的成交活跃程度'],['oi','OI 增加了多少'],['liquidation','多头被清算了多少']];
  const correct=topic==='support'?result?.close:'activity';
  if(!correct)return null;
  return <div className="fl-case-check"><b>{topic==='support'?'只看所选日的收盘，价格落在哪里？':'只靠这份 OHLCV 数据，能核对哪一项？'}</b><div role="group" aria-label="案例观察练习">{options.map(([value,label])=><button type="button" key={value} aria-pressed={answer===value} onClick={()=>setAnswer(value)}>{label}</button>)}</div>{answer&&<p role="status">{answer===correct?'判断正确。':'再对照一下数据。'}{topic==='support'?`收盘 ${number(selected.close)} 在${positionLabels[result.close]}；${result.touch?'盘中价格范围触及了观察区':'当天价格范围未触及观察区'}。盘中触及和收盘站在哪边是两件事，日线不能还原先后路径。`:'可以核对成交量及同口径均量；OI 与清算需要各自的数据，放量不等于净买入或必然发生强平。'}</p>}</div>;
}

export function CaseStudyReading({topic,selected,zone,swing,ratio}) {
  if(!['support','fibonacci','volume'].includes(topic))return null;
  const level=swing?.levels.find(item=>item.ratio===ratio),retraced=retracedPercent(selected.close,swing);
  return <section className="fl-case-reading" aria-label="读懂真实案例结果">
    <h4><CourseIcon name="review"/>{selected.date} · 对照图上的真实数值</h4>
    {topic==='support'?(zone?<><div className="fl-case-result"><span>{zone.side==='support'?'前低':'前高'}观察区 <b>{number(zone.low)} – {number(zone.high)} USDT</b></span><span>收盘 <b>{number(selected.close)} USDT</b></span></div><p>区域只说明选定历史价格的位置。观察后续是否跌破、突破或回测，不把一次接触当作支撑 / 压力已经有效。</p><EvidenceCheck key={`${selected.date}/${zone.low}/${zone.high}`} topic={topic} selected={selected} zone={zone}/></>:<p>观察依据尚不完整，当前不显示区域或练习答案。</p>):topic==='fibonacci'?(swing?<>
      <div className="fl-case-result"><span>{Number((ratio*100).toFixed(1))}% 参考价 <b>{number(level.value)} USDT</b></span><span>当前{ swing.direction==='up'?'回吐':'反弹回补'} <b>{number(retraced)}%</b></span></div>
      <p>{swing.direction==='up'?'高点 − 涨幅 × 比例':'低点 + 跌幅 × 比例'}：{number(swing.last)} {swing.direction==='up'?'−':'+'} {number(Math.abs(swing.first-swing.last))} × {Number((ratio*100).toFixed(1))}% = {number(level.value)} USDT。收盘比这条参考线{selected.close>=level.value?'高':'低'} {number(Math.abs(selected.close-level.value))} USDT。</p>
      <p>试着切换末点或参考比例，再用日期滑块观察价格是否停留、穿越或回到参考线另一侧。{retraced<0?'当前价格已越过这段走势的末点，出现负回撤，不将它强行归零。':retraced>100?'当前已越过这段走势的起点，超过 100% 不代表计算错误。':'百分比描述这段价差已被回吐或回补多少，不是下一步走势的概率。'}</p>
    </>:<p>当前日期尚无完整锚点，先逐日观察，不借用未来数据。</p>):<>
      <div className="fl-case-result"><span>成交量 <b>{number(selected.volume)} BTC</b></span><span>此前 20 日均量 <b>{number(selected.volume/selected.volumeRatio)} BTC</b></span><span>相对均量 <b>{selected.volumeRatio.toFixed(2)} 倍</b></span></div>
      <div className="fl-case-missing"><span>OI：本样本未收录</span><span>清算额：本样本未收录</span><span>成交价分布：日线不足以还原</span></div>
      <EvidenceCheck key={selected.date} topic={topic} selected={selected}/>
    </>}
    <small>真实行情上的教学标注；不计入课程三项理解检查，尝试答案仅留在当前页面。</small>
  </section>;
}
