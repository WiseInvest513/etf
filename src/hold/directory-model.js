import {money,quarter} from './holdings-model.js';
import {companyResearch} from './company-research.js';
import {weightText} from './hold-view-model.js';
import {topPositionKeys} from './portfolio-chart-model.js';

export const titles={
  home:'名人持仓',institutions:'机构持仓',common:'共同持仓',companies:'公司反查',
  celebrities:'政商名人公开披露',mag7:'七巨头',activity:'公开动态',
  trump:'特朗普公开披露',methodology:'公开披露怎么读',
};
export const personName=f=>f.profile.person.split(' · ')[0];
export const namedFunds=index=>index.funds.filter(f=>f.profile.person);
export const reportPath=(id,person)=>'/hold/'+(person?'celebrities':'institutions')+'/'+id;
export function reportHeading(f,person){
  const name=person?personName(f):f.profile.name;
  return name+(/[a-z0-9]$/i.test(name)?' 持仓':'持仓');
}
export function reportDescription(f,person){
  const first=f.top[0];
  const intro=person?personName(f)+'关联的'+f.profile.name:f.profile.name+(f.profile.entity&&f.profile.entity!==f.profile.name?'（'+f.profile.entity+'）':'');
  if(!f.filingDate)return intro+'尚无 '+quarter(f.currentReportDate)+' 可核对的 13F 报告。查看历史申报时间和来源。';
  return intro+'在 '+quarter(f.currentReportDate)+' 的 13F 申报中列出 '+f.count+' 项股票及 ETF，合计 '+money(f.value)+'。'+
    (first?'第一大持仓为'+first.displayName+'，占 '+weightText(first.weight)+'。':'')+
    (person?'查看两季仓位圆盘、股数变化和重仓公司。数据来自机构申报。':'查询股票与期权明细、申报原件、CIK 和 CSV 数据。');
}
export function holdDescription(index,view,company){
  if(company){
    const {intro,summary}=companyResearch(company,index.currentReportDate);
    return summary+intro;
  }
  return ({
    home:'从巴菲特、段永平、李录等人物查看关联机构的季度持仓。对比两季仓位圆盘、增减持股数和前十大持仓，也可查阅政商人物的公开交易记录。',
    institutions:quarter(index.currentReportDate)+' 收录 '+index.funds.length+' 家机构的 13F 档案。查询申报市值、两季重仓和数量变化，按证券类别核对原始申报。',
    mag7:'对比各家机构在美股七巨头的股票仓位和股数变化，查看微软、亚马逊、谷歌等公司的投资、融资与合作原件，以及 Form 4 交易记录。',
    companies:'按股票代码或公司名称反查本季持有机构，比较组合仓位、增减持数量与申报日期，继续查阅公司财报和公开交易记录。',
    common:'选择多家机构，查找同一报告期共同重仓的股票和 ETF。按前十重仓或已核对代码的全部持仓比较，可导出明细。',
    celebrities:'按人物查看国会议员的交易披露、年度资产与历史持仓档案。每笔保留原始金额区间、披露日期和资料出处。',
    activity:'按公司或申报人查询美股七巨头 SEC Form 4 交易，区分公开买卖、授予、行权和扣税，附原始申报链接。',
    trump:'查看特朗普公开申报的资产、交易区间、受益持股和企业项目，逐项核对日期与原始资料。',
    methodology:'了解 SEC 13F 和 Form 4 公开数据的来源、更新方式和覆盖范围，分清持股数量变化、仓位变化与申报市值。'
  })[view]||'WiseTicks 公开持仓研究';
}
export function relatedChanges(rows){
  const leaders=topPositionKeys(rows);
  return rows.filter(r=>!leaders.has(r.key)&&!['unchanged','unknown'].includes(r.state))
    .sort((a,b)=>Math.max(b.value||0,b.priorValue||0)-Math.max(a.value||0,a.priorValue||0));
}
