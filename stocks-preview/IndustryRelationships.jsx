import {stockViewHref} from './stock-routing.js';
import {useState} from 'react';
import {Arrow,Dialog} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Icon} from './StockPrimitives.jsx';
import {INDUSTRIES,CHAIN_RELATIONS,CHAIN_IMPORTED_ON,industryFor,industryCompany,companyProfileSymbol,companyIndustryRoles,relationsForModule} from './industry-catalog.js';
import './industry-relationships.css';

const evidenceLabels={verified:'原始披露',reported:'报道',inference:'研究推断'};
function CompanyChip({company,onInspect}) {
 if(!company)return null;
 const symbol=companyProfileSymbol(company);
 return <button className="ir-company" onClick={()=>onInspect(company)}>
  <CompanyMark symbol={symbol||company.nameEn||company.name}/><span><b>{company.name}</b><small>{(!company.ticker||company.ticker==='N/A')?'源资料未列交易代码':company.ticker}</small></span><Arrow/>
 </button>;
}
function CompanyResearch({company,onClose,onCompany}) {
 const symbol=companyProfileSymbol(company);
 return <Dialog title={`${company.name} · 产业资料`} onClose={onClose} className="sp-company-dialog ir-dialog">
  <p className="ir-caption">{company.nameEn} · {company.country}{company.exchange&&` · ${company.exchange}`} · {(!company.ticker||company.ticker==='N/A')?'源资料未列交易代码，不提供股票报价':`源资料代码 ${company.ticker}`}</p>
  <p className="ir-company-role">{company.chainRole}</p>
  <div className="ir-role-tags">{company.products?.map(p=><span key={p}>{p}</span>)}</div>
  {company.buyers?.length>0&&<p className="ir-caption">客户类别：{company.buyers.join('、')}（研究框架）</p>}
  <ResearchLists metrics={company.keyVariables} invalidations={company.invalidationSignals}/>
  <p className="ir-footnote">CHAIN 人工研究资料，未提供统一资料时点；{CHAIN_IMPORTED_ON} 接入不代表资料更新。业务与上市状态需按公司最新披露核对。客户类别不等于已确认订单关系。</p>
  {symbol?(onCompany?<button className="wt-button wt-primary" onClick={()=>{onClose();onCompany(symbol);}}>查看 {symbol} 公司档案、财报与资讯<Arrow/></button>:<a className="ir-profile-link" href={stockViewHref('companies',{symbol})}>查看 {symbol} 公司档案<Arrow/></a>):<p className="ir-caption">此主体未纳入本站股票覆盖；仅提供产业资料，保留源代码与市场边界。</p>}
 </Dialog>;
}
function ResearchLists({metrics=[],invalidations=[]}) {
 return <div className="ir-research-lists"><div><h4><Icon type="chart"/>跟踪什么</h4><ul>{metrics.map(v=><li key={v}>{v}</li>)}</ul></div><div><h4><Icon type="shield"/>哪些变化需要重看</h4><ul>{invalidations.map(v=><li key={v}>{v}</li>)}</ul></div></div>;
}
function RelationRows({rows,onInspect}) {
 const ai=industryFor('ai_chip');
 return <div className="ir-relations">{rows.map(row=><article key={row.id}>
  <div className="ir-relation-pair"><CompanyChip company={industryCompany(ai,row.fromCompanyId)} onInspect={onInspect}/><span className="ir-connection">{row.label}<Arrow/></span><CompanyChip company={industryCompany(ai,row.toCompanyId)} onInspect={onInspect}/></div>
  <div className="ir-relation-evidence"><b>{row.product}</b><p>{row.evidence.note}</p><a href={row.evidence.url} target="_blank" rel="noreferrer">{row.evidence.publisher} · {row.evidence.date}<Arrow external/></a><small>{evidenceLabels[row.evidence.level]} · {row.evidence.title}</small></div>
 </article>)}</div>;
}

export default function IndustryRelationships({sectorId,onCompany}) {
 const industry=industryFor(sectorId);
 const [moduleId,setModuleId]=useState(sectorId==='ai_chip'?'compute':industry?.modules[0].id);
 const [expanded,setExpanded]=useState(false),[allRelations,setAllRelations]=useState(false),[allCompanies,setAllCompanies]=useState(false),[query,setQuery]=useState(''),[company,setCompany]=useState(null);
 if(!industry)return null;
 const module=industry.modules.find(m=>m.id===moduleId)||industry.modules[0],detail=module.detail;
 const related=module.companyIds.map(id=>industryCompany(industry,id)).filter(Boolean);
 const relations=relationsForModule(industry,module,allRelations);
 const found=industry.companies.filter(c=>`${c.name} ${c.nameEn} ${c.ticker} ${c.products?.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()));
 return <section className={`ir-workspace wt-tone-${industry.tone}`} aria-label={industry.label}>
  <div className="sp-section-line"><h3><Icon type={industry.icon}/>{industry.label}</h3><span>{industry.modules.length} 个环节 · {industry.companies.length} 家主体</span></div>
  <div className="ir-stages" role="group" aria-label={`${industry.label}环节`}>{industry.modules.map(m=><button key={m.id} aria-pressed={m.id===module.id} onClick={()=>{setModuleId(m.id);setExpanded(false);setAllCompanies(false);}}><span>{m.index}</span><b>{m.label==='CAPEX'?'需求与预算':m.label}</b><Arrow/></button>)}</div>
  <div className="ir-context"><div><b>{module.question}</b><p>{module.summary}</p></div><div><span className="ir-caption">关键约束</span><p>{module.bottleneck}</p></div></div>
  {module.path&&<ol className="ir-storage-flow" aria-label={`${module.label}业务流程`}>{module.path.split(' → ').map((part,i)=><li key={part}><span>{String(i+1).padStart(2,'0')}</span><b>{part}</b></li>)}</ol>}
  <details className="ir-detail"><summary>理解这个环节：产品、传导与观察指标</summary>
   <p>{detail.definition||detail.memoryHook}</p>
   <ol className="ir-mechanism">{detail.mechanism?.map(item=><li key={item.label}><b>{item.label}</b><span>{item.detail}</span></li>)}</ol>
   {detail.applications?.length>0&&<p>应用场景：{detail.applications.join('、')}</p>}
   {(detail.demandDrivers||detail.demandSignals)?.length>0&&<p>需求线索：{(detail.demandDrivers||detail.demandSignals).join('、')}</p>}
   {(module.products||detail.products||detail.forms)?.length>0&&<div className="ir-product-list">{(module.products||detail.products||detail.forms).map(p=><details key={p.id||p.label}><summary>{p.label}</summary><p>{p.plainLanguage||p.detail}</p>{p.job&&<p>{p.job}</p>}{p.bottleneck&&<p>关键约束：{p.bottleneck}</p>}{p.signals&&<p>观察：{p.signals.join('、')}</p>}{p.companyIds&&<div className="ir-company-list">{p.companyIds.map(id=><CompanyChip key={id} company={industryCompany(industry,id)} onInspect={setCompany}/>)}</div>}</details>)}</div>}
   <ResearchLists metrics={detail.watchMetrics} invalidations={detail.invalidations}/>
  </details>
  <div className="sp-section-line"><h3>环节中的公司</h3><span>产业角色 · 不代表已确认供货</span></div>
  <div className="ir-company-list">{(allCompanies?related:related.slice(0,8)).map(c=><CompanyChip key={c.id} company={c} onInspect={setCompany}/>)}</div>
  {related.length>8&&<button className="wt-text-button ir-more" aria-expanded={allCompanies} onClick={()=>setAllCompanies(!allCompanies)}>{allCompanies?'收起公司':`查看全部 ${related.length} 家环节公司`}<Arrow/></button>}
  <div className="sp-section-line"><h3>原始关系证据</h3>{sectorId==='ai_chip'&&<button className="wt-text-button" aria-pressed={allRelations} onClick={()=>{setAllRelations(!allRelations);setExpanded(false);}}>{allRelations?'只看当前环节公司':'查看全部 28 条关系'}<Arrow/></button>}</div>
  {relations.length?<><p className="ir-caption">{allRelations?'AI 全链条':sectorId==='memory'?'HBM 产品相关':'涉及当前环节公司的'} {relations.length} 条证据；具体产品、方向和日期以逐条披露为准。</p><RelationRows rows={expanded?relations:relations.slice(0,2)} onInspect={setCompany}/>{relations.length>2&&<button className="wt-text-button ir-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起联系':`展开其余 ${relations.length-2} 条联系`}<Arrow/></button>}</>:<p className="ir-caption">源资料未收录这一环节的双方关系证据。以上为业务框架与相关主体，不据此认定客户、供应商或订单。</p>}
  <details className="ir-detail ir-directory"><summary>查找全部 {industry.companies.length} 家产业主体</summary><label>公司、交易代码或产品<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="输入名称或代码"/></label><p className="ir-caption">找到 {found.length} 家 · 源资料含非美股与未列交易代码的主体</p><div className="ir-company-list">{found.map(c=><CompanyChip key={c.id} company={c} onInspect={setCompany}/>)}</div></details>
  <p className="ir-footnote">整理自 CHAIN 结构化研究；公司资料无统一时点，关系保留原出处及日期。流程不代表实时订单、份额或独家供应。</p>
  <div className="ir-tool-links"><span>接着做</span><a href="/tools?view=stocks">核算交易费用<Arrow/></a><a href="/tools?view=risk">按风险预算测算数量<Arrow/></a><a href="/tools?view=paths&category=stocks">查看购买渠道<Arrow/></a></div>
  {company&&<CompanyResearch company={company} onClose={()=>setCompany(null)} onCompany={onCompany}/>}
 </section>;
}

export function CompanyIndustryContext({symbol,onSector}) {
 const [company,setCompany]=useState(null);
 const roles=companyIndustryRoles(symbol);
 if(!roles.length)return null;
 const ids=INDUSTRIES[0].companies.filter(c=>c.ticker===symbol).map(c=>c.id);
 const relations=CHAIN_RELATIONS.filter(r=>ids.includes(r.fromCompanyId)||ids.includes(r.toCompanyId));
 return <section className="ir-company-context"><div className="sp-section-line"><h3>这家公司处在哪一环</h3></div>
  {roles.map(({industry,company:entry,modules})=><div className="ir-company-industry" key={industry.id}><button className="wt-text-button" onClick={()=>onSector(industry.id)}>{industry.label}<Arrow/></button><p>{entry.chainRole}</p><div className="ir-role-tags">{modules.map(m=><span key={m.id}>{m.title}</span>)}</div></div>)}
  {relations.length>0&&<RelationRows rows={relations.slice(0,2)} onInspect={setCompany}/>}
  {company&&<CompanyResearch company={company} onClose={()=>setCompany(null)}/>}
 </section>;
}
