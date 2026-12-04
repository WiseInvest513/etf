import { useState } from 'react';
import { Arrow, Panel } from './PlatformUI.jsx';
import { premiumOverview, subscribableHomeFunds } from './overview-model.js';
import { formatPercent } from '../data/model.js';

const CATEGORIES={nasdaq:'纳指基金',sp500:'标普基金',active:'主动管理'};

export default function HomeEtfHighlights({funds,etfs,datasets}) {
  const [tab,setTab]=useState('quota');
  const available=subscribableHomeFunds(funds);
  const rows=tab==='quota'?available.slice(0,5):etfs.slice(0,5).map(premiumOverview);
  const loading=Object.values(datasets).some(value=>value.status==='loading');
  return <Panel title="ETF 今日看点" icon="🧺" className="wh-etf-highlights"
    action={<a href={tab==='quota'?'/tools?view=query&kind=funds':'/etf?sort=premium&direction=desc'}>完整清单<Arrow/></a>}>
    <div className="wh-etf-toolbar"><div className="wt-tabs" role="group" aria-label="ETF 快览">
      <button aria-pressed={tab==='quota'} onClick={()=>setTab('quota')}>申购额度</button>
      <button aria-pressed={tab==='premium'} onClick={()=>setTab('premium')}>场内溢价</button>
      <a href="/qdii">QDII 估值<Arrow/></a>
    </div></div>
    <div className="wh-etf-summary">{tab==='quota'?<><span><i/>当前可申购 <b>{available.length}</b> 只</span><small>含限额申购 · 纳指 / 标普 / 主动管理</small></>:<><span>场内价格与净值对照</span><small>保留快照时间与溢价口径</small></>}</div>
    <div className="wt-table-scroll"><table className="wt-table wh-etf-table"><thead><tr><th>产品</th><th>{tab==='quota'?'申购状态':'溢价率'}</th><th>{tab==='quota'?'代销 / 平台额度':'价格 / 净值日期'}</th><th>{tab==='quota'?'额度日期':'快照状态'}</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.code}><td><a href={row.href}>{row.name}</a><div className="wh-fund-identity"><small>{row.code}</small>{tab==='quota'&&<span className={`wh-fund-category wh-category-${row.category}`}>{CATEGORIES[row.category]}</span>}</div></td>
        {tab==='quota'?<><td><span className={`wh-subscription wh-subscription-${row.status}`}><i/>{row.label}</span></td><td><strong className="wh-quota-value">{row.limit}</strong></td><td><time dateTime={row.date}>{row.date}</time></td></>:<><td><strong className={`wh-premium-value ${row.premium>0?'is-premium':row.premium<0?'is-discount':''}`}>{formatPercent(row.premium)}</strong><small>{row.label}</small></td><td><small>价格 {row.quoteAsOf||'待确认'}</small><small>净值 {row.referenceAsOf||'待确认'}</small></td><td><span className={`wh-subscription ${row.status==='fresh'?'wh-subscription-open':'wh-subscription-limited'}`}>{row.status==='fresh'?'有效快照':'待核对'}</span></td></>}
      </tr>)}</tbody>
    </table>{!rows.length&&<p className="wt-empty">{loading?'正在读取基金与 ETF 快照…':tab==='quota'?'暂无已确认可申购的产品，请到完整清单核对状态。':'暂无可用 ETF 快照。'}</p>}</div>
    <div className="wt-panel-note"><span>仅展示有效申购快照；额度以实际代销平台为准。</span><a href="/tools?view=cost">计算买入成本<Arrow/></a></div>
  </Panel>;
}
