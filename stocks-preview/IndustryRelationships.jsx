import {useState} from 'react';
import {Arrow} from '../src/platform/PlatformUI.jsx';
import {CompanyMark} from './StockPrimitives.jsx';
import {AI_STAGES,STORAGE_PRODUCTS,INDUSTRY_RELATIONS} from './industry-data.js';
import './industry-relationships.css';

function CompanyLink({symbol,onCompany}) {
 return onCompany?<button className="ir-company" onClick={()=>onCompany(symbol)}><CompanyMark symbol={symbol}/><b>{symbol}</b><Arrow/></button>:<a className="ir-company" href={`/stocks?view=companies&symbol=${symbol}`}><CompanyMark symbol={symbol}/><b>{symbol}</b><Arrow/></a>;
}
function RelationRows({rows,onCompany}) {
 return <div className="ir-relations">{rows.map(row=><article key={row.id}>
  <div className="ir-relation-pair"><CompanyLink symbol={row.from} onCompany={onCompany}/><span className="ir-connection">{row.label}<Arrow/></span><CompanyLink symbol={row.to} onCompany={onCompany}/></div>
  <div className="ir-relation-evidence"><b>{row.product}</b><p>{row.evidence.note}</p><a href={row.evidence.url} target="_blank" rel="noreferrer">{row.evidence.publisher} · {row.evidence.date}<Arrow external/></a></div>
 </article>)}</div>;
}

export default function IndustryRelationships({sectorId,onCompany}) {
 const storage=sectorId==='memory';
 const [stageId,setStageId]=useState('compute'),[productId,setProductId]=useState('hbm'),[expanded,setExpanded]=useState(false);
 if(!['ai_chip','memory'].includes(sectorId))return null;
 const stage=AI_STAGES.find(s=>s.id===stageId),product=STORAGE_PRODUCTS.find(p=>p.id===productId);
 const symbols=storage?product.symbols:stage.symbols;
 // A company participating in this product is not evidence of a relationship for that product.
 const relations=INDUSTRY_RELATIONS.filter(r=>storage
  ?productId==='hbm'&&r.id==='micron-to-nvidia-hbm3e'
  :symbols.includes(r.from)||symbols.includes(r.to));
 return <section className="ir-workspace" aria-label={storage?'存储产业关系':'AI 产业关系'}>
  <div className="sp-section-line"><h3>产业关系</h3><span>点击环节，看公司与业务联系</span></div>
  {storage?<>
   <div className="wt-tabs ir-product-tabs" role="group" aria-label="存储产品">{STORAGE_PRODUCTS.map(p=><button key={p.id} aria-pressed={p.id===productId} onClick={()=>{setProductId(p.id);setExpanded(false);}}>{p.label}</button>)}</div>
   <div className="ir-context"><div><b>{product.kicker}</b><p>{product.summary}</p></div><div><span className="ir-caption">继续观察</span><p>{product.bottleneck}</p></div></div>
   <ol className="ir-storage-flow" aria-label={`${product.label} 业务流程`}>{product.path.split(' → ').map((part,i)=><li key={part}><span>{String(i+1).padStart(2,'0')}</span><b>{part}</b></li>)}</ol>
  </>:<>
   <div className="ir-stages" role="group" aria-label="AI 产业环节">{AI_STAGES.map(s=><button key={s.id} aria-pressed={s.id===stageId} onClick={()=>{setStageId(s.id);setExpanded(false);}}><span>{s.index}</span><b>{s.shortTitle==='CAPEX'?'需求与预算':s.shortTitle}</b><Arrow/></button>)}</div>
   <div className="ir-context"><div><b>{stage.question}</b><p>{stage.description}</p></div><div><span className="ir-caption">继续观察</span><p>{stage.bottleneck}</p></div></div>
  </>}
  <div className="ir-company-list"><span className="ir-caption">相关公司</span>{symbols.map(symbol=><CompanyLink key={symbol} symbol={symbol} onCompany={onCompany}/>)}</div>
  {relations.length>0&&<div className="sp-section-line"><h3>有依据的公司联系</h3><span>按原始披露核对</span></div>}
  {relations.length?<><RelationRows rows={expanded?relations:relations.slice(0,2)} onCompany={onCompany}/>{relations.length>2&&<button className="wt-text-button ir-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起联系':`展开其余 ${relations.length-2} 条联系`}<Arrow/></button>}</>:<p className="ir-caption">该环节暂未收录具体双方关系，可从公司档案继续查看财报与业务。</p>}
  <p className="ir-footnote">环节连线表示业务流程；公司联系以所列披露为据，不表示当前订单、份额或独家供应。整理自 CHAIN。</p>
  <div className="ir-tool-links"><span>接着做</span><a href="/tools?view=stocks">核算交易费用<Arrow/></a><a href="/tools?view=risk">按风险预算测算数量<Arrow/></a><a href="/tools?view=paths">查看购买渠道<Arrow/></a></div>
 </section>;
}

export function CompanyIndustryContext({symbol,onSector}) {
 const stages=AI_STAGES.filter(s=>s.symbols.includes(symbol));
 const products=STORAGE_PRODUCTS.filter(p=>p.symbols.includes(symbol));
 const relations=INDUSTRY_RELATIONS.filter(r=>r.from===symbol||r.to===symbol);
 if(!stages.length&&!products.length)return null;
 return <section className="ir-company-context"><div className="sp-section-line"><h3>这家公司处在哪一环</h3><button className="wt-text-button" onClick={()=>onSector(!stages.length||['MU','SNDK','SIMO','RMBS'].includes(symbol)?'memory':'ai_chip')}>展开产业关系<Arrow/></button></div>
  <div className="ir-role-tags">{stages.map(s=><span key={s.id}>{s.title}</span>)}{products.slice(0,3).map(p=><span key={p.id}>{p.label}</span>)}</div>
  {relations.length>0&&<RelationRows rows={relations.slice(0,2)}/>}
 </section>;
}
