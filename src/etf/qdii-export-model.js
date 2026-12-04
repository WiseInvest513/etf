export function exportTime(value) {
  if(!value)return '时点待确认';
  const parsed=new Date(value);
  if(!Number.isFinite(parsed.getTime()))return '时点待确认';
  return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(parsed)+' 北京时间';
}

const dates=(rows,keys)=>{
  const values=[...new Set(rows.map(row=>keys.map(key=>row[key]).find(Boolean)).filter(Boolean).map(value=>String(value).slice(0,10)))].sort();
  return values.length?(values.length===1?values[0]:`${values[0]} 至 ${values.at(-1)}（各产品不同）`):'日期待确认';
};
export function qdiiExportNotes(snapshot,rows) {
  const label={fresh:'行情快照',partial:'部分估值待确认',stale:'历史行情快照',unavailable:'估值暂不可用'}[snapshot.status]||'估值状态待确认';
  return [
    `${label} · 行情时点：${exportTime(snapshot.marketAsOf)}`,
    `估值快照生成：${exportTime(snapshot.updatedAt)}`,
    `规模报告期 ${dates(rows,['scale_as_of','scale_report_date'])} · 净值日 ${dates(rows,['nav_as_of','nav_date'])}`,
    `持仓披露 ${dates(rows,['holdings_date'])} · 以上日期互相独立，历史估值不代表实时行情`,
    `收益日期 ${dates(rows,['rolling_1y_as_of','nav_as_of','nav_date'])} · 代销额度日期 ${dates(rows,['subscription_as_of'])}`,
  ];
}
