// Hand-picked teaching anchors refer to actual candles, not automatic signals.
const REFERENCES = {
  rally: {support:['2024-01-22','2024-01-24','2024-01-25'],resistance:['2024-01-30','2024-02-02','2024-02-05'],swings:[['2024-01-23','2024-01-30','up'],['2024-01-23','2024-02-09','up']]},
  pullback: {support:['2024-04-13','2024-04-17','2024-04-19'],resistance:['2024-04-22','2024-04-23','2024-04-24'],swings:[['2024-04-08','2024-04-13','down'],['2024-04-08','2024-04-19','down'],['2024-04-08','2024-05-01','down']]},
  shock: {support:['2024-07-18','2024-07-19','2024-07-25'],resistance:['2024-07-21','2024-07-22','2024-07-27'],swings:[['2024-07-29','2024-08-05','down'],['2024-08-03','2024-08-05','down']]},
};
export const RETRACEMENTS=[.236,.382,.5,.618];
export function referenceZone(points,caseId,asOf,side='support',basis='wick') {
  const dates=REFERENCES[caseId]?.[side]||[];
  const anchors=dates.map(date=>points.find(row=>row.date===date&&row.date<=asOf)).filter(Boolean);
  // Keep the chosen group fixed; do not quietly redraw a zone from incomplete anchors.
  if(anchors.length!==dates.length||!anchors.length)return null;
  const samples=anchors.map(row=>({date:row.date,value:basis==='body'?(side==='support'?Math.min(row.open,row.close):Math.max(row.open,row.close)):row[side==='support'?'low':'high']}));
  return {low:Math.min(...samples.map(row=>row.value)),high:Math.max(...samples.map(row=>row.value)),from:anchors.at(-1).date,samples,side,basis};
}
export function availableSwings(points,caseId,asOf) {
  return (REFERENCES[caseId]?.swings||[]).flatMap(([start,end,direction])=>{
    if(end>asOf)return [];
    const a=points.find(row=>row.date===start),b=points.find(row=>row.date===end);
    if(!a||!b)return [];
    const first=a[direction==='up'?'low':'high'],last=b[direction==='up'?'high':'low'];
    return [{id:`${start}/${end}`,start,end,direction,first,last,levels:RETRACEMENTS.map(ratio=>({ratio,value:last+(first-last)*ratio}))}];
  });
}
export function pricePosition(candle,zone) {
  if(!zone)return null;
  return {close:candle.close>zone.high?'above':candle.close<zone.low?'below':'inside',touch:candle.high>=zone.low&&candle.low<=zone.high};
}
export function retracedPercent(close,swing) {return swing?(close-swing.last)/(swing.first-swing.last)*100:null;}
