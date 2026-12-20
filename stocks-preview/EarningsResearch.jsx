import {useState} from 'react';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {CompanyMark,Note,Icon} from './StockPrimitives.jsx';
import {INDEX_CONTENT,encyclopediaHref} from '../src/etf/index-content.js';
import {useReferencePortfolios} from '../src/etf/useReferencePortfolios.js';
import {matchPortfolioEarnings,WISE_EARNINGS_READING} from './earnings-research-model.js';
import {SESSION_LABELS} from './earnings-calendar-model.js';
import EarningsCountdown from './EarningsCountdown.jsx';

export default function EarningsResearch({events,days,health,calendarLoading,calendarError,openCompany}) {
  const [key,setKey]=useState('NDX');
  const resources=useReferencePortfolios();
  const resource=resources[key],portfolio=resource.data,index=INDEX_CONTENT.find(item=>item.key===key);
  const matches=matchPortfolioEarnings(portfolio,events,days);
  return <div className="sp-earnings-research">
    <div className="sp-index-lenses" role="group" aria-label="选择关联指数">{INDEX_CONTENT.map(item=>{
      const state=resources[item.key],matched=matchPortfolioEarnings(state.data,events,days);
      return <button key={item.key} aria-pressed={key===item.key} onClick={()=>setKey(item.key)}><span><b>{item.name}</b><small>{item.ticker} · 已披露重仓样本</small></span><strong>{state.data?`${matched.count} 家`:'—'}<small>本期有日程</small></strong></button>;
    })}</div>
    <div className="sp-earnings-research-layout"><Panel className="sp-index-earnings" title={`${index.ticker} 持仓里的财报日程`} action={<a className="wt-text-button" href={encyclopediaHref(key)+'#holdings'}>查看持仓<Arrow/></a>}>
      <p className="sp-note" role="status">{calendarLoading?'读取财报日程…':`本期 ${days[0]} — ${days.at(-1)} · ${health.missing} 个工作日未取得日程 · ${health.stale} 个工作日待更新${health.fallback?` · ${health.fallback} 天使用备用日历`:''}`}{calendarError?' · 暂用已有日程快照':''}</p>
      {resource.loading?<p className="sp-note">读取与 ETF 百科共用的持仓快照…</p>:!portfolio?<Note>参考 ETF 持仓暂未取得，无法判断关联。财报日历仍可单独使用。</Note>:<>
        <div className="sp-index-coverage"><span>已披露 <b>{matches.coverage}</b> 项 · 匹配 <b>{matches.count}</b> 家</span><span>匹配持仓占 ETF 净值 <b>{matches.weight===null?'—':`${matches.weight.toFixed(2)}%`}</b></span></div>
        <p className="sp-note">持仓日期 {portfolio.as_of} · {portfolio.source}{resource.error||resource.meta?.status==='stale'?' · 使用历史快照，待更新':''}。仅检索本期全部已收录日程，不受周历重点筛选影响。</p>
        {matches.rows.length?<div className="sp-table-scroll"><table className="sp-table"><thead><tr><th>公司</th><th>财报 / 电话会</th><th>披露权重</th><th>继续研究</th></tr></thead><tbody>{matches.rows.map(row=><tr key={row.symbol}>
          <td><button className="sp-result-company" onClick={()=>openCompany(row.symbol,'earnings',row.events[0])}><CompanyMark symbol={row.symbol}/><span><b>{row.symbol}</b><small>{row.name}</small></span></button></td>
          <td>{row.events.map(event=><div className="sp-index-event" key={event.date+event.eventType}><b>{event.date} · {event.eventType==='call'?'电话会议':SESSION_LABELS[event.session]}</b><EarningsCountdown event={event}/></div>)}</td>
          <td>{Number.isFinite(row.weight)?`${row.weight.toFixed(2)}%`:'—'}</td><td><button className="wt-text-button" onClick={()=>openCompany(row.symbol,'funds')}>国内基金持仓<Arrow/></button></td>
        </tr>)}</tbody></table></div>:<div className="sp-index-empty"><Icon type="calendar"/><div><b>本期在已披露重仓中未匹配到日程</b><p>可切换周次或指数；样本之外的公司仍可能发布财报。</p></div></div>}
        <div className="sp-index-destinations"><a href={index.list}>查找相关基金<Arrow/></a><a href="/qdii">QDII 估值<Arrow/></a><a href={encyclopediaHref(key)}>理解指数结构<Arrow/></a></div>
        <Note>权重来自 {index.ticker} 参考 ETF，不是完整指数成分或国内基金当前仓位。匹配权重不是预测涨跌；国内产品须分别核对跟踪标的、持仓、汇率和净值时点。</Note>
        <a className="wt-text-button" href={portfolio.source_url} target="_blank" rel="noreferrer">{portfolio.source} 持仓来源<Arrow external/></a>
      </>}
    </Panel><aside><Panel title="财报如何影响你的基金" tone="teal"><ol className="sp-earnings-path"><li><b>公司：先分清结果与预期</b><span>收入增长是否带来利润和现金？指引反映下一阶段，不能与本期结果混为一谈。</span></li><li><b>组合：看权重，也看共同驱动</b><span>不同公司可能同时受云厂商投入、存储价格等因素影响。公司数量多，不一定代表经营风险分散。</span></li><li><b>产品：从净值走到买入价格</b><span>公司股价、其他持仓与汇率共同影响基金净值；场内 ETF 价格还可能有折溢价。分别核对持仓、行情与净值时点。</span></li></ol></Panel>
    <Panel title="Wise Invest · 继续学习" tone="purple"><div className="sp-earnings-reading">{WISE_EARNINGS_READING.map(item=><a key={item.url} href={item.url} target="_blank" rel="noreferrer"><span><b>{item.title}</b><small>{item.detail}</small></span><Arrow external/></a>)}</div></Panel></aside></div>
  </div>;
}
