// Explanations use the same businesses and indicators as stocks-preview/earnings-playbook-model.js.
// Quantities, weights and holder counts always come from the requested 13F snapshot.
import {labels,quarter} from './holdings-model.js';

export const MAG_SEVEN=['MSFT','GOOGL','AMZN','AAPL','META','NVDA','TSLA'];
export const magTicker=symbol=>symbol==='GOOG'?'GOOGL':symbol;
const introductions={
  AMZN:'亚马逊经营自营零售和第三方卖家平台，也提供广告服务。AWS 向企业提供算力和存储，财报里可以单独看这块业务的收入和营业利润。',
  MSFT:'微软通过 Microsoft 365 提供办公订阅，通过 Azure 提供云服务。两项业务的增长和数据中心投入共同影响现金流。',
  GOOGL:'谷歌母公司 Alphabet 经营搜索、YouTube 和云服务。这里单列 A 类股，七巨头矩阵合并 A 类和 C 类股。',
  GOOG:'Alphabet 的业务包括搜索广告、YouTube 和谷歌云。这里单列 C 类股，七巨头矩阵合并 A 类和 C 类股。',
  AAPL:'苹果销售 iPhone、Mac 等设备，也提供应用商店和订阅服务。财报拆解可以对照硬件销售与服务收入。',
  META:'Meta 运营 Facebook 和 Instagram 等社交平台。广告展示量和平均广告价格共同影响收入增长。',
  NVDA:'英伟达为数据中心提供 GPU 和网络产品。关注算力需求时，可以把芯片交付、产品切换与毛利率放在一起看。',
  TSLA:'特斯拉的业务涵盖电动车和储能。汽车交付量与利润率反映汽车业务的变化，储能业务有单独的收入记录。',
  TSM:'台积电为芯片设计公司代工生产晶圆。先进制程收入占比和产能利用率有助于理解不同产品的需求。',
  MU:'美光生产 DRAM 和 NAND 存储产品，数据中心是高带宽内存的重要应用场景。',
  AVGO:'博通的业务涵盖半导体和基础设施软件。前者包括定制芯片与网络产品，后者包括虚拟化软件。',
  'BRK.B':'伯克希尔经营保险、铁路和能源等业务。这里记录持有伯克希尔 B 类股的机构，伯克希尔自己申报的股票组合可从巴菲特页面查看。',
  'BRK.A':'这里记录机构持有的伯克希尔 A 类股，B 类股在 BRK.B 下单独统计。',
};
// Keep filters in this history entry. Only the displayed ticker is public in a share.
export function companyDirectory(all,filters){
  const params=new URLSearchParams(filters);
  const query=params.get('q')||'';
  const q=query.trim().toLowerCase();
  const sort=params.get('sort')==='symbol'?'symbol':'holders';
  const focus=params.get('focus')?.toUpperCase();
  const companies=all.filter(c=>[c.symbol,c.name,...c.holders.map(h=>h.name)].some(name=>name?.toLowerCase().includes(q)))
    .sort((a,b)=>(sort==='holders'&&b.count-a.count)||a.symbol.localeCompare(b.symbol));
  const match=companies.find(c=>c.symbol===focus);
  const selected=match||companies[0];
  if(!query)params.delete('q');
  if(sort==='holders')params.delete('sort');
  if(selected&&(match||q||sort==='symbol'))params.set('focus',selected.symbol);
  else params.delete('focus');
  return {companies,selected,query,sort,search:params.toString()};
}

export function formatWeight(weight){
  if(weight==null)return '—';
  return weight>0&&weight<.01?'<0.01%':weight.toFixed(2)+'%';
}
export function companyResearch(company,reportDate){
  const rows=company.holders.filter(h=>h.reportDate===reportDate&&(!h.kind||h.kind==='STOCK'));
  const leaders=rows.filter(h=>h.shares>0).sort((a,b)=>b.weight-a.weight);
  const count=new Set(leaders.map(h=>h.fundId)).size;
  const changes={};
  for(const state of Object.keys(labels)){
    changes[state]=new Set(rows.filter(h=>h.state===state).map(h=>h.fundId)).size;
  }
  const top=leaders[0];
  const changeText=['new','increase','decrease','exit','unchanged','disclosed','omitted','unknown']
    .filter(key=>changes[key]).map(key=>changes[key]+' 家'+(key==='unchanged'?'股数不变':labels[key])).join('、');
  const first=count
    ? `${quarter(reportDate)}，样本中有 ${count} 家机构持有 ${company.symbol}。`
    : `${quarter(reportDate)} 的样本中没有查到 ${company.symbol} 的期末持仓。`;
  let insight='';
  if(top?.weight!=null){
    const name=top.fundName;
    if(top.state==='unchanged'&&top.priorWeight!=null&&formatWeight(top.priorWeight)!==formatWeight(top.weight)){
      const direction=top.weight>top.priorWeight?'升至':'降至';
      insight=`${name} 两季持股数相同，仓位却从 ${formatWeight(top.priorWeight)} ${direction} ${formatWeight(top.weight)}。`;
    }else{
      insight=count>1
        ? `${name} 的仓位为 ${formatWeight(top.weight)}，在持有机构中最高。`
        : `${name} 持有 ${top.shares.toLocaleString('zh-CN')} 股，占其股票与 ETF 组合的 ${formatWeight(top.weight)}。`;
    }
    const moved=leaders.find(h=>h.state==='increase'||h.state==='decrease');
    if(moved?.shareChangePct!=null){
      insight+=`${moved===top?'其':moved.fundName+' 的'}持股数较上季${moved.state==='increase'?'增加':'减少'} ${formatWeight(Math.abs(moved.shareChangePct))}。`;
    }
  }
  const summary=first+insight+(changeText?'本季 '+changeText+'。':'');
  return {intro:introductions[company.symbol]||'',summary,insight,count,changes,leaders};
}

// Aggregate share classes before computing a change. Missing filings never become zero.
// Different CUSIPs for Alphabet stay separate on the company pages.
export function magSevenMatrix(index){
  const byFund=new Map();
  for(const company of index.companies){
    const ticker=magTicker(company.symbol);
    if(!MAG_SEVEN.includes(ticker))continue;
    for(const row of company.holders){
      if(row.reportDate!==index.currentReportDate||row.kind&&row.kind!=='STOCK')continue;
      const key=row.fundId+':'+ticker;
      if(!byFund.has(key))byFund.set(key,[]);
      byFund.get(key).push(row);
    }
  }
  return index.funds.map(fund=>{
    const cells=MAG_SEVEN.map(ticker=>{
      if(fund.currentReportDate!==index.currentReportDate||fund.value==null)return null;
      const rows=byFund.get(fund.id+':'+ticker)||[];
      const sum=key=>rows.reduce((n,row)=>n+(row[key]||0),0);
      const weight=sum('weight'),shares=sum('shares');
      const comparable=fund.comparable&&rows.every(r=>r.priorShares!=null&&r.state!=='unknown');
      const priorShares=comparable?sum('priorShares'):null;
      const change=priorShares>0?(shares-priorShares)/priorShares*100:null;
      let state='existing';
      if(!comparable)state='unknown';
      else if(!priorShares&&shares)state=rows.some(h=>h.state==='disclosed')?'disclosed':'new';
      else if(priorShares&&!shares)state=rows.some(h=>h.state==='omitted')?'omitted':'exit';
      else if(!shares)state='empty';
      return {weight,shares,priorShares,change,state};
    });
    return {fund,cells};
  });
}
export function cellText(cell,mode){
  if(!cell)return '缺报告';
  if(cell.state==='omitted')return labels.omitted;
  if(mode==='weight')return cell.shares?formatWeight(cell.weight):'—';
  if(cell.state==='empty')return '—';
  if(cell.state!=='existing')return labels[cell.state];
  if(cell.change==null)return '—';
  if(!cell.change)return '不变';
  return (cell.change>0?'+':'−')+formatWeight(Math.abs(cell.change));
}
