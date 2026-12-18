import {quarter} from './holdings-model.js';
import {quantityChange} from './hold-view-model.js';

export const commonHeaders=['代码','名称','CUSIP','申报原名','证券类别','机构','报告期','提交日','股数','申报价值USD','权重%','来源'];
export function commonCsvRows(rows){
  return rows.flatMap(c=>c.holders.map(h=>[c.symbol,c.name,h.cusip,h.name,h.securityClass,h.fundName,h.reportDate,h.filingDate,h.shares,h.value,h.weight,h.source]));
}

export function commonSharePath({ids,scope,sort,selected,query,active},mode){
  const params=new URLSearchParams();
  ids.forEach(id=>params.append('fund',id));
  if(scope==='all')params.set('scope',scope);
  if(active&&(mode==='stock'||selected||query))params.set('security',active.key);
  if(sort==='new')params.set('sort',sort);
  return '/hold/common'+(params.size?'?'+params:'');
}

export function commonPosterData({index,ids,scope,sort,query,rows,active},mode){
  const funds=index.funds.filter(f=>!ids.length||ids.includes(f.id));
  const profiles=new Map(funds.map(f=>[f.id,f.profile]));
  function stockData(row){
    const holders=[...row.holders].sort((a,b)=>b.weight-a.weight).map(h=>{
      const profile=profiles.get(h.fundId);
      return {
        name:h.fundName,manager:profile?.person,initials:profile?.initials,avatar:profile?.avatar,
        avatarPosition:profile?.avatarPosition,avatarScale:profile?.avatarScale,weight:h.weight,
        change:{text:quantityChange(h),tone:['increase','new'].includes(h.state)?'up':h.state==='decrease'?'down':''},
      };
    });
    return {
      ticker:row.symbol||'CUSIP '+row.cusip,name:row.name,count:row.holderCount,holders,
      newCount:new Set(row.holders.filter(h=>h.state==='new').map(h=>h.fundId)).size,
    };
  }
  return {
    mode,scope,sort,query,quarter:quarter(index.currentReportDate),previousQuarter:quarter(index.previousReportDate),
    reportDate:index.currentReportDate,totalFunds:funds.length,selectedNames:ids.map(id=>profiles.get(id)?.name).filter(Boolean),
    reportedFunds:funds.filter(f=>f.currentReportDate===index.currentReportDate&&f.filingDate).length,
    filteredCount:rows.length,rows:mode==='ranking'?rows.slice(0,10).map(stockData):[],
    stock:mode==='stock'&&active?stockData(active):null,
  };
}
