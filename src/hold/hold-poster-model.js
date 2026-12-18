// Wise HOLD's full-quarter comparison for posters. Pagination and text filters never
// decide which positions count toward a portfolio or its changes.
export function posterReport({fund,kind,rows,summary}){
  const top=rows.filter(r=>r.value>0).slice(0,10);
  const topKeys=new Set(top.map(r=>r.key));
  const comparable=Boolean(fund.current&&fund.previous);
  const activity=comparable ? rows.filter(r=>!['unchanged','unknown'].includes(r.state)) : [];
  const preferred=kind==='STOCK' ? ({duan:['NVDA','AAPL','TSLA'],buffett:['GOOGL','BAC','AAPL']}[fund.id]||[]) : [];
  const picks=preferred.map(t=>activity.find(r=>r.ticker===t)).filter(Boolean);
  const peakWeight=r=>Math.max(r.weight||0,r.priorWeight||0);
  const peakValue=r=>Math.max(r.value||0,r.priorValue||0);
  const highlights=[
    ...picks,
    ...activity.filter(r=>!picks.includes(r)).sort((a,b)=>peakWeight(b)-peakWeight(a)),
    ...rows.filter(r=>r.state==='unchanged'),
  ].slice(0,3);
  const outsideTopActivity=Object.fromEntries(
    ['new','increase','decrease','exit','disclosed','omitted'].map(state=>{
      const changes=activity.filter(r=>r.state===state&&!topKeys.has(r.key))
        .sort((a,b)=>peakValue(b)-peakValue(a));
      return [state,{count:comparable?changes.length:null,rows:changes.slice(0,6)}];
    })
  );
  return {fund,kind,stats:summary,top,highlights,outsideTopActivity};
}

const shareFilters={
  '/hold/companies':['focus'],
  '/hold/mag7':['company','mode','sort','fund'],
  '/hold/common':['fund','scope','security','sort'],
};

// Read only public, restorable selections at the instant the share dialog opens.
// Discard tracking parameters and never inherit a development host or return URL.
export function filteredShareUrl(canonical,search){
  const url=new URL(canonical);
  const filters=shareFilters[url.pathname];
  if(filters){
    const params=new URLSearchParams(search);
    url.search='';
    for(const key of filters){
      for(const value of params.getAll(key)){
        if(value)url.searchParams.append(key,value);
      }
    }
  }
  return url.href;
}
