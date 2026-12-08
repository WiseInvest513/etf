import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Icon} from './StockPrimitives.jsx';
import {companyName} from './company-directory.js';
import {getEarningsPlaybook} from './earnings-playbook-model.js';
import catalog from './taxonomy.json';
import './earnings-study.css';

const SCOPE={company:'公司阅读提纲',sector:'赛道阅读提纲',general:'通用阅读提纲'};
const companySectors=new Map(catalog.companies.map(company=>[company.symbol,company.primary_sector_id]));

export function EarningsFocus({symbol,sector}) {
  const playbook=getEarningsPlaybook(symbol,sector);
  return <section className="sp-earnings-study sp-study-focus" aria-label="本期财报阅读主线">
    <div className="sp-study-eyebrow"><Icon type="observations"/><b>{playbook.label}</b><span>{SCOPE[playbook.scope]} · 待验证</span></div>
    <h3>这次财报，先看什么？</h3><p>{playbook.thesis}</p>
  </section>;
}

export function EarningsQuestions({symbol,sector}) {
  const playbook=getEarningsPlaybook(symbol,sector);
  return <section className="sp-earnings-study sp-study-checklist">
    <div className="sp-section-line"><h3>三条经营线索，逐项核验</h3><span>展开查看逻辑与验证方法</span></div>
    <div className="sp-study-checkpoints">{playbook.checkpoints.map((point,index)=><details key={symbol+point.title}>
      <summary><span className="sp-study-number">0{index+1}</span><span><b>{point.title}</b><small>看什么 · {point.metric}</small></span><span className="sp-study-expand" aria-hidden="true">＋</span></summary>
      <dl><div><dt>为什么看</dt><dd>{point.why}</dd></div><div><dt>如何验证</dt><dd>{point.verify}</dd></div><div className="sp-study-caution"><dt>避免误读</dt><dd>{point.pitfall}</dd></div></dl>
    </details>)}</div>
    <p className="sp-study-caption">以上是阅读问题，尚未形成对本期业绩的判断；仅核对公司实际披露的适用指标。</p>
  </section>;
}

export function EarningsBriefing({events,onOpen}) {
  const seen=new Set();
  const candidates=events.filter(event=>{if(seen.has(event.symbol))return false;seen.add(event.symbol);return true;})
    .map(event=>({event,playbook:getEarningsPlaybook(event.symbol,companySectors.get(event.symbol))}))
    .filter(item=>item.playbook.scope!=='general');
  const rows=candidates.filter(item=>item.playbook.scope==='company').concat(candidates.filter(item=>item.playbook.scope==='sector')).slice(0,3);
  if(!rows.length)return null;
  return <Panel className="sp-earnings-study sp-study-briefing" title="本期研究线索" icon="🔎" action={<span className="sp-study-caption">对应当前日期与筛选 · 阅读提纲</span>}>
    <div className="sp-study-briefing-grid">{rows.map(({event,playbook})=>{const name=companyName(event.symbol)!==event.symbol?companyName(event.symbol):event.name;return <article key={event.symbol}>
      <button className="sp-study-company" onClick={()=>onOpen(event.symbol,'earnings',event)}><CompanyMark symbol={event.symbol}/><span><b>{event.symbol}{name&&name!==event.symbol?` · ${name}`:''}</b><small>{event.date} 美东 · {event.eventType==='call'?'电话会议':event.session==='before'?'盘前':event.session==='after'?'盘后':'时段待定'}</small><small>{event.confirmation==='confirmed'?'官方确认':'日历估计'}{event.dataStatus==='stale'?' · 历史快照待更新':''}</small></span><Arrow/></button>
      <p>{playbook.thesis}</p><div className="sp-study-topics">{playbook.checkpoints.map(point=><span key={point.title}>{point.title}</span>)}</div>
      <button className="wt-text-button" onClick={()=>onOpen(event.symbol,'earnings',event)}>查看指标与验证方法<Arrow/></button>
    </article>;})}</div>
    <p className="sp-study-caption">优先展示已有公司提纲，其余采用所属赛道提纲；这里的关注点不代表本期结果或投资评级。</p>
  </Panel>;
}

export function EarningsReviewGuide() {
  return <details className="sp-earnings-study sp-study-review-guide"><summary><Icon type="learn"/><span><b>复盘怎么读</b><small>预期差 → 经营质量 → 下一季验证</small></span><span className="sp-study-expand" aria-hidden="true">＋</span></summary>
    <ol className="sp-study-path"><li><span className="sp-study-number">01</span><div><b>先对齐比较对象</b><p>核对财季、币种、GAAP 或调整后口径。EPS 高于预期，只回答该指标是否超过这份预期。</p></div></li><li><span className="sp-study-number">02</span><div><b>追问利润从哪里来</b><p>对照收入、利润率与股数，再检查回购、税项和一次性收益；最后看经营现金流能否支持利润。</p></div></li><li><span className="sp-study-number">03</span><div><b>留下下次核验的问题</b><p>分开记录管理层指引和市场预期，明确下一季要验证的业务指标。日常涨跌不代替财报后的股价反应。</p></div></li></ol>
  </details>;
}
