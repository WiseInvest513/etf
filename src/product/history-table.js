const labels = {limited:'限额申购',suspended:'暂停申购',open:'开放申购'};

// Use the same formatted cells for crawlers and the interactive disclosures.
export function historyTable(rows,type) {
  const etf=type==='etf';
  const headers=etf?['交易日','收盘价（元）','净值（元）','折溢价率']:['观察日','申购状态','代销限额（元）'];
  const cells=rows.filter(row=>row.date && (etf || row.source==='eastmoney_basic')).map(row=>etf
    ? [row.date,String(row.market_price),String(row.nav),row.premium.toFixed(2)+'%']
    : [row.date,labels[row.status]||'待确认',row.chart_value!=null?String(row.chart_value):row.status==='limited'?'待确认':'—']
  ).reverse();
  return {headers,cells,title:(etf?'收盘折溢价':'代销申购')+'逐日明细 · '+cells.length+' 天'};
}
