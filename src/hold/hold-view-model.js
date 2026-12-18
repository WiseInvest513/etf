// Lightweight presentation summaries; all figures come from the audited 13F comparison.
const fields=['key','cusip','name','securityClass','shareType','kind','ticker','displaySymbol','displayName','value','priorValue','shares','priorShares','weight','priorWeight','shareChange','shareChangePct','state'];
const compact=row=>Object.fromEntries(fields.map(key=>[key,row[key]]));
export function holdingHighlights(rows){
  const topHoldings=rows.filter(row=>row.value>0).slice(0,10).map(compact);
  const movements=rows.filter(row=>['new','increase','decrease','exit','disclosed','omitted'].includes(row.state))
    .sort((a,b)=>Math.max(b.value||0,b.priorValue||0)-Math.max(a.value||0,a.priorValue||0)).slice(0,4).map(compact);
  return {top:topHoldings.slice(0,5),topHoldings,movements};
}

export function commonTopPositions(funds,ids,period){
  const shared=new Map();
  for(const fund of funds){
    if(fund.currentReportDate!==period||!fund.filingDate||(ids.length&&!ids.includes(fund.id)))continue;
    for(const row of (fund.topHoldings||[]).slice(0,10)){
      if(!row.key||row.kind!=='STOCK'||!(row.value>0)||!(row.shares>0))continue;
      const security=shared.get(row.key)||{key:row.key,symbol:row.ticker,name:row.displayName,cusip:row.cusip,issuerName:row.name,holders:[]};
      if(!security.holders.some(holder=>holder.fundId===fund.id))security.holders.push({...row,fundId:fund.id,fundName:fund.profile.name,reportDate:period,filingDate:fund.filingDate,source:fund.source});
      shared.set(row.key,security);
    }
  }
  return [...shared.values()].map(security=>({...security,holderCount:security.holders.length,newCount:security.holders.filter(h=>h.state==='new').length,holders:security.holders.sort((a,b)=>b.weight-a.weight)}))
    .filter(security=>ids.length?ids.every(id=>security.holders.some(h=>h.fundId===id)):security.holderCount>=2)
    .sort((a,b)=>b.holderCount-a.holderCount||(a.symbol||a.cusip).localeCompare(b.symbol||b.cusip));
}

export const weightText=value=>value==null?'—':`${value.toFixed(2)}%`;
export function quantityChange(row){
  if(['new','exit','disclosed','omitted','unknown'].includes(row.state))return {new:'新建仓',exit:'清仓',disclosed:'新披露',omitted:'未再披露',unknown:'待对比'}[row.state];
  return row.shareChangePct==null?'—':row.shareChangePct===0?'不变':`${row.shareChangePct>0?'+':''}${row.shareChangePct.toFixed(2)}%`;
}
