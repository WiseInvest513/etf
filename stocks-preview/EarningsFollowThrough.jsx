import {useState} from 'react';
import {stockViewHref} from './stock-routing.js';
import {Arrow} from '../src/platform/PlatformUI.jsx';
import {learningHref} from '../src/learn/learning-content.js';
import {earningsFollowup,earningsChecklist} from './earnings-followup-model.js';
import {companyBusinessTerms,matchEarningsResources,businessTermUrl,officialBusinessResource} from './earnings-resource-model.js';
import catalog from './taxonomy.json';
import './earnings-study.css';

const KIND={company:'公司研究',industry:'产业阅读',method:'产品方法'};

export default function EarningsFollowThrough({symbol,sector,related=[],holdingState,onFunds,onSector}) {
  const [copyState,setCopyState]=useState('');
  const [showTemplate,setShowTemplate]=useState(false);
  const points=earningsFollowup(symbol,sector?.id);
  const terms=companyBusinessTerms(symbol,catalog.sectors);
  const resources=matchEarningsResources(symbol,terms.map(term=>term.id),undefined,related.length>1?['overlap','fund-exposure','price-nav']:undefined);
  const official=officialBusinessResource(symbol);
  const access=holdingState.data?.access;
  const scope=holdingState.loading?'持仓快照读取中。':holdingState.error||`仅检索当前权限可见的 ${access?.visible_count??holdingState.data?.funds?.length??0} 只基金${access?.locked_count?`，另有 ${access.locked_count} 只受权限限制`:''}。`;
  const available=!holdingState.loading&&!holdingState.error;
  const profileUrl=new URL(stockViewHref('companies',{symbol,tab:'earnings'}),window.location.origin).href;
  const template=earningsChecklist({symbol,sectorId:sector?.id,related:available?related:[],fundScope:scope,resources,profileUrl});
  const copy=async()=>{
    try{await navigator.clipboard.writeText(template);setCopyState('跟踪清单已复制，可粘贴后填写。');}
    catch{setShowTemplate(true);setCopyState('复制未成功，请在下方选中清单手动复制。');}
  };
  return <section className="sp-earnings-study sp-study-followthrough" aria-label="财报后续跟踪">
    <div className="sp-section-line sp-study-next-heading"><h3>读完之后，下一季继续验证</h3><button className="wt-button" onClick={copy}>复制跟踪清单<Arrow/></button></div>
    <p className="sp-study-caption sp-study-next-intro">先记录本季变化与公司指引，再用下一次披露检验。以下是待核对的问题，不代表经营已改善或恶化。</p>
    <div className="sp-study-follow-grid">
      <ol className="sp-study-next-list">{points.map((point,index)=><li key={point.title}><span className="sp-study-number">0{index+1}</span><div><b>{point.title}</b><p>{point.next}</p></div></li>)}</ol>
      <aside className="sp-study-fund-follow" aria-label="关联产品核对">
        <h4>哪些产品需要一起核对</h4>
        {available&&related.length>0?<><p>可见快照中有 <b>{related.length} 只</b>基金披露持有 {symbol}。</p><ul>{related.slice(0,2).map(f=><li key={f.code}><a href={`/fund/${f.code}`}><b>{f.name}</b><Arrow/></a><span>{f.code} · 占净值 {f.weight.toFixed(2)}%</span><small>持仓报告期 {f.reportDate||'未提供'}</small></li>)}</ul></>:<p>{holdingState.loading?'正在读取已有持仓快照…':holdingState.error||`可见快照暂未匹配到 ${symbol}，不代表没有相关基金。`}</p>}
        <button className="wt-text-button" onClick={onFunds}>查看国内基金披露<Arrow/></button>
        <p className="sp-study-caption">核对自己持有的产品、最新报告期与重复持仓。历史披露不代表当前仓位，也不是你的个人持仓。</p>
        {available&&<small className="sp-study-fund-scope">{scope}</small>}
      </aside>
    </div>
    <details className="sp-study-template" open={showTemplate} onToggle={e=>setShowTemplate(e.currentTarget.open)}>
      <summary>查看可填写的跟踪清单<span className="sp-study-expand" aria-hidden="true">＋</span></summary>
      <p className="sp-study-caption">复制到自己的笔记中，按「本季事实 → 验证条件 → 下季证据」填写。未披露项保持空缺；公司指引与市场预期分开记录。</p>
      <textarea aria-label={`${symbol} 财报跟踪清单`} readOnly value={template} rows={9} onFocus={e=>e.target.select()}/>
    </details>
    <p className="sp-study-copy-state" role="status">{copyState}</p>
    <div className="sp-section-line"><h3>围绕 {symbol}，继续研究</h3><span>业务条目 → 相关阅读</span></div>
    {terms.length>0?<div className="sp-study-business-terms">{terms.slice(0,3).map(term=><a key={term.id} href={businessTermUrl(term)} onClick={e=>{if(onSector&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onSector(term.sectorId,term.id);}}}><span><b>{term.label}</b><small>{term.examples_and_scope}</small></span><Arrow/></a>)}</div>:<p className="sp-study-caption">这家公司的业务条目尚未收录，可先按原始财报的分部披露核对。</p>}
    <div className="sp-study-resource-list">
      {official&&<a href={official.url} target="_blank" rel="noreferrer"><span className="sp-study-resource-kind is-official">官方业务</span><div><b>{symbol} · {official.title}</b><p>{official.reason}</p><small>公司官方产品资料 · 非财报结果</small></div><Arrow external/></a>}
      {resources.map(item=><a key={item.id} href={learningHref(item.url)} target="_blank" rel="noopener noreferrer"><span className="sp-study-resource-kind">{KIND[item.match]}</span><div><b>{item.title}</b><p>{item.reason}</p><small>Wise Invest · {item.casePeriod ? `历史财报案例 ${item.casePeriod}` : item.published}</small></div><Arrow external/></a>)}
    </div>
    <p className="sp-study-caption">{!resources.some(item=>item.match==='company')?'暂未匹配到已核验的公司专属公开文章；上方产品方法用于理解基金关联。':''}主站访客阅读额度适用。业务条目来自研究目录，不代表当季收入或已验证的供应链关系。</p>
  </section>;
}
