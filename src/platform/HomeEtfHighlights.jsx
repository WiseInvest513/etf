import { useState } from 'react';
import { Arrow, Panel } from './PlatformUI.jsx';
import { premiumOverview, subscribableHomeFunds } from './overview-model.js';
import { formatPercent } from '../data/model.js';
import { beijingTime } from '../crypto/crypto-model.js';

const CATEGORIES={nasdaq:'纳指基金',sp500:'标普基金',active:'主动管理'};
const QUOTA_PATH = '/tools?view=query&kind=funds';
const PREMIUM_PATH = '/etf?sort=premium&direction=desc';

export default function HomeEtfHighlights({funds,etfs,datasets}) {
  const [tab,setTab]=useState('quota');
  const isQuota = tab === 'quota';
  const available=subscribableHomeFunds(funds);
  const premiums = etfs.map(premiumOverview).filter(row => Number.isFinite(row.premium) && row.quoteAsOf && row.referenceAsOf);
  const rows = (isQuota ? available : premiums).slice(0, 5);
  const loading = (isQuota ? ['nasdaq', 'sp500', 'active'] : ['etfs']).some(key => datasets[key]?.status === 'loading');
  const columns = isQuota ? ['申购状态', '代销 / 平台额度', '额度日期'] : ['溢价率', '价格 / 净值日期', '快照状态'];
  const queryHref = isQuota ? QUOTA_PATH : PREMIUM_PATH;
  return <Panel title="ETF 今日看点" icon="🧺" className="wh-etf-highlights"
    action={<a href={queryHref}>完整清单<Arrow/></a>}>
    <div className="wh-etf-toolbar"><div className="wt-tabs" role="group" aria-label="ETF 快览">
      <button type="button" aria-pressed={isQuota} onClick={()=>setTab('quota')}>申购额度</button>
      <button type="button" aria-pressed={!isQuota} onClick={()=>setTab('premium')}>场内溢价</button>
      <a href="/qdii">QDII 估值<Arrow/></a>
    </div></div>
    <div className="wh-etf-summary" aria-live="polite">{isQuota
      ? <>{available.length > 0 && <span><i/>当前可申购 <b>{available.length}</b> 只</span>}<small>含限额申购 · 纳指 / 标普 / 主动管理</small></>
      : <><span>场内价格与净值对照</span><small>保留快照时间与溢价口径</small></>}</div>
    <div className="wt-table-scroll" tabIndex="0" role="region" aria-label={isQuota ? '申购额度快览，可横向滚动' : '场内溢价快览，可横向滚动'}>
      {rows.length ? <table className="wt-table wh-etf-table"><thead><tr><th scope="col">产品</th>{columns.map(title => <th scope="col" key={title}>{title}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.code}>
          <td><a href={row.href}>{row.name}</a><div className="wh-fund-identity"><small>{row.code}</small>{isQuota && <span className={`wh-fund-category wh-category-${row.category}`}>{CATEGORIES[row.category]}</span>}</div></td>
          {isQuota
            ? <><td><span className={`wh-subscription wh-subscription-${row.status}`}><i/>{row.label}</span></td><td><strong className="wh-quota-value">{row.limit}</strong></td><td><time dateTime={row.date}>{row.date}</time></td></>
            : <><td><strong className={`wh-premium-value ${row.premium>0?'is-premium':row.premium<0?'is-discount':''}`}>{formatPercent(row.premium)}</strong><small>{row.basisLabel}</small></td><td><small>价格 <time dateTime={row.quoteAsOf}>{beijingTime(row.quoteAsOf,{full:true})}</time></small><small>{row.source==='iopv'?'IOPV':'净值'} <time dateTime={row.referenceAsOf}>{beijingTime(row.referenceAsOf,{full:true})}</time></small></td><td><span className={`wh-subscription ${row.status==='fresh'?'wh-subscription-open':'wh-subscription-limited'}`}>{row.status==='fresh'?(row.alignment==='expected_lag'?'跨日对照':'有效快照'):'历史参考'}</span></td></>}
        </tr>)}</tbody>
      </table> : <p className="wt-empty" role="status">{loading ? '正在读取基金与 ETF 快照…' : isQuota ? '暂无已确认可申购的产品，请到完整清单核对状态。' : '暂无可用 ETF 快照。'}</p>}
    </div>
    <div className="wt-panel-note">
      <span>{isQuota ? '仅展示有效申购快照；额度以实际代销平台为准。' : '价格与净值分别标注时点，时间按北京时间显示。'}</span>
      <a href="/tools?view=cost">计算买入成本<Arrow/></a>
    </div>
  </Panel>;
}
