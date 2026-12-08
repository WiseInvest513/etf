import { availableSwings, referenceZone } from './case-study-model.js';

export const DECISION_DATE='2024-08-23';
export const REPLAY_END='2024-08-29';
export const REPLAY_DAYS=6;
export const CASE_STEPS=['先作判断','核对证据','锁定条件','逐日揭晓','对照复盘'];
export const JUDGMENTS=[['continuation','倾向继续上冲'],['range','倾向区间反弹'],['wait','证据不足，先观察']];
export const REVISIONS=[['keep','维持假设'],['less','降低确信，继续核对'],['pause','暂停原假设']];
export const EVIDENCE_OPTIONS=[['price','同源的价格信息'],['activity','成交活跃度'],['location','人工选定的位置参考'],['unknown','资料缺失，暂不能判断']];
export const EVIDENCE_KEYS={trend:'price',volume:'activity',levels:'location',oi:'unknown'};

export function initialDecision() {
  return {judgment:'',reason:'',judged:false,evidence:{},evidenceSaved:false,confirmation:'close',invalidation:'zone',locked:false,step:0,checkpoints:{},review:'',reviewed:false};
}
export function decisionReducer(state,action) {
  if(action.type==='reset')return initialDecision();
  if(action.type==='judgment'&&!state.locked&&JUDGMENTS.some(([id])=>id===action.value))return {...state,judgment:action.value,judged:false};
  if(action.type==='reason'&&!state.locked)return {...state,reason:String(action.value).slice(0,300),judged:false};
  if(action.type==='saveJudgment'&&state.judgment&&!state.locked)return {...state,judged:true};
  if(action.type==='evidence'&&!state.locked&&action.key in EVIDENCE_KEYS&&EVIDENCE_OPTIONS.some(([id])=>id===action.value))return {...state,evidence:{...state.evidence,[action.key]:action.value},evidenceSaved:false};
  if(action.type==='saveEvidence'&&state.judged&&Object.keys(EVIDENCE_KEYS).every(key=>state.evidence[key]))return {...state,evidenceSaved:true};
  if(action.type==='confirmation'&&!state.locked&&['close','hold'].includes(action.value))return {...state,confirmation:action.value};
  if(action.type==='invalidation'&&!state.locked&&['zone','low'].includes(action.value))return {...state,invalidation:action.value};
  if(action.type==='lock'&&state.judged&&state.evidenceSaved)return {...state,locked:true};
  if(action.type==='checkpoint'&&state.locked&&[2,4].includes(state.step)&&!state.checkpoints[state.step]&&REVISIONS.some(([id])=>id===action.value))return {...state,checkpoints:{...state.checkpoints,[state.step]:action.value}};
  if(action.type==='advance'&&state.locked&&state.step<REPLAY_DAYS&&(![2,4].includes(state.step)||state.checkpoints[state.step]))return {...state,step:state.step+1};
  if(action.type==='review'&&state.step===REPLAY_DAYS&&!state.reviewed&&['lag','prediction','cause'].includes(action.value))return {...state,review:action.value};
  if(action.type==='saveReview'&&state.step===REPLAY_DAYS&&state.review)return {...state,reviewed:true};
  return state;
}
export function prerequisiteOrder(state,order) {
  if(order>22&&!state.judged)return 22;
  if(order>23&&!state.evidenceSaved)return 23;
  if(order>24&&!state.locked)return 24;
  if(order>25&&state.step<REPLAY_DAYS)return 25;
  return null;
}
export function revealedCandles(series,state,order=25) {
  const past=series.filter(row=>row.date>='2024-07-10'&&row.date<=DECISION_DATE);
  const next=series.filter(row=>row.date>DECISION_DATE&&row.date<=REPLAY_END);
  return [...past,...next.slice(0,order>=25&&state.locked?Math.max(0,Math.min(REPLAY_DAYS,state.step)):0)];
}
export function decisionReferences(series) {
  const known=series.filter(row=>row.date<=DECISION_DATE);
  return {initial:known.at(-1),support:referenceZone(known,'shock',DECISION_DATE),resistance:referenceZone(known,'shock',DECISION_DATE,'resistance'),swing:availableSwings(known,'shock',DECISION_DATE)[0]};
}
// Only closed daily candles after the decision count. No execution or P&L model.
export function planJournal(points,state,refs) {
  const rows=points.filter(row=>row.date>DECISION_DATE);
  const boundary=state.invalidation==='zone'?refs.support.low:refs.initial.low;
  let invalidated=false,confirmed=false;
  return rows.map((row,index)=>{
    const failed=row.close<boundary;
    const met=state.confirmation==='close'?row.close>refs.initial.high:index>0&&row.close>refs.support.high&&rows[index-1].close>refs.support.high;
    let event='等待确认';
    if(invalidated)event='原假设已失效';
    else if(failed){invalidated=true;event='失效条件成立';}
    else if(met&&!confirmed){confirmed=true;event='确认条件成立';}
    else if(confirmed)event='确认后继续观察';
    return {...row,event,confirmed,invalidated};
  });
}
