import { useState } from 'react';
import { Arrow, Dialog } from '../src/platform/PlatformUI.jsx';
import { VIEWS, NAMES, METRICS } from './stock-content.js';
import { Icon, Note, Segments } from './StockPrimitives.jsx';
import CompanyDialog from './CompanyDialog.jsx';
import {EventDialog} from './EventsWorkspace.jsx';
import {MACRO_EVENTS} from './research-events.js';
import {useMarketDate} from './useCountdownClock.js';
import {eventTime} from './event-helpers.js';

export default function PreviewDialog({dialog,close,go,goSector,openCompany,openProfile,openMacro}) {
  if(dialog.type==='event')return <EventDialog event={dialog.event} zone={dialog.zone} close={close} go={go} openMacro={openMacro}/>;
  if(dialog.type==='model')return <ContentModel close={close} go={go}/>;
  if(dialog.type==='macro')return <MacroDialog metric={METRICS.find(x=>x.key===dialog.key)||METRICS[0]} close={close}/>;
  if(dialog.type==='story'){const {item}=dialog;return <Dialog title={item.category+' · 内容示例'} className="sp-dialog" onClose={close}><h3>{item.title}</h3><p>{item.text}</p><Note>这是栏目内容示意，非已发生的新闻；实际发布后保留原文、时间、后续更新与相关对象。</Note><div className="sp-actions"><button className="wt-button wt-primary" onClick={()=>item.sector?goSector(item.sector):go(item.destination)}>{item.label}<Arrow/></button>{item.symbol&&<button className="wt-button" onClick={()=>openCompany(item.symbol)}>查看 {item.symbol}</button>}</div></Dialog>;}
  if(dialog.type==='earnings'){const {company,status}=dialog;return <Dialog title={`${company.symbol} ${NAMES[company.symbol]} · ${status==='待发布'?'财报前瞻':'财报解读'}`} className="sp-dialog" onClose={close}><Note>状态与字段示意，未填入真实财报数据。</Note><dl className="sp-detail-grid"><div><dt>财务季度</dt><dd>—</dd></div><div><dt>发布时间 / 电话会议</dt><dd>待核实</dd></div><div><dt>营收 / EPS</dt><dd>—</dd></div><div><dt>指引与市场预期</dt><dd>—</dd></div></dl><h3>业务观察</h3><p>{company.metric}</p><Note>保留币种、单位、GAAP / Non-GAAP 口径、预期快照时点及公司 IR 原文。不同口径不计算“超预期”。</Note><div className="sp-actions"><button className="wt-button" onClick={()=>openCompany(company.symbol)}>查看公司</button><button className="wt-button wt-primary" onClick={()=>goSector(company.sector)}>进入相关赛道<Arrow/></button></div></Dialog>;}
  return <CompanyDialog key={dialog.symbol} symbol={dialog.symbol} initialTab={dialog.tab} event={dialog.event} close={close} goSector={goSector} openProfile={openProfile}/>;
}


function ContentModel({close,go}) {
 return <Dialog title="美股板块 · 内容模型" className="sp-dialog sp-model-dialog" onClose={close}>
  <p className="sp-dialog-lead">以信息流为入口，围绕事件、公司与赛道积累内容，再留下可验证的观察。</p>
  <div className="sp-model-flow"><div className="sp-model-row"><span>内容来源</span><div><b>官方宏观发布</b><b>公司公告与财报</b><b>产业与公司新闻</b><b>行情与披露持仓</b></div></div><div className="sp-model-arrow" aria-hidden="true">↓</div><div className="sp-model-core"><b>同一事件 · 同一公司 · 同一赛道</b><p>时间与出处 → 关联资料 → 研究问题 → 后续验证</p></div><div className="sp-model-arrow" aria-hidden="true">↓</div><div className="sp-model-row"><span>六个栏目</span><div>{VIEWS.map(([key,label])=><button key={key} onClick={()=>go(key)}><Icon type={key}/>{label}<Arrow/></button>)}</div></div></div>
  <div className="sp-model-relations"><div><b>公司档案</b><p>业务 ↔ 财报 ↔ 新闻 ↔ 国内基金</p></div><div><b>统一事件日历</b><p>宏观 + 财报 + 电话会 + 交易安排</p></div><div><b>持续观察</b><p>已知事实 → 研究问题 → 验证条件</p></div></div>
  <div className="sp-actions"><button className="wt-button" onClick={()=>go('companies',{symbol:'MU'})}>从美光走一遍<Arrow/></button><button className="wt-button" onClick={()=>go('events')}>打开事件日历<Arrow/></button></div>
  <Note>部分来源为手动快照，观察为未发布底稿；导航与阅读路径已串联，完整数据覆盖仍在补充。</Note>
 </Dialog>;
}

function MacroDialog({metric,close}) {
  const today=useMarketDate();
  const [stage,setStage]=useState('公布前');
  const next=MACRO_EVENTS.find(e=>e.metric===metric.key&&(e.endDate||e.date)>=today);
  return <Dialog title={metric.name} className="sp-dialog" onClose={close}><Segments items={['公布前','公布后','历史记录']} label="宏观事件阶段" value={stage} onChange={setStage}/><Note>日程与数值分开核验；实际值、预期及历史修订尚未接入。</Note><dl className="sp-detail-grid"><div><dt>下一次已收录安排</dt><dd>{next?eventTime(next):'尚未收录'}{next?.referencePeriod&&<small> · {next.referencePeriod}</small>}</dd></div><div><dt>原始发布机构</dt><dd>{metric.agency}</dd></div><div><dt>{stage==='公布前'?'市场预期':'实际值 / 预期'}</dt><dd>—</dd></div><div><dt>{stage==='历史记录'?'初值 / 最新修订':'前值 / 修订值'}</dt><dd>—</dd></div></dl><h3>{stage==='公布前'?'发布前看什么':stage==='公布后'?'数据出来后怎么看':'历史记录保留什么'}</h3><p>{stage==='历史记录'?'每次发布独立留档，保留当时的预期、初值与后续修订，不用新值覆盖旧记录。':metric.focus}</p>{next&&<a className="wt-text-button" href={next.url} target="_blank" rel="noreferrer">官方发布日程<Arrow external/></a>}<Note>事实、预期差、市场反应与 Wise 解读分开展示，保留各自时间与出处。</Note></Dialog>;
}

