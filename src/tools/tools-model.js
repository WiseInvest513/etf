import {subscriptionState} from '../product/product-detail-model.js';

export const DEFAULT_COST={amount:1000,subscriptionFee:0.1,premium:0.5,commission:0.03,minimum:5};
export const finite=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));

export function entryCosts(values) {
  const number=(key,fallback=0)=>finite(values[key])?Number(values[key]):fallback;
  const amount=Math.max(0,number('amount'));
  // External deduction: https://www.99fund.com/service/help_detail/10596077.html
  const subscriptionRate=Math.min(100,Math.max(0,number('subscriptionFee')))/100;
  const subscription=amount-amount/(1+subscriptionRate);
  // The same total budget includes commission; its percentage applies to the trade amount.
  const commissionRate=Math.max(0,number('commission'))/100;
  const commission=Math.min(amount,Math.max(amount-amount/(1+commissionRate),Math.max(0,number('minimum'))));
  const afterCommission=amount-commission;
  const premiumRate=Math.max(-99,number('premium'))/100;
  const premium=afterCommission-afterCommission/(1+premiumRate);
  const etf=commission+premium;
  return {amount,subscription,commission,premium,etf,difference:etf-subscription};
}

export function queryState(row) {
  const status=row.subscription_snapshot_status||row.subscription_status_status;
  if(status==='stale')return {key:'stale',label:'历史参考'};
  if(status!=='fresh')return {key:'unknown',label:'待确认'};
  const key=subscriptionState(row);
  return {key,label:{open:'开放申购',limited:'限额申购',suspended:'暂停申购',unknown:'待确认'}[key]||'待确认'};
}

export function csvCell(value) {
  let text=String(value??'');
  if(/^[\s]*[=+\-@]/.test(text))text=`'${text}`;
  return `"${text.replaceAll('"','""')}"`;
}

export function queryCsv(rows) {
  return '\uFEFF'+[
    ['代码','基金名称','分类','代销/平台状态','代销/平台额度','申购数据日期','运作费率(%)','最新净值','净值日'],
    ...rows.map(row=>[row.code,row.name,row.categories?.join(' / '),queryState(row).label,row.daily_limit,row.subscription_as_of,row.fee_rate,row.nav,row.nav_as_of||row.nav_date]),
  ].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
