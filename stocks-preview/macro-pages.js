// This catalogue is also used by the stock router, server-rendered pages and sitemap.
const jobs = 'https://www.bls.gov/news.release/empsit.htm';
const pages = [
  ['pce','pce','PCE','🧺','美国 PCE 与核心 PCE','查看美国个人消费支出价格指数与核心 PCE 同比、环比、数据月份、历史变化及 BEA 下次公布时间。','BEA','https://www.bea.gov/data/personal-consumption-expenditures-price-index'],
  ['cpi','cpi','CPI','🛒','美国 CPI 与核心 CPI','对比美国 CPI 与核心 CPI 的未季调同比和季调环比，查询消费者价格指数的历史变化、缺失月份和下次公布时间。','BLS','https://www.bls.gov/cpi/'],
  ['ppi','ppi','PPI','🏭','美国 PPI 生产者价格指数','查看美国最终需求 PPI 季调环比、同比和历史走势，了解统计范围并核对 BLS 下次公布日程。','BLS','https://www.bls.gov/ppi/'],
  ['nonfarm-payrolls','jobs','非农就业','👷','美国非农就业人数变化','查看美国每月新增非农就业人数、历史修订数据、公布前留存的市场预期和下次就业报告时间。','BLS',jobs],
  ['unemployment-rate','jobs','失业率','📋','美国失业率','查询美国季调失业率、历月变化及下次公布时间，区分家庭调查口径和企业调查中的非农就业人数。','BLS',jobs],
  ['fed-rate','fomc','美联储利率','🏛️','美联储联邦基金利率目标区间','查看美联储联邦基金利率目标区间、政策生效日、历次加息降息幅度与下一次 FOMC 会议安排。','美联储','https://www.federalreserve.gov/monetarypolicy/openmarket.htm'],
  ['gdp','gdp','GDP','🌐','美国实际 GDP 增速','查看美国实际 GDP 季调年化环比、季度历史数据与 BEA 公布日程，区分首次、第二次和第三次估计。','BEA','https://www.bea.gov/data/gdp/gross-domestic-product'],
];
export const MACRO_PAGES = pages.map(([slug,metric,label,icon,heading,description,agency,source])=>({
  slug,metric,label,icon,heading,description,agency,source,
  path:'/stocks/macro/'+slug, title:heading+'｜历史走势与公布时间 - WiseTicks',
}));
export function macroPageFromPath(pathname) {
  const path = pathname?.replace(/\/+$/, '');
  return MACRO_PAGES.find(page=>page.path===path);
}
