// Deterministic teaching math; no quotes, execution or performance prediction.
export const mean=values=>values.reduce((sum,value)=>sum+value,0)/values.length;
export function candleParts({open,high,low,close}) {
  return {body:Math.abs(close-open),upper:high-Math.max(open,close),lower:Math.min(open,close)-low,range:high-low};
}
export function aggregateBars(bars,size) {
  return Array.from({length:Math.ceil(bars.length/size)},(_,index)=>{
    const group=bars.slice(index*size,(index+1)*size);
    return {open:group[0].open,high:Math.max(...group.map(bar=>bar.high)),low:Math.min(...group.map(bar=>bar.low)),close:group.at(-1).close,volume:group.reduce((sum,bar)=>sum+bar.volume,0)};
  });
}
export function emaSeries(values,period) {
  const alpha=2/(period+1);let previous=null;
  return values.map((value,index)=>{
    if(index<period-1)return null;
    previous=previous===null?mean(values.slice(0,period)):alpha*value+(1-alpha)*previous;
    return previous;
  });
}
export function crossoverCount(fast,slow) {
  let previous=0,count=0;
  fast.forEach((value,index)=>{
    if(value===null||slow[index]===null)return;
    const sign=Math.sign(value-slow[index]);
    if(sign&&previous&&sign!==previous)count++;
    if(sign)previous=sign;
  });
  return count;
}
export function bollinger(values,multiple=2) {
  const middle=mean(values),deviation=Math.sqrt(mean(values.map(value=>(value-middle)**2)));
  return {middle,deviation,upper:middle+multiple*deviation,lower:middle-multiple*deviation,width:2*multiple*deviation/middle*100};
}
export function retracement(low,high,ratio,direction='up') {
  return direction==='up'?high-(high-low)*ratio:low+(high-low)*ratio;
}
export function teachingPlan({entry,stop,target,budget}) {
  if(![entry,stop,target,budget].every(Number.isFinite)||!(0<stop&&stop<entry&&entry<target&&budget>0))return null;
  const distance=entry-stop;
  return {distance,quantity:budget/distance,notional:budget/distance*entry,rewardRisk:(target-entry)/distance};
}
export function replayOutcome(bars,plan) {
  const numbers=teachingPlan(plan);
  if(!numbers)return {status:'invalid'};
  for(let index=0;index<bars.length;index++){
    const bar=bars[index];
    if(bar.open<=plan.stop)return {status:bar.open<plan.stop?'gap-stop':'stop',index,price:bar.open,pnl:(bar.open-plan.entry)*numbers.quantity};
    if(bar.open>=plan.target)return {status:'target',index,price:plan.target,pnl:(plan.target-plan.entry)*numbers.quantity};
    if(bar.low<=plan.stop&&bar.high>=plan.target)return {status:'ambiguous',index};
    if(bar.low<=plan.stop)return {status:'stop',index,price:plan.stop,pnl:-plan.budget};
    if(bar.high>=plan.target)return {status:'target',index,price:plan.target,pnl:(plan.target-plan.entry)*numbers.quantity};
  }
  return {status:'open',pnl:bars.length?(bars.at(-1).close-plan.entry)*numbers.quantity:0};
}
