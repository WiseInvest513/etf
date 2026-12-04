import { useState } from 'react';
import { Arrow, Panel } from '../src/platform/PlatformUI.jsx';
import { METRICS } from './stock-content.js';
import { Icon, Note, Segments, TextButton, WorkspaceHeading } from './StockPrimitives.jsx';
import {MACRO_EVENTS} from './research-events.js';
import {useMarketDate} from './useCountdownClock.js';
import {eventTime} from './event-helpers.js';
export {default as EarningsWorkspace} from './EarningsWorkspace.jsx';
export {default as SectorWorkspace} from './SectorWorkspace.jsx';

const METRIC_EMOJI={fomc:'🏛️',cpi:'🛒',ppi:'🏭',pce:'🧺',jobs:'👷',claims:'📋',gdp:'🌐',retail:'🛍️',pmi:'📊'};
const GROUP_TONE={'美联储':'purple','通胀':'amber','就业':'teal','增长':'blue'};

export function MacroWorkspace({openMacro,go}) {
  const [group,setGroup]=useState('全部');
  return <>
    <WorkspaceHeading title="宏观与美联储" description="事件日历 · 数据对照 · 后续解读" action={<a className="wt-text-button" href="https://chain.wise-invest.org/learn/macro" target="_blank" rel="noreferrer">宏观学习 <Arrow external/></a>}/>
    <div className="sp-list-toolbar"><Segments label="宏观分类" items={['全部','美联储','通胀','就业','增长']} value={group} onChange={setGroup}/><span className="sp-muted">已核对部分日程 · 数值待接入</span><TextButton onClick={()=>go('events',{kind:'macro'})}>统一事件日历<Arrow/></TextButton></div>
    <Panel className="sp-data-panel sp-table-panel">
      <div className="wt-table-scroll sp-table-scroll"><table className="wt-table sp-table sp-macro-table">
        <colgroup><col className="sp-col-metric"/><col className="sp-col-category"/><col className="sp-col-basis"/><col className="sp-col-value" span="3"/><col className="sp-col-schedule"/><col className="sp-col-action"/></colgroup>
        <thead><tr><th>指标 / 事件</th><th>分类</th><th>数据口径</th><th>实际</th><th>预期</th><th>前值</th><th>发布时间</th><th>详情</th></tr></thead>
        <tbody>{METRICS.filter(x=>group==='全部'||x.group===group).map(m=><tr key={m.key}>
          <td><div className="sp-macro-identity"><span className={`sp-macro-emoji wt-tone-${GROUP_TONE[m.group]}`} aria-hidden="true">{METRIC_EMOJI[m.key]}</span><div><button className="sp-row-title" onClick={()=>openMacro(m.key)}>{m.name}</button><small>{m.agency}</small></div></div></td>
          <td><span className={`sp-table-category wt-tone-${GROUP_TONE[m.group]}`}>{m.group}</span></td>
          <td>{m.unit}</td><td>—</td><td>—</td><td>—</td><td><MacroSchedule metric={m.key}/></td><td><TextButton onClick={()=>openMacro(m.key)}>查看 <Arrow/></TextButton></td>
        </tr>)}</tbody>
      </table></div>
    </Panel>
    <details className="sp-list-notes"><summary>发布状态与数据口径</summary><p>每次发布单独记录参考期、时区、预期来源与时点，以及初值和修订值。公布前、公布后与历史记录在事件详情中切换。</p></details>
    <div className="sp-reading-links"><a href="https://chain.wise-invest.org/learn/macro" target="_blank" rel="noreferrer"><Icon type="learn"/>从通胀数据到利率预期<Arrow external/></a><a href="/learn"><Icon type="learn"/>美股与宏观学习路线<Arrow/></a></div>
  </>;
}
function MacroSchedule({metric}){const today=useMarketDate();const e=MACRO_EVENTS.find(x=>x.metric===metric&&(x.endDate||x.date)>=today);return e?<><span>{eventTime(e)}</span><small>{e.referencePeriod||'两日会议'} · 官方日程</small></>:<span className="sp-pending">尚未收录</span>;}

