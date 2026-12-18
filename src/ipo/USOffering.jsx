import { useMemo, useState } from 'react';
import { IPOArt, IPOIcon } from './IPOIcons.jsx';
import { Arrow } from '../platform/PlatformUI.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import { amount, formatTimestamp, money, offerPrice, recordEvents, recordStatus } from './ipo-model.js';
import { ipoSourceUrl } from './ipo-seo.js';
import { allocationCost, filingReference, offeringCohort, usdTerms, usScopes } from './us-offering-model.js';
import './us-offering.css';

function spanUSD(values, format) {
  if (!values) return '待披露';
  const [low, high] = values;
  return low === high ? format(low, 'USD') : format(low, 'USD') + ' – ' + format(high);
}

function Allocation({ terms }) {
  const [input, setInput] = useState(String(Math.min(terms.quantity ?? 100, 100)));
  const cost = allocationCost(terms, input);
  const presets = [10, 100, 500].filter(n => !terms.quantity || terms.quantity >= n);
  return <section id="ipo-us-cost" className="us-offer-calc">
    <header><h3><PlatformIcon type="estimate"/> 获配金额试算</h3>
      <output htmlFor="us-allocation">{cost ? spanUSD(cost, money) : '—'}</output>
    </header>
    <div className="us-offer-controls">
      <label><input type="text" inputMode="numeric" id="us-allocation" value={input}
        aria-label={'假设获配数量（' + terms.unit + '）'} aria-invalid={!cost} aria-describedby="us-allocation-note"
        onChange={event => setInput(event.target.value)} />{terms.unit}</label>
      {presets.map(n => <button type="button" key={n} aria-pressed={Number(input) === n && !!cost}
        onClick={() => setInput(String(n))}>{n} {terms.unit}</button>)}
    </div>
    <p id="us-allocation-note" role="status">{cost ? '按假设获配数量计算，未含费用。认购资格、开放时间和实际配售请查券商通知。'
      : terms.quantity && Number(input) > terms.quantity ? '获配数量超出发行总量。' : '请输入有效的正整数。'}</p>
  </section>;
}

function Milestones({ record }) {
  const events = recordEvents(record).sort((a,b) => a.date.localeCompare(b.date));
  const status = recordStatus(record);
  return <ol className="us-offer-events">
    {events.map(event => <li key={event.date + event.label} className={event.type === 'upcoming' ? 'is-pending' : ''}>
      <span>{event.label}</span><time dateTime={event.date}>{event.date}</time>
    </li>)}
    {status !== 'listed' && !events.some(e => e.label === '预计上市') &&
      <li className="is-pending"><span>实际上市日</span><b>待核实</b></li>}
  </ol>;
}

function OriginalFiling({ record, snapshot }) {
  const url = ipoSourceUrl(record.sourceUrl) || ipoSourceUrl(snapshot.sourceUrl);
  const source = record.source || snapshot.source;
  const filing = filingReference(url);
  const dates = [['状态',record.statusAsOf], ['采集',record.retrievedAt], ['资料更新',record.updatedAt]]
    .filter(([, time]) => time).map(([key, time]) => key + ' ' + formatTimestamp(time, 'us'));
  return <footer className="us-offer-filing">
    <div><h3><IPOIcon type="news" tone="blue"/>{filing ? 'SEC 申报文件' : '资料来源'}</h3>
      {url ? <a href={url} target="_blank" rel="noopener noreferrer">{source || '查看来源'} <Arrow external/></a> : source}
    </div>
    {filing && <div><span>CIK <b>{filing.cik}</b></span><span>申报编号 <b>{filing.accession}</b></span></div>}
    {record.legacyDateUnverified && <p>发行价来自 Nasdaq 的已定价记录。日历中的原预计日期仅供查阅，尚未核实实际定价日。</p>}
    {dates.length > 0 && <p>{dates.map((date, i) => <span key={date}>{date}{i === dates.length - 1 ? '（纽约时间）' : ' · '}</span>)}</p>}
  </footer>;
}

function SizeChart({ cohort }) {
  const [selection, setSelection] = useState(null);
  const { bands, current, peers, median, total, stage } = cohort;
  const maximum = Math.max(...bands.map(b => b.count));
  const matching = selection === null ? peers : peers.filter(peer => peer.band === selection);
  return <>
    <div className="us-offer-benchmark">
      <span>{stage === 'listed' ? '已上市' : '已定价'}样本 <strong>{total} 笔</strong></span>
      <span>发行额中位数 <strong>{amount(median, 'USD')}</strong></span>
    </div>
    <div className="us-offer-bands" role="group" aria-label="按发行额区间筛选对照记录，单位美元">
      {bands.map(({label, count}, index) => {
        const own = index === current.band;
        return <button type="button" key={label} className={own ? 'is-current' : ''} disabled={!count}
          aria-pressed={selection === index} aria-controls="us-offer-peers" onClick={() => setSelection(selection === index ? null : index)}>
          <span>{label}</span><i aria-hidden="true"><i style={{width: count / maximum * 100 + '%'}}/></i><b>{count}</b>
          <span>{own ? '本次' : ''}</span>
        </button>;
      })}
    </div>
    <div id="us-offer-peers" aria-live="polite">
      <div className="us-offer-peer-heading">
        <h3><IPOIcon type="compare" tone="violet"/>{selection === null ? '发行规模相近' : bands[selection].label + '美元'}</h3>
        {selection !== null ? <button type="button" onClick={() => setSelection(null)}>清除筛选</button> : <span>点击区间筛选</span>}
      </div>
      {matching.slice(0, 3).map(({record, usd, href}) => <a href={href} key={record.id}>
        <b>{record.symbol}</b><span title={record.name}>{record.name}</span><strong>{amount(usd, 'USD')}</strong><Arrow/>
      </a>)}
      {!matching.length && <p>此区间仅收录本次发行。</p>}
    </div>
    <details>
      <summary>样本与计算方法</summary>
      <p>按已收录的美元发行额统计，含本次发行和不同证券类型，缺少发行额时按定价乘发行数量估算。区间含下限、不含上限。对照名单最多显示与本次规模最接近的三笔其他发行。</p>
      {stage === 'priced' && <p>样本包含 Nasdaq 定价分类记录，部分实际定价日待核实。统计不限定时间段。</p>}
    </details>
  </>;
}

function SizeComparison({ record, records }) {
  const scopes = useMemo(() => usScopes(record), [record]);
  const [id, setId] = useState(scopes[0].id);
  const scope = scopes.find(s => s.id === id) || scopes[0];
  const cohort = useMemo(() => offeringCohort(record, records, scope), [record, records, scope]);
  return <section className="ipo-panel us-offer-comparison">
    <header><h2><IPOArt kind="chart"/>发行规模分布</h2>
      {cohort && scopes.length > 1 && <select aria-label="发行对比范围" value={scope.id} onChange={event => setId(event.target.value)}>
        {scopes.map(s => <option value={s.id} key={s.id}>{s.label}</option>)}
      </select>}
    </header>
    {record.securityType === 'SPAC unit' && <p>样本含不同证券类型，仅对比美元发行额。</p>}
    {cohort && cohort.total > 1 ? <SizeChart cohort={cohort} key={scope.id}/> :
      <p>{cohort ? '当前范围内尚无其他可比记录。' : '暂无可核实的定价或发行规模，暂不纳入分布。'}</p>}
    {(!cohort || cohort.total < 2) && <a className="ipo-inline-link" href="/ipo/us#ipo-records">查阅美股发行记录 <Arrow/></a>}
  </section>;
}

export function USOffering({ record, snapshot, records, children }) {
  const terms = usdTerms(record);
  return <div className="ipo-detail-workbench us-offering ipo-market-us">
    <section className="ipo-panel us-offer-terms">
      <header><h2><IPOArt kind="file"/>发行条款与进程</h2>
        {record.securityType === 'SPAC unit' && <span>按 SPAC 单位计价</span>}
      </header>
      <Milestones record={record}/>
      {terms?.gross && <div className="us-offer-gross">
        <div><span><IPOIcon type="wallet" tone="amber"/>{terms.estimated ? '估算发行额' : '发行规模'}</span><strong>{spanUSD(terms.gross, amount)}</strong></div>
        {terms.estimated && <div><b>{offerPrice(record)} × {terms.quantity.toLocaleString('en-US')} {terms.unit}</b><span>按发行数量计算，未扣承销费等费用</span></div>}
      </div>}

      {terms?.prices && <Allocation terms={terms}/>}
      {children}
      <OriginalFiling record={record} snapshot={snapshot}/>
    </section>
    <SizeComparison record={record} records={records}/>
  </div>;
}
