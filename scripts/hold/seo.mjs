import {personName,reportHeading,reportDescription,holdDescription,reportPath,namedFunds} from '../../src/hold/directory-model.js';
import {MAG_SEVEN,magSevenMatrix,cellText,companyResearch} from '../../src/hold/company-research.js';
import {portfolioChartModel} from '../../src/hold/portfolio-chart-model.js';
import {weightText,quantityChange} from '../../src/hold/hold-view-model.js';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {SITE_ORIGIN} from '../../src/seo/seo-content.js';
import {stats,money,labels,quarter} from '../../src/hold/holdings-model.js';
import {commonPositions,anthologyHref,percent} from '../../src/hold/hold-utils.js';
import {filingReports,holderReports,filingNote} from '../../src/hold/company-filings.js';
const directory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../public/hold/data');
const read=async name=>JSON.parse(await readFile(path.join(directory,name+'.json'),'utf8'));
const escape=value=>String(value??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,text)=>`<a href="${escape(url)}">${escape(text)}</a>`;
const list=rows=>`<ul>${rows.map(row=>`<li>${row}</li>`).join('')}</ul>`;
const table=(headers,rows)=>`<div style="overflow:auto"><table><thead><tr>${headers.map(x=>`<th>${escape(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const sources=items=>list((items||[]).map(s=>link(s.url,s.label||`${s.form} · ${s.filed}`)));
const definitions='13F 为报告期末证券申报，不是实时持仓或完整资产。股票、CALL、PUT 分列；季度变化按数量比较。缺失报告不记为零。Form 4 与 OGE、国会交易记录按各自披露口径保留日期、金额区间和来源。';

function reportCitations(entityName,reports){
  return reports.flatMap(report=>report.sources.map(s=>({
    '@type':'Report',name:entityName+' '+s.form+' '+report.reportDate,
    url:s.url,datePublished:s.filed,temporalCoverage:report.reportDate,
  })));
}

export function companyFilingTable(holders,filings){
  const citations=new Map();
  const cell=(date,report)=>escape(date)+'<br>'+(report
    ? report.sources.map(s=>link(s.url,s.form+' · '+s.filed)).join('<br>')
    : '报告缺失');
  const rows=holders.map(h=>{
    const {entityName,reports}=filings.get(h.fundId);
    const {current,previous}=holderReports(h,reports);
    for(const item of reportCitations(entityName,[current,previous].filter(Boolean))) citations.set(item.url,item);
    return [
      link('/hold/institutions/'+h.fundId,h.fundName),escape(h.name+' · '+h.cusip+' · '+h.securityClass),
      escape(h.priorShares),escape(h.shares),escape(percent(h.shareChangePct)),escape(labels[h.state]),
      cell(h.reportDate,current),cell(h.previousReportDate,previous),
    ];
  });
  const html=table(['机构','申报证券原名 / CUSIP','上期股数','本期股数','股数变化率','状态','本期报告期 / SEC 提交日','上期报告期 / SEC 提交日'],rows);
  return {html,citation:[...citations.values()]};
}

export async function holdPages(){
  const [index,people,actions,strategic,trump]=await Promise.all(['index','disclosures','actions','strategic','trump'].map(read));
  const pages=[];
  const add=(route,heading,body,updatedAt,description=definitions,evidence)=>pages.push({path:route,heading,title:`${heading} · HOLD - WiseTicks`,description,updatedAt,body,evidence});
  const base=[['/hold','名人持仓'],['/hold/institutions','机构持仓'],['/hold/mag7','七巨头'],['/hold/common','共同持仓'],['/hold/companies','公司反查'],['/hold/activity','公开动态'],['/hold/trump','特朗普'],['/hold/celebrities','政商人物披露'],['/hold/methodology','公开披露怎么读']];
  const nav=`<nav aria-label="持仓栏目">${base.map(([url,title])=>link(url,title)).join(' · ')}</nav>`;
  const fundRows=index.funds.map(f=>[link(`/hold/institutions/${f.id}`,f.profile.name),escape(f.profile.person),escape(f.currentReportDate),escape(f.filingDate),escape(money(f.value)),escape(f.count==null?'缺失报告':`${f.count} 项`)]);
  const investors=namedFunds(index);
  const peopleRows=investors.map(f=>[link(reportPath(f.id,true),f.profile.person),link(reportPath(f.id,false),f.profile.name),escape(f.top[0]?.displayName),escape(weightText(f.top[0]?.weight)),escape(money(f.value))]);
  add('/hold','名人持仓与季度变化',
    '<p>'+escape(quarter(index.currentReportDate))+' · 按关联机构提交的 SEC 13F 查看股票和 ETF 持仓。</p>'+
    table(['人物','申报机构','第一大持仓','占比','组合申报市值'],peopleRows)+
    '<h2>政商人物交易与资产披露</h2>'+list(people.people.map(p=>link('/hold/people/'+p.id,p.name)+' · '+escape(p.periodLabel))),index.fetchedAt);
  add('/hold/institutions','机构持仓与季度变动',`<p>收录 ${index.funds.length} 家机构；${quarter(index.currentReportDate)} 与 ${quarter(index.previousReportDate)}。采集于 ${escape(index.fetchedAt)}。</p>${table(['机构','人物 / 管理人','报告期','提交日','股票 / ETF 申报价值','证券数'],fundRows)}`,index.fetchedAt);
  const mapped=commonPositions(index.companies,[],index.currentReportDate);
  add('/hold/common','同报告期共同持仓',`<p>${escape(index.currentReportDate)} · 已映射普通证券，不含期权；仅限收录机构样本。交互页可选择机构求交集并导出 CSV。</p>${list(mapped.map(c=>`${link('/hold/companies/'+c.symbol,c.symbol+' '+c.name)}：${[...new Set(c.holders.map(h=>h.fundName))].map(escape).join('、')}`))}`,index.fetchedAt);
  add('/hold/companies','公司与机构持仓反查',list(index.companies.map(c=>link('/hold/companies/'+c.symbol,c.symbol+' · '+c.name))),index.fetchedAt);
  const filings = new Map();
  for(const f of index.funds){
    const fund=await read(f.id);
    filings.set(f.id, {entityName:fund.entityName,reports:filingReports(fund)});
    if(f.profile.person){
      const summary=stats(fund.current,fund.previous,'STOCK');
      const {positions}=portfolioChartModel(summary.rows,summary);
      const comparison=positions.map(r=>[
        r.ticker?link('/hold/companies/'+r.ticker,r.ticker+' · '+r.displayName):escape(r.displayName),
        escape(weightText(r.priorWeight)),escape(weightText(r.weight)),escape(r.priorShares),escape(r.shares),escape(quantityChange(r)),
      ]);
      add(reportPath(f.id,true),reportHeading(f,true)+' · '+f.profile.name+' 13F',
        '<p>'+escape(reportDescription(f,true))+'</p><p>'+escape(f.profile.intro)+'</p>'+
        '<p>'+link(reportPath(f.id,false),f.profile.name+' 申报明细')+' · 持仓截至 '+escape(f.currentReportDate)+' · 提交于 '+escape(f.filingDate)+'</p>'+
        (positions.length?'<h2>前十持仓与两季变化</h2>'+table(['证券',quarter(f.previousReportDate)+' 仓位',quarter(f.currentReportDate)+' 仓位','上季数量','本季数量','数量变化'],comparison):'')+
        '<h2>延伸研究</h2>'+link('/hold/common?fund='+f.id,'查看共同持仓')+
        sources([...(fund.current?.sources||[]),...(fund.previous?.sources||[])]),
        fund.fetchedAt,reportDescription(f,true));
    }
    const sections=['STOCK','CALL','PUT','WARRANT','PRN'].map(kind=>{
      const summary=stats(fund.current,fund.previous,kind);
      if(!summary.rows.length)return '';
      return `<section><h2>${kind} · ${summary.rows.length} 条两季记录</h2><p>本期 ${escape(money(summary.value))}；上期 ${escape(money(summary.priorValue))}。以下展示前 50 条；完整记录在交互表格与 CSV 导出中。</p>${table(['证券 / CUSIP','状态','上期数量','本期数量','本期申报价值 USD'],summary.rows.slice(0,50).map(r=>[r.ticker?link('/hold/companies/'+r.ticker,r.displaySymbol+' · '+r.displayName)+'<br>'+escape(r.name+' · '+r.cusip+' · '+r.securityClass):escape(r.name+' · '+r.cusip+' · '+r.securityClass),escape(labels[r.state]),escape(r.priorShares),escape(r.shares),escape(money(r.value))]))}</section>`;
    }).join('');
    add(`/hold/institutions/${f.id}`,`${f.profile.name} · 两季 13F 持仓`,`<p>${link(reportPath(f.id,true),f.profile.person+' · 两季仓位图')}</p><p>${escape(fund.entityName)} · CIK ${escape(fund.cik)}</p><p>${escape(f.profile.intro)}</p><p>本期 ${escape(f.currentReportDate)}，提交于 ${escape(f.filingDate)}；上期 ${escape(f.previousReportDate)}，提交于 ${escape(f.previousFilingDate)}。</p>${sources([...(fund.current?.sources||[]),...(fund.previous?.sources||[])])}${sections}`,fund.fetchedAt,reportDescription(f,false));
  }
  for(const c of index.companies){
    const {intro,summary}=companyResearch(c,index.currentReportDate);
    const {html,citation}=companyFilingTable(c.holders,filings);
    add(`/hold/companies/${c.symbol}`,`${c.symbol} ${c.name} · 机构持仓与披露`,
      `<p>${escape(summary)}</p>${intro?`<p>${escape(intro)}</p>`:''}`+
      `<p>仅统计样本机构申报的股票与 ETF，期权在机构详情分列。${escape(filingNote)}</p>${html}`+
      `<p>${c.profileHref?link(c.profileHref,'公司档案、财报与相关研究'):'本站暂未收录该公司的完整档案。'+link('/stocks?view=companies','浏览已有公司研究')}</p>`,
      index.fetchedAt,holdDescription(index,'company',c),{about:{'@type':'Thing',name:c.name,identifier:c.symbol},citation});
  }
  add('/hold/celebrities','政商人物公开披露',list(people.people.map(p=>`${link('/hold/people/'+p.id,p.name)} · ${escape(p.periodLabel)}：${escape(p.summary)}`)),people.verifiedAt);
  for(const p of people.people){
    const records=p.records?.length?table(['项目','日期','方向','原始金额区间','说明','来源'],p.records.map(r=>[escape(r.name),escape(r.date),escape(r.direction),escape(r.amount),escape(r.note),link(r.url,'原件')])):p.holdings?.length?table(['证券','股数','申报价值 USD','权重 %'],p.holdings.map(r=>[escape(r.ticker+' '+r.name),escape(r.shares),escape(r.value),escape(r.pct)])):'';
    add('/hold/people/'+p.id,p.name+' · '+p.periodLabel,`<p>${escape(p.summary)}</p><p>${escape(p.source)}；核对于 ${escape(people.verifiedAt)}。</p>${sources(p.sources)}${records}`,people.verifiedAt,p.name+' · '+p.periodLabel+'。 '+p.summary);
  }
  add('/hold/activity','七巨头 Form 4 公开动态',`<p>非衍生证券交易，交易类型分列；缺失价格不记为零。历史起点 ${escape(actions.historyStart)}；检查于 ${escape(actions.lastCheckedAt)}。</p>${table(['公司','申报人','交易日','提交日','类型','数量','每股价格 USD','来源'],actions.events.slice(0,100).map(e=>[link('/hold/companies/'+e.companyTicker,e.companyTicker),escape(e.ownerName),escape(e.transactionDate),escape(e.filingDate),escape(e.typeLabel),escape(e.shares),escape(e.price),link(e.sourceUrl,'SEC 原件')]))}<p>显示前 100 条，交互页可筛选与导出全部 ${actions.events.length} 条。</p>`,actions.generatedAt);
  const matrix=magSevenMatrix(index).map(({fund,cells})=>[link(reportPath(fund.id,false),fund.profile.name),...cells.map(cell=>escape(cellText(cell,'weight')))]);
  add('/hold/mag7','七巨头机构持仓、公开投资与合作','<p>'+quarter(index.currentReportDate)+' · 股票及 ETF 组合内仓位，谷歌合并 A 类与 C 类股。</p>'+
    table(['申报主体',...MAG_SEVEN],matrix)+strategic.companies.map(c=>`<section><h2>${escape(c.id+' · '+c.name)}</h2><p>${escape(c.date+' · '+c.headline)}</p><p>${escape(c.note)}</p>${list(c.relationships.map(r=>`${escape(r.target+' · '+r.type+'：'+r.detail)} ${link(r.url,r.source)}`))}${index.companies.some(company=>company.symbol===c.id)?link('/hold/companies/'+c.id,'机构持仓与公司动态'):link('/hold/companies','暂未收录该证券持仓，浏览公司反查')}</section>`).join(''),[strategic.checkedAt,index.fetchedAt.slice(0,10)].sort().at(-1));
  const d=trump.data;
  add('/hold/trump','特朗普公开资产、交易与项目披露',`<p>资料核对于 ${escape(d.verifiedAt)}；各报告日期分别保留，不汇总为实时净资产。</p>${list(d.assets.map(a=>`<h2>${escape(a.label+' · '+a.value)}</h2><p>${escape(a.desc)}</p>${link(a.source,a.sourceLabel)}`))}<h2>${escape(d.transactions.period)}</h2><p>${escape(d.transactions.source)}</p>${table(['方向','证券','区间','日期及页码'],['topBuys','topSells'].flatMap(k=>d.transactions[k].map(r=>[escape(k==='topBuys'?'买入':'卖出'),escape(r.ticker+' '+r.name),escape(r.value.replace(/<br>/g,'')),link(trump.sources.transactions+'#page='+r.page,r.note)])))}<h2>企业公开动态</h2>${list(d.whitehouseDeals.map(r=>`<h3>${escape(r.company+' · '+r.date)}</h3><p>${escape(r.desc)}</p>${link(r.source,'官方公告')}`))}`,d.verifiedAt);
  add('/hold/methodology','公开披露口径与更新方法',`<p>${definitions}</p><p>本地保留 SEC 原始 XML、SHA-256 与聚合核验结果；季度采集先验证金额、数量及修订类型再替换快照。Form 4 保留原始 XML，采集失败保留上次记录与各公司的成功时点。人工摘录保留来源与核对日期。浏览器使用共享静态数据，无逐用户上游轮询。</p><p>${link('/learn/stocks','学习读财报')} · ${link('https://www.wise-invest.org/anthology','股东信、演讲与智慧文集')}</p>`,null);
  return pages.map(page=>{
    const [,,section,id]=page.path.split('/');
    const f=id&&index.funds.find(fund=>fund.id===id);
    const description=page.description===definitions?holdDescription(index,section||'home'):page.description;
    const filing = f && ['institutions','celebrities'].includes(section) ? filings.get(f.id) : null;
    const citation=filing?reportCitations(filing.entityName,filing.reports):page.evidence?.citation;
    const about=f&&section==='celebrities'?{'@type':'Person',name:personName(f)}:f&&section==='institutions'?{'@type':'Organization',name:f.profile.entity}:page.evidence?.about;
    const body=nav+'<h1>'+escape(page.heading)+'</h1>'+page.body+'<p>'+definitions+'</p><p>'+
      link('/hold/methodology','口径与更新')+' · '+link(anthologyHref(f?.id||(section==='people'?id:null)),'智慧文集')+'</p>';
    return {...page,body,description,structured:{
      '@context':'https://schema.org','@type':about?'WebPage':'CollectionPage',
      name:page.heading,description,url:SITE_ORIGIN+page.path,inLanguage:'zh-CN',
      ...(page.updatedAt?{dateModified:page.updatedAt}:{}),...(about?{about}:{}),
      ...(citation?.length ? {citation} : {}),
    }};
  });
}

export async function holdSitemapEntries(){
  const [index,disclosures,actions,strategic,trump]=await Promise.all(['index','disclosures','actions','strategic','trump'].map(read));
  return [
    ...['/hold','/hold/institutions','/hold/common','/hold/companies',...namedFunds(index).map(f=>reportPath(f.id,true)),...index.funds.map(f=>'/hold/institutions/'+f.id),...index.companies.map(c=>'/hold/companies/'+c.symbol)].map(route=>({route,lastmod:index.fetchedAt.slice(0,10)})),
    ...['/hold/celebrities',...disclosures.people.map(p=>'/hold/people/'+p.id)].map(route=>({route,lastmod:disclosures.verifiedAt})),
    {route:'/hold/activity',lastmod:actions.generatedAt?.slice(0,10)},
    {route:'/hold/mag7',lastmod:[strategic.checkedAt,index.fetchedAt.slice(0,10)].sort().at(-1)},
    {route:'/hold/trump',lastmod:trump.data.verifiedAt},
    {route:'/hold/methodology',lastmod:null},
  ];
}
