import { formatAsOf, publicObservation } from './daily-snapshot.js';
import { premiumRanks } from '../product/premium-ranks.js';

export function closeNote(row, today) {
  if (!row) return '尚未收录价格与净值快照';
  const q = formatAsOf(row.premium_quote_as_of ?? row.quote_as_of);
  const n = formatAsOf(row.premium_nav_as_of ?? row.nav_as_of ?? row.nav_date);
  const dates = '价格 ' + (q && q<=today?q:'待确认') + ' · 净值 ' + (n && n<=today?n:'待确认');
  return dates + (row.premium_alignment==='misaligned' || row.premium_status==='misaligned'
    ? ' · 日期错位，暂不比较' : ' · 折溢价待确认');
}

export function closeSummary(products, byCode, board, today) {
  const current=[], history=[], pending=[];
  for(const product of products) {
    const hit=byCode.get(String(product.code));
    const row=hit?.kind==='etf'?hit.row:null;
    const point=publicObservation('etf',row,board,today);
    const item={product,row,point};
    if(!point.usable) pending.push(item);
    else if(point.historical) history.push(item);
    else current.push(item);
  }
  const sections=[];
  for(const [items,old] of [[current,false],[history,true]]) {
    // Use official close vs NAV only. Do not let a separate IOPV override this basis.
    const rows=items.map(({row,product})=>({...row,tracking_index:product.tracking_index,iopv_premium_status:null}));
    const grouped=new Set();
    for(const group of premiumRanks(rows,old)) {
      const {index,quote,ref,low,high,gap}=group;
      const members=group.items.map(({row})=>{
        grouped.add(row.code);
        return items.find(item=>item.product.code===row.code);
      });
      sections.push({
        title:(old?'历史快照 · ':'') + index+' · '+members.length+' 只',
        note:'价格 '+quote+' · 净值 '+ref+' · '+(quote===ref?'同日收盘':'跨日估算')+'。组内最低 '+low.row.code+'（'+low.value.toFixed(2)+'%），最高 '+high.row.code+'（'+high.value.toFixed(2)+'%），相差 '+gap.toFixed(2)+' 个百分点。',
        items:members,
      });
    }
    const singles=items.filter(x=>!grouped.has(x.product.code));
    if(singles.length) sections.push({title:(old?'历史快照 · ':'')+'单只参考',note:'同指数、同日期、同口径产品不足两只，不作排名。',items:singles});
  }
  if(pending.length) sections.push({title:'待确认 · '+pending.length+' 只',note:'仅比较同日或净值落后一个工作日的有效记录。',items:pending});
  return sections;
}
