import { issueUnit } from './ipo-security.js';
import { useEffect, useMemo, useState } from 'react';
import { Arrow } from '../platform/PlatformUI.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import { SITE_ORIGIN } from '../seo/seo-content.js';
import stockTaxonomy from '../../stocks-preview/taxonomy.json';
import { getStockCompanyPage } from '../../stocks-preview/company-seo.js';
import { IPO_GUIDES, IPO_SERVICE_URL } from './ipo-guides.js';
import { IPO_PAGE_META, getIpoPageMeta, ipoDetailPath, ipoSourceUrl, ipoStatusLabel } from './ipo-seo.js';
import {
  IPO_MARKETS, IPO_STATUS, amount, calculateHkCost, calendarEvents, formatDate, formatTimestamp,
  ipoMarket, ipoRoute, isCurrentIssuance, localDate, marketStats, minimumApplicationPrincipal, money, monthCells,
  numberValue, offerPrice, percent, recordEvents, recordStatus,
  selectRecords, shiftMonth,
} from './ipo-model.js';
import { issuePerformance, readMapReturn } from './ipo-treemap-model.js';
import IPOIssuanceTreemap from './IPOIssuanceTreemap.jsx';
import { USOffering } from './USOffering.jsx';
import { IPOHistoryTrend } from './IPOHistoryTrend.jsx';
import { IPOMarketLens } from './IPOMarketLens.jsx';
import { exchangeGroup } from './ipo-market-model.js';
import { performanceSummary } from './ipo-history-model.js';
import { IPOShare } from './IPOShare.jsx';
import { ipoDate } from './ipo-seo.js';
import { fixedPeriod, readFilters, replaceView } from './ipo-view.js';
import { GuideMark, IPOArt, IPOIcon, IssuerMark } from './IPOIcons.jsx';
import { IssuerProfile, PostListing, RelatedOfferings, ResearchBar } from './IPOResearch.jsx';
import { withSupplements, comparisonUrl, comparableIssues, researchReturn } from './ipo-research.js';
import './ipo.css';
import './ipo-research.css';

const PAGE_SIZES = [30,50,100];
function recordGroup(record) {
  return record.market==='us' ? exchangeGroup(record.exchange) : record.board;
}
const STATUS_FILTERS = [['all', '全部状态'], ['pipeline', '发行日程'], ['issuance','已定价及上市'], ...Object.entries(IPO_STATUS)];
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const STOCK_SYMBOLS = new Set(stockTaxonomy.companies.map(company => company.symbol));

function Link({ href, children, className = '' }) {
  const external = /^https?:\/\//.test(href || '');
  return <a className={className} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}{external && <Arrow external/>}</a>;
}

function Source({ name, href }) {
  const url = ipoSourceUrl(href);
  return url ? <Link href={url}>{name || '查看原始资料'} <span className="wt-sr-only">（外部来源）</span></Link> : <span>{name || '来源未收录'}</span>;
}

function useIpoData(market) {
  const [state, setState] = useState({ data: {}, errors: {} });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const markets = market ? [market] : IPO_MARKETS.map(item => item.id);
    const supplements = Promise.all(['identity','enrichment'].map(async name => {
      try {
        const res = await fetch('/ipo-data/' + name + '.json', {signal: controller.signal, cache:'no-cache'});
        return res.ok ? await res.json() : null;
      } catch { return null; }
    }));
    Promise.allSettled(markets.map(async id => {
      const response = await fetch(`/ipo-data/${id}.json`, { signal: controller.signal, cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.json();
      if (raw.market !== id) throw new Error('市场快照不匹配');
      return withSupplements(raw,...await supplements);
    })).then(results => {
      if (controller.signal.aborted) return;
      setState(previous => {
        const data = { ...previous.data }, errors = { ...previous.errors };
        results.forEach((result, index) => {
          const id = markets[index];
          if (result.status === 'fulfilled') {
            data[id] = result.value;
            delete errors[id];
          } else errors[id] = true;
        });
        return { data, errors };
      });
    });
    return () => controller.abort();
  }, [market, revision]);
  const ids = market ? [market] : IPO_MARKETS.map(item => item.id);
  const data = useMemo(() => Object.fromEntries((market ? [market] : IPO_MARKETS.map(item => item.id)).filter(id => state.data[id]).map(id => [id, state.data[id]])), [market,state.data]);
  const loading = ids.some(id => !state.data[id] && !state.errors[id]);
  return { snapshots: data, errors: state.errors, loading, refresh: () => setRevision(value => value + 1) };
}

function Status({ record }) {
  const status = recordStatus(record);
  const label = record.legacyDateUnverified && status==='priced' ? '定价记录' : status === 'upcoming' && record.status === 'subscription' ? ipoStatusLabel(record.market, record) : IPO_STATUS[status];
  return <span className={`ipo-status is-${status}`}>{label}</span>;
}

function CompanyLink({ record, showMark = false, context = '' }) {
  const href = ipoDetailPath(record.market, record);
  const label = <><b>{record.name}</b>{record.symbol && <small>{record.symbol}</small>}</>;
  const content = showMark ? <span className="ipo-company-name"><IssuerMark record={record} compact/><span>{label}</span></span> : label;
  return href ? <Link className="ipo-company-link" href={href + context}>{content}</Link> : <span className="ipo-company-link">{content}</span>;
}

function ReturnValue({ value }) {
  return <span className={`ipo-return ${numberValue(value) !== null && value !== 0 ? value > 0 ? 'is-positive' : 'is-negative' : ''}`}>{percent(value)}</span>;
}

function SnapshotNotice({ snapshot, market, error }) {
  const zone = market === 'us' ? '美东' : market === 'hk' ? '香港' : '北京';
  const label = error ? snapshot ? '读取失败 · 保留已载入数据' : '读取失败' : snapshot?.status === 'ok' ? '已更新' : snapshot?.status === 'stale' ? '最近可用快照 · 部分来源可能缺失' : '数据暂未收录';
  return <div className="ipo-source-line"><span className={`ipo-snapshot ${snapshot?.status === 'ok' && !error ? 'is-ok' : 'is-stale'}`}><i/>{label}</span><span>{snapshot?.updatedAt ? `最近成功快照 ${formatTimestamp(snapshot.updatedAt,market)}（${zone}）` : '成功快照时间未确认'}</span>{snapshot?.source && <Source name={snapshot.source} href={snapshot.sourceUrl}/>}</div>;
}

const MARKET_ORDER = ['hk', 'cn', 'us'];

function sharesLabel(value, unit = '股') {
  return numberValue(value) > 0 ? `${value.toLocaleString('en-US')} ${unit}` : '待披露';
}

function currentIssuance(records, market) {
  const today = localDate(market);
  return records.filter(record => record.market === market && isCurrentIssuance(record)).map(record => {
    const events = recordEvents(record).filter(event => event.date >= today).sort((a,b) => a.date.localeCompare(b.date));
    const event = events.find(item => item.label === '申购截止' && record.applyDate <= today) || events[0];
    return { record, date: event?.date || '', label: event?.label || '日程待确认' };
  }).sort((a,b) => a.date.localeCompare(b.date));
}

function FocusDate({ date, label, onPickDate }) {
  return <div className="ipo-focus-date"><span>{label}</span>{date ? <button type="button" title={date} aria-label={`${label} ${date}，查看日历`} onClick={() => onPickDate(date)}><time dateTime={date}>{date.slice(5).replace('-','/')}</time></button> : <b>待确认</b>}</div>;
}

function FocusCard({ item, onPickDate, onPickCost }) {
  const { record, date, label } = item;
  const hk = record.market === 'hk';
  const current = recordStatus(record);
  const principal = minimumApplicationPrincipal(record);
  const offer = offerPrice(record);
  const detail = ipoDetailPath(record.market, record);
  const schedule = recordEvents(record);
  const timeline = hk ? schedule.filter(event => ['申购日','申购开始','申购截止','预计定价','预计上市'].includes(event.label)) : schedule.filter(event => ['申购日','申购开始','预计上市','上市'].includes(event.label));
  const uniqueTimeline = timeline.filter((event,index) => timeline.findIndex(candidate => candidate.date === event.date) === index);
  const remaining = hk && record.applyEndDate ? (Date.parse(record.applyEndDate)-Date.parse(localDate('hk')))/86400000 : null;
  const active = current === 'subscription' && record.applyDate <= localDate(record.market);
  return <article className={`ipo-focus-card ipo-market-${record.market}`}>
    <div className="ipo-focus-ident"><IssuerMark record={record}/><CompanyLink record={record}/><span className={`ipo-focus-status ${active ? 'is-live' : ''}`}><i/>{active ? remaining === 0 ? '今天截止' : remaining>0 ? `距截止 ${remaining} 天` : '正在招股' : current === 'upcoming' && record.status === 'subscription' ? ipoStatusLabel(record.market, record) : current === 'upcoming' && record.applyDate ? '即将申购' : IPO_STATUS[current]}</span></div>
    <div className="ipo-focus-metrics">
      <div className="ipo-focus-price"><span><IPOIcon type="price" tone="violet"/>{hk ? '招股价' : '发行价'}</span><strong>{offer === '—' ? '待披露' : offer}</strong>{record.board && <small>{record.board}</small>}</div>
      {hk && principal ? <div className="ipo-focus-principal"><span><IPOIcon type="wallet" tone="amber"/>最低申请本金</span><strong>{money(principal.high,'HKD',2)}</strong><small><span>{principal.shares.toLocaleString('en-US')} 股</span><span>{principal.isRange ? '上限价' : '招股价'}</span><span>未含费用</span></small></div> : <div><span><IPOIcon type="units" tone="blue"/>{hk ? '最低申请股数（股）' : '发行数量（股）'}</span><strong>{numberValue(hk ? record.minApplicationShares : record.sharesOffered)>0 ? (hk ? record.minApplicationShares : record.sharesOffered).toLocaleString('en-US') : '待披露'}</strong><small>{!hk && record.applyCode ? `申购代码 ${record.applyCode}` : ''}</small></div>}
    </div>
    {uniqueTimeline.length ? <div className="ipo-focus-timeline">{uniqueTimeline.map(event => <FocusDate key={event.label} date={event.date} label={event.label} onPickDate={onPickDate}/>)}</div> : <div className="ipo-focus-timeline"><FocusDate date={date} label={label} onPickDate={onPickDate}/></div>}
    <footer><Source name={record.sourceKind === 'official' ? '官方资料' : '发行资料来源'} href={record.sourceUrl}/><div>{hk && <button className="ipo-cost-action" type="button" onClick={() => onPickCost(record)}>成本测算 <Arrow/></button>}{detail && <Link className="ipo-card-detail" href={detail}>发行详情 <Arrow/></Link>}</div></footer>
  </article>;
}

function RecentPricing({ records, snapshot, loading, onPickDate, market }) {
  const rows = records.filter(record => record.market === 'us' && ['priced','listed'].includes(recordStatus(record)))
    .map(record => ({ record, date: record.listingDate || record.pricingDate || record.filingDate || record.prospectusDate || '', label: record.listingDate ? '上市' : record.pricingDate ? '定价' : '文件披露' }))
    .filter(item => item.date).sort((a,b) => b.date.localeCompare(a.date)).slice(0,3);
  if (loading && !snapshot) return null;
  return <div className="ipo-pricing-preview"><div className="ipo-focus-group-head"><h3><IPOArt kind="us"/>美股定价资料</h3><Link href={market ? '#ipo-records' : '/ipo/us'}>{market ? '全部发行资料' : '查看美股'} <Arrow/></Link></div>
    <p className="ipo-pricing-notice">{snapshot?.status === 'stale' ? '部分来源缺失，暂无可核实的近期发行日程。以下为已收录定价资料。' : '已披露发行价格，上市情况以确认资料为准。'}</p>
    {rows.length ? <div className="ipo-pricing-list">{rows.map(({record,date,label}) => <div key={record.id}><CompanyLink record={record} showMark/><strong>{offerPrice(record)}</strong><button type="button" onClick={() => onPickDate(date)}>{label} {date.slice(5).replace('-','/')}</button></div>)}</div> : <p className="ipo-caption">暂无可核实的近期定价资料。</p>}
  </div>;
}

function IssuanceFocus({ records, snapshots, market, loading, onPickDate, onPickCost }) {
  const groups = MARKET_ORDER.filter(id => !market || id === market).map(id => ({ id, items: currentIssuance(records,id) })).filter(group => group.items.length);
  const limit = market ? 6 : 2;
  const currentCount = groups.reduce((sum,group) => sum + group.items.length,0);
  return <section className={`ipo-focus${market ? ' is-market' : ''}`} aria-labelledby="ipo-focus-heading"><div className="ipo-focus-heading"><h2 id="ipo-focus-heading"><IPOArt kind="launch"/>{market==='hk' ? '近期招股' : '近期发行安排'}</h2><span>{market ? currentCount > 0 ? <Link href="#ipo-records">全部 {currentCount} 家 <Arrow/></Link> : loading ? '正在读取' : snapshots[market]?.status==='ok' ? '暂无发行安排' : '发行安排暂无确认' : `已收录 ${currentCount} 家`}</span></div>
    {groups.map(({id,items}) => <div className={`ipo-focus-group ipo-market-${id}`} key={id}>{!market && <div className="ipo-focus-group-head"><h3><IPOArt kind={id}/>{id === 'hk' ? '港股招股' : `${ipoMarket(id).label}申购`}</h3><Link href={`/ipo/${id}`}>全部 {items.length} 家 <Arrow/></Link></div>}<div className="ipo-focus-grid">{items.slice(0,limit).map(item => <FocusCard key={item.record.id} item={item} onPickDate={onPickDate} onPickCost={onPickCost}/>)}</div></div>)}
    {!groups.length && market !== 'us' && <div className="ipo-panel ipo-empty-small"><p>{loading ? '正在读取发行资料…' : '暂无可核实的近期发行安排。'}</p><Link href="#ipo-records">查看已收录发行资料 <Arrow/></Link></div>}
    {(!market || market==='us') && !groups.some(group => group.id==='us') && <RecentPricing records={records} snapshot={snapshots.us} loading={loading} onPickDate={onPickDate} market={market}/>}
  </section>;
}

function MarketPulse({market,records}) {
  const stats = performanceSummary(records);
  const us = market === 'us';
  const priced = us ? records.filter(row=>['priced','listed'].includes(recordStatus(row)) && row.price>0) : [];
  const sizes = priced.map(row=>numberValue(row.price)*numberValue(row.sharesOffered)).filter(size=>size>0).sort((a,b)=>a-b);
  const middle = Math.floor(sizes.length/2);
  const median = sizes.length ? (sizes[middle]+sizes[Math.floor((sizes.length-1)/2)])/2 : null;
  const items = us ? [
    ['定价及上市',priced.length,'/ipo/us?status=issuance#ipo-records'],
    ['Nasdaq',priced.filter(row=>exchangeGroup(row.exchange)==='Nasdaq').length,'/ipo/us?status=issuance&exchange=Nasdaq#ipo-records'],
    ['NYSE',priced.filter(row=>exchangeGroup(row.exchange)==='NYSE').length,'/ipo/us?status=issuance&exchange=NYSE#ipo-records'],
    ['估算发行额中位数',amount(median,'USD'),'#ipo-issuance-map'],
  ] : [
    ['确认上市',stats.listed,'/ipo/'+market+'?status=listed#ipo-records'],
    ['首日上涨 / 样本',stats.wins+' / '+stats.count],
    ['打新胜率',stats.count ? stats.winRate.toFixed(2)+'%' : '—'],
    ['首日涨幅中位数',<ReturnValue value={stats.median}/>],
  ];
  return <nav className={'ipo-pulse ipo-panel ipo-market-'+market} aria-label={ipoMarket(market).label+'发行统计'}>
    {items.map(([label,value,href],i)=><a key={label} href={href || '/ipo/history?market='+market}><span>
      {label==='Nasdaq' ? <img className="ipo-exchange-mark" src="/wiseticks/brands/nasdaq.ico" alt=""/> :
        <IPOIcon type={(us ? ['price',null,'macro','wallet'] : ['stage','market','target','funds'])[i]} tone={['blue','teal','violet','amber'][i]}/>}{label}</span><strong>{value}</strong></a>)}
    <a className="ipo-pulse-open" href={'/ipo/history?market='+market}>历史趋势 <Arrow/></a>
  </nav>;
}

function HistoryPreview({snapshots}) {
  return <section className="ipo-panel ipo-track-preview">
    <header className="ipo-panel-heading"><h2><IPOArt kind="target"/>历史打新胜率</h2><Link href="/ipo/history">首日趋势 <Arrow/></Link></header>
    {['hk','cn','us'].map(id=>{
      const summary = performanceSummary(snapshots[id]?.records || []);
      return <Link key={id} href={'/ipo/history?market='+id} className={'ipo-track-line ipo-market-'+id}>
        <b>{ipoMarket(id).label}</b><span>{summary.count ? summary.wins+' 涨 / '+summary.count+' 只' : '暂无样本'}</span>
        <strong>{summary.count ? summary.winRate.toFixed(2)+'%' : '—'}</strong>
        <i><i style={{width:(summary.winRate || 0)+'%'}}/></i>
      </Link>;
    })}
    <p className="ipo-caption">统计可核实的首日收盘价高于发行价的比例，未计中签率和费用。</p>
  </section>;
}

function MarketCoverage({ snapshots, errors, market, history }) {
  return <section className="ipo-panel ipo-coverage" aria-label="各市场 IPO 数据概览"><div className="ipo-panel-heading"><h2><IPOArt kind="chart"/>市场数据覆盖</h2><span>各市场独立统计</span></div>
    {MARKET_ORDER.filter(id => !market || id === market).map(id => {
      const item = ipoMarket(id), snapshot = snapshots[id];
      const stats = snapshot?.records?.length ? marketStats(snapshot.records) : null;
      const partial = snapshot?.status !== 'ok' || errors[id];
      const count = value => value == null || (partial && value === 0) ? '—' : value;
      const metrics = history ? [['收录已上市',stats?.listed],['近30日上市',stats?.recent],['首日表现样本',stats?.firstDaySamples],['首日上涨',stats?.positiveDay]] : [['发行安排',stats?.upcoming],['收录已上市',stats?.listed],['定价资料',stats?.priced],['状态待核实',stats?.unconfirmed]];
      return <article key={id} className={`ipo-coverage-row ipo-market-${id}`}><div className="ipo-coverage-market"><IPOArt kind={id}/>{market ? <b>{item.label}</b> : <Link href={`/ipo/${id}`}>{item.label} <Arrow/></Link>}</div><dl>{metrics.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{count(value)}</dd></div>)}</dl><div className="ipo-coverage-source"><SnapshotNotice snapshot={snapshot} market={id} error={errors[id]}/>
        {stats && <p>首日数据 {stats.firstDaySamples} / {stats.listed} 只 · {snapshot?.quoteStats?.lastSuccessAt ? '行情核对 '+formatTimestamp(snapshot.quoteStats.lastSuccessAt,id) : '行情补充暂不可用'}</p>}{snapshot?.partialUpdatedAt && <p>部分资料补充 {formatTimestamp(snapshot.partialUpdatedAt,id)}（当地时间）</p>}{snapshot?.status !== 'ok' && snapshot?.attemptedAt && snapshot.attemptedAt !== snapshot.partialUpdatedAt && <p>最近尝试采集 {formatTimestamp(snapshot.attemptedAt,id)}（当地时间）</p>}{snapshot?.warning && <details><summary>覆盖说明</summary><p>{snapshot.warning}</p></details>}</div></article>;
    })}
  </section>;
}

function CostPreview({ records, onPickCost }) {
  const available = records.filter(record => record.market==='hk' && isCurrentIssuance(record)).map(record => ({ record, principal: minimumApplicationPrincipal(record) })).filter(item => item.principal);
  return <section className="ipo-cost-preview"><div><span className="ipo-cost-preview-icon"><PlatformIcon type="estimate"/></span><h2>港股申购成本</h2></div><p>最低申请本金估算 · 未含费用</p>{available.slice(0,2).map(({record,principal}) => <button type="button" key={record.id} onClick={() => onPickCost(record)}><span>{record.name} · {principal.shares} 股{principal.isRange ? ' · 上限价' : ''}</span><strong>{money(principal.high,'HKD',2)}</strong></button>)}<button className="ipo-cost-preview-link" type="button" onClick={() => onPickCost(null)}>计算现金及融资成本 <Arrow/></button></section>;
}

const eventIcons = { filed:'news', subscription:'buy', priced:'price', listed:'stage', upcoming:'calendar' };

function EventItem({ event, market }) {
  return <div className="ipo-event"><span className={`ipo-event-type is-${event.type}`}><IPOIcon type={event.label==='申购截止' ? 'clock' : eventIcons[event.type]}/>{event.label}</span><CompanyLink record={event.record} context={'#from-calendar=' + (market || 'all') + '/' + event.date}/><small>{ipoMarket(event.record.market).label}</small></div>;
}

function Calendar({ records, market, month, selectedDate, setMonth, setSelectedDate }) {
  const today = localDate(market), currentMonth = today.slice(0,7);
  const events = useMemo(() => records.flatMap(recordEvents).sort((a,b) => a.date.localeCompare(b.date)), [records]);
  const byDate = useMemo(() => {
    const groups = new Map();
    for (const event of calendarEvents(events, monthCells(month))) {
      if (!groups.has(event.date)) groups.set(event.date, []);
      groups.get(event.date).push(event);
    }
    return groups;
  }, [events, month]);
  const monthDates = [...byDate.keys()];
  const activeDate = selectedDate.startsWith(month) ? selectedDate : monthDates.find(date => date >= today) ?? monthDates.at(-1) ?? '';
  const dateEvents = byDate.get(activeDate) || [];
  const lastEvent = events.at(-1);
  const recentUpcoming = events.find(event => event.date >= today);
  function moveMonth(next) { setMonth(next); setSelectedDate(''); }
  return <section className="ipo-panel ipo-calendar" id="ipo-calendar" aria-labelledby="ipo-calendar-heading">
    <header className="ipo-panel-heading"><div><h2 id="ipo-calendar-heading"><IPOArt kind="calendar"/>IPO 日历</h2><IPOShare kind="calendar" buttonLabel="分享周历" records={records} date={activeDate || month+'-01'} market={market} path={window.location.pathname + '?week=' + (activeDate || month+'-01') + '#ipo-calendar'}/></div><div className="ipo-calendar-controls"><button type="button" className="wt-button" onClick={() => moveMonth(shiftMonth(month,-1))} aria-label="上个月">‹</button><label className="wt-sr-only" htmlFor="ipo-calendar-month">选择日历月份</label><input id="ipo-calendar-month" className="wt-input" type="month" value={month} onChange={event => { if (event.target.value) moveMonth(event.target.value); }}/><button type="button" className="wt-button" onClick={() => moveMonth(shiftMonth(month,1))} aria-label="下个月">›</button><button className="wt-button" type="button" onClick={() => moveMonth(currentMonth)}>本月</button></div></header>
    <div className="ipo-calendar-layout"><div className="ipo-month-grid"><div className="ipo-week" aria-hidden="true">{WEEKDAYS.map(day => <span key={day}>周{day}</span>)}</div><div className="ipo-days">{monthCells(month).map((date,index) => {
      const dayEvents = byDate.get(date) || [];
      return date ? <button key={date} type="button" className={`ipo-day${date===today ? ' is-today' : ''}`} data-active={date===activeDate} aria-pressed={date===activeDate} aria-label={`${date}，${dayEvents.length ? `${dayEvents.length} 项日程` : '暂无日程'}`} onClick={() => setSelectedDate(date)}><b>{Number(date.slice(-2))}</b>{dayEvents.length ? <span className="ipo-day-count" aria-hidden="true">{dayEvents.length}</span> : null}</button> : <span key={`empty-${index}`} className="ipo-day-empty"/>;
    })}</div></div><div className="ipo-calendar-detail"><h3>{activeDate || `${month} 日程`} {dateEvents.length > 0 && <small>{dateEvents.length} 项</small>}</h3>{dateEvents.length ? <div className="ipo-day-events">{dateEvents.map(event => <EventItem market={market} key={`${event.record.market}-${event.record.id}-${event.label}`} event={event}/>)}</div> : <div className="ipo-empty-small"><p>该日期暂无已收录的 IPO 日程。</p>{(recentUpcoming || lastEvent) && <button className="wt-button" type="button" onClick={() => { const date = (recentUpcoming || lastEvent).date; moveMonth(date.slice(0,7)); setSelectedDate(date); }}>{recentUpcoming ? '跳到下一项已收录日程' : '查看最近收录日期'} <Arrow/></button>}</div>}</div></div>
  </section>;
}

function listingLabel(record) {
  if (record.listingDate) return `${recordStatus(record)==='listed' ? '' : '原日程 '}${formatDate(record.listingDate)}`;
  if (record.expectedDateKind === 'listing' && record.expectedDate) return `${record.expectedDate < localDate(record.market) ? '原预计' : '预计'} ${record.expectedDate}`;
  return '—';
}

function pricingLabel(record) {
  if (record.pricingDate) return formatDate(record.pricingDate);
  const expected = record.expectedPricingDate || (record.expectedDateKind === 'pricing' && record.expectedDate);
  if (expected) return `${expected < localDate(record.market) ? '原预计' : '预计'} ${expected}`;
  return '—';
}

function multiple(value) {
  return numberValue(value) !== null && value >= 0 ? money(value,'',2)+' 倍' : '—';
}

function ballot(value) {
  return numberValue(value) !== null && value >= 0 && value <= 100 ? value.toLocaleString('en-US',{minimumFractionDigits:4,maximumFractionDigits:6})+'%' : '—';
}

function industryGap(record) {
  return numberValue(record.industryPE) > 0 && numberValue(record.issuePE) > 0 ? (record.issuePE/record.industryPE-1)*100 : null;
}

function IssueSize({record}) {
  if (numberValue(record.offerAmount) > 0) return amount(record.offerAmount,record.currency);
  if (!['us','cn'].includes(record.market) || !(numberValue(record.sharesOffered) > 0)) return '—';
  const low = numberValue(record.price) ?? numberValue(record.priceLow);
  const high = numberValue(record.price) ?? numberValue(record.priceHigh);
  if (!(low>0 && high>=low)) return '—';
  return <>{amount(low*record.sharesOffered,record.currency)}{low!==high && ' – '+amount(high*record.sharesOffered)}
    <small className="ipo-cell-note">{low!==high ? '区间估算' : '估算发行额'}</small></>;
}

const HISTORY_SORTS = {
  '公司 / 代码': ['name-asc','name-desc'],
  '市场': ['market-asc','market-desc'],
  '上市日': ['latest','oldest'],
  '首日涨跌': ['gain-desc','gain-asc'],
};

function DataTable({ records, compact = false, history = false, market, onOpen, order, onSort }) {
  const cn = market === 'cn', hk = market === 'hk', us = market === 'us' && !history;
  const headings = us ? ['交易所','状态','发行价 / 区间','上市日','首日涨跌','文件披露','定价日','发行数量','发行规模']
    : history ? ['首日涨跌','市场','上市日','发行价','发行规模',...(cn ? ['开盘涨跌','中签率','申购倍数'] : hk ? ['公开认购','最近收盘 / 日期','相对发行价'] : ['最近收盘 / 日期'])]
    : cn ? ['板块','状态','申购日','上市日','发行价','中签率','申购倍数','发行 / 行业 PE','首日涨跌']
    : hk ? ['板块','状态','申购起止','定价日','上市日','招股价 / 发行价','发行规模','公开认购','首日涨跌']
    : ['市场','状态','申购开始','申购截止','定价日','上市日','发行价 / 区间','首日涨跌'];
  return <div className="ipo-table-scroll" tabIndex={0} role="region" aria-label="IPO 发行与上市数据表" onClickCapture={onOpen}>
    <table className={`ipo-table${compact ? ' is-compact' : ''}${history ? ' is-history' : ''}${us ? ' is-pricing' : ''}`}>
      <thead><tr>{['公司 / 代码',...headings].map(label=>{
        const pair = history && HISTORY_SORTS[label];
        if (!pair) return <th scope="col" key={label}>{label}</th>;
        const active = pair.includes(order), ascending = order==='oldest' || order.endsWith('-asc');
        return <th scope="col" key={label} aria-sort={active ? ascending ? 'ascending' : 'descending' : 'none'}>
          <button type="button" onClick={()=>onSort(order===pair[0] ? pair[1] : pair[0])}>{label} <span aria-hidden="true">{active ? ascending ? '↑':'↓':'↕'}</span></button>
        </th>;
      })}</tr></thead>
      <tbody>{records.map(record => {
        const { first, close, asOf, gain } = issuePerformance(record);
        const board = record.board || record.securityType;
        const venue = <td>{ipoMarket(record.market).label}{board && <small className="ipo-cell-note">{board}</small>}</td>;
        const quote = <td>{close !== null ? <>{money(close,record.currency)}<small className="ipo-cell-note">{asOf}</small></> : '—'}</td>;
        const result = <td><ReturnValue value={first}/></td>;
        const demand = <td>{multiple(record.subscriptionMultiple)}</td>;
        const rate = <td>{ballot(record.ballotRate)}</td>;
        return <tr key={record.market+'-'+record.id}><td><CompanyLink record={record} showMark context="#from-ipo-table"/></td>
          {history ? <>{result}{venue}<td>{listingLabel(record)}</td><td>{offerPrice(record)}</td><td><IssueSize record={record}/></td>
            {cn ? <><td><ReturnValue value={record.firstDayOpenPremium}/></td>{rate}{demand}</> : hk ? <>{demand}{quote}<td><ReturnValue value={gain}/></td></> : quote}
          </> : us ? <>
            <td className="ipo-exchange">{record.exchange || '—'}{board && <small className="ipo-cell-note">{board}</small>}</td>
            <td><Status record={record}/></td><td>{offerPrice(record)}</td><td>{listingLabel(record)}</td>{result}<td>{formatDate(record.filingDate || record.prospectusDate)}</td>
            <td>{pricingLabel(record)}</td><td>{sharesLabel(record.sharesOffered,issueUnit(record))}</td><td><IssueSize record={record}/></td>
          </> : cn ? <>
            <td>{board || '—'}</td><td><Status record={record}/></td><td>{formatDate(record.applyDate)}</td><td>{listingLabel(record)}</td><td>{offerPrice(record)}</td>
            {rate}{demand}<td>{money(record.issuePE)} / {money(record.industryPE)}{industryGap(record)!==null && <small className="ipo-cell-note">相对行业 {percent(industryGap(record))}</small>}</td>{result}
          </> : hk ? <>
            <td>{board || '—'}</td><td><Status record={record}/></td><td>{formatDate(record.applyDate)}{record.applyEndDate && <small className="ipo-cell-note">至 {record.applyEndDate}</small>}</td>
            <td>{pricingLabel(record)}</td><td>{listingLabel(record)}</td><td>{offerPrice(record)}</td><td><IssueSize record={record}/></td>{demand}{result}
          </> : <>{venue}<td><Status record={record}/></td><td>{formatDate(record.applyDate)}</td><td>{formatDate(record.applyEndDate)}</td>
            <td>{pricingLabel(record)}</td><td>{listingLabel(record)}</td><td>{offerPrice(record)}</td>{result}</>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

const TABLE_RETURN_KEY = 'wiseticks-ipo-table-return';
const PERFORMANCE_FILTERS = [['all','全部首日表现'],['positive','首日上涨'],['negative','首日下跌'],['flat','首日持平'],['missing','首日数据缺失']];

function readTableReturn() {
  try { return JSON.parse(sessionStorage.getItem(TABLE_RETURN_KEY) || 'null'); } catch { return null; }
}

function recordTableFrom(path) {
  const saved = readTableReturn();
  return ['#ipo-records','#ipo-history-trend'].includes(window.location.hash) && saved?.origin === path && !saved.query ? saved : null;
}

function RecordsTable({ records, market, history, loading }) {
  const path = window.location.pathname;
  const [saved] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.size ? readFilters(params,history,market) : recordTableFrom(path);
  });
  const [search,setSearch] = useState(saved?.search || '');
  const [filterMarket,setFilterMarket] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('market');
    return saved?.filterMarket ?? (history && ipoMarket(requested) ? requested : '');
  });
  const [to,setTo] = useState(saved?.to || '');
  const [days,setDays] = useState(saved?.days || 0);
  const [month,setMonth] = useState(saved?.month || '');
  const [status,setStatus] = useState(saved?.status || 'all');
  const [order,setOrder] = useState(saved?.order || 'latest');
  const [performance,setPerformance] = useState(saved?.performance || 'all');
  const [pageSize,setPageSize] = useState(() => PAGE_SIZES.includes(saved?.pageSize) ? saved.pageSize : PAGE_SIZES[0]);
  const [group,setGroup] = useState(saved?.group || '');
  const [thousand,setThousand] = useState(Boolean(saved?.thousand));
  const activeMarket = market || filterMarket;
  const groups = useMemo(() => [...new Set(records.filter(record=>record.market===activeMarket).map(recordGroup).filter(Boolean))].sort(),[records,activeMarket]);
  const [page,setPage] = useState(saved?.page || 1);
  useEffect(() => {
    if (loading) return;
    replaceView({ q:search,market:market ? '' : filterMarket,days,to,from:to ? fixedPeriod(days,filterMarket,to).from : '',
      month,status:status === 'all' ? '' : status,order:order === 'latest' ? '' : order,
      performance:performance === 'all' ? '' : performance,page:page>1 ? page : '',size:pageSize===PAGE_SIZES[0] ? '' : pageSize,
      group,exchange:'',thousand:thousand ? '1' : '' });
  },[search,filterMarket,days,to,month,status,order,performance,page,pageSize,group,thousand,market,loading]);
  const cohort = useMemo(() => history
    ? selectRecords(records,{search,market:filterMarket,days,to,history:true})
    : records,[records,history,search,filterMarket,days,to]);
  const scoped = useMemo(() => cohort.filter(row => (!group || recordGroup(row)===group) && (!thousand || (row.market==='hk' && numberValue(row.subscriptionMultiple)>=1000))),[cohort,group,thousand]);
  const filtered = useMemo(() => history
    ? selectRecords(scoped,{history:true,month,performance,order})
    : selectRecords(scoped,{search,market:market || filterMarket,status,performance,order}),
    [scoped,search,market,filterMarket,status,order,history,performance,month]);
  function resetDrill() {
    setMonth(''); setPerformance('all'); setPage(1);
  }
  function drillMonth(date) {
    setGroup(''); setThousand(false); setMonth(date); setPerformance('all'); setPage(1);
    requestAnimationFrame(() => document.getElementById('ipo-records')?.scrollIntoView({block:'start'}));
  }
  function goToPage(next) {
    setPage(next);
    document.getElementById('ipo-records')?.scrollIntoView({block:'start'});
  }
  const pages = Math.max(1,Math.ceil(filtered.length/pageSize)), step = Math.min(page,pages);
  const display = filtered.slice((step-1)*pageSize,step*pageSize);
  function rememberTable(event) {
    const link = event.target.closest('a.ipo-company-link');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    try { sessionStorage.setItem(TABLE_RETURN_KEY,JSON.stringify({ origin:path, query:window.location.search, to, anchor:link.closest("#ipo-history-trend") ? "trend" : "table", days, month, group, thousand, pageSize, detail: new URL(link.href).pathname, search, filterMarket, status, order, performance, page:step })); } catch { /* browser storage is optional */ }
  }
  const scopeControls = <><label className="ipo-search"><IPOIcon type="search"/><span className="wt-sr-only">搜索 IPO 公司或代码</span><input className="wt-input" type="search" placeholder="公司、代码或行业" value={search} onChange={event => { setSearch(event.target.value); if (history) resetDrill(); else setPage(1); }}/></label>{!market && <label><span className="wt-sr-only">筛选市场</span><select value={filterMarket} onChange={event => { setFilterMarket(event.target.value); setGroup(''); setThousand(false); resetDrill(); }}><option value="">全部市场</option>{IPO_MARKETS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}</>;
  return <>
    {history && <>
      <div className="ipo-filters ipo-history-controls">
        {scopeControls}
        <div role="group" className="ipo-period" aria-label="上市时间范围">
          {[[30,'近 30 天'],[90,'近 90 天'],[365,'近一年'],[0,'全部']].map(([value,label]) =>
            <button key={value} type="button" aria-pressed={days===value} onClick={() => { setDays(value); setTo(''); resetDrill(); }}>{label}</button>)}
        </div>
      </div>
      {loading ? <div className="ipo-panel" role="status">正在读取历史表现…</div> :
        <IPOHistoryTrend period={fixedPeriod(days,filterMarket,to)} pinned={!!to} onResetPeriod={()=>setTo('')} records={cohort} market={filterMarket || 'all'} onOpen={rememberTable} onMonthClick={drillMonth}/>}
    </>}
    <section className="ipo-panel ipo-records" id="ipo-records" aria-labelledby="ipo-records-heading"><header className="ipo-panel-heading"><div><h2 id="ipo-records-heading"><IPOArt kind="file"/>{history ? '已上市 IPO 历史' : 'IPO 发行与上市资料'}</h2><p>{history ? '下方筛选只影响明细，图表保留完整的对照样本' : '查找发行条款和市场日程'}</p></div>{!history && <Link className="ipo-inline-link" href={market ? '/ipo/history?market='+market : '/ipo/history'}>查看历史 <Arrow/></Link>}</header>
    <div className="ipo-filters">{!history && scopeControls}
      {activeMarket && groups.length>0 && <select aria-label={activeMarket==='us' ? '交易所' : '上市板块'} value={group} onChange={event=>{setGroup(event.target.value);setPage(1);}}>
        <option value="">{activeMarket==='us' ? '全部交易所' : '全部板块'}</option>
        {groups.map(name=><option key={name} value={name}>{name}</option>)}
      </select>}
      {activeMarket==='hk' && <button className="wt-button ipo-thousand" type="button" aria-pressed={thousand} onClick={()=>{setThousand(!thousand);setPage(1);}}>认购 ≥ 1,000 倍</button>}
      {month && <button className="wt-button ipo-clear-month" type="button" aria-label="取消月份筛选" onClick={() => drillMonth('')}>{month} ×</button>}
      {!history && <label><span className="wt-sr-only">筛选状态</span><select value={status} onChange={event => { setStatus(event.target.value); setPerformance('all'); setPage(1); }}>{STATUS_FILTERS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>}{<label><span className="wt-sr-only">筛选首日表现</span><select value={performance} onChange={event => { setPerformance(event.target.value); if (event.target.value!=='all') setStatus('all'); setPage(1); }}>{PERFORMANCE_FILTERS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>}<label><span className="wt-sr-only">排序</span><select value={order} onChange={event => { setOrder(event.target.value); setPage(1); }}><option value="latest">日期由近到远</option><option value="oldest">日期由远到近</option>{history && <><option value="gain-desc">首日涨幅从高到低</option><option value="gain-asc">首日涨幅从低到高</option><option value="name-asc">公司名称升序</option><option value="name-desc">公司名称降序</option><option value="market-asc">市场升序</option><option value="market-desc">市场降序</option></>}</select></label><span className="ipo-count" aria-live="polite">{loading ? '读取中…' : `${filtered.length} 条记录`}</span></div>
    {activeMarket==='hk' && thousand && <p className="ipo-demand-note">仅含报告中明确披露公开认购倍数的记录，缺少倍数的公司不参与筛选。</p>}
    {history && filterMarket==='us' && !cohort.length && !loading && <Link className="ipo-inline-link" href="/ipo/us#ipo-records">查看已收录的美股定价资料 <Arrow/></Link>}
    {display.length ? <DataTable records={display} history={history} market={activeMarket} onOpen={rememberTable} order={order} onSort={value=>{setOrder(value);setPage(1);}}/> : <div className="ipo-empty-small"><p>{loading ? '正在读取 IPO 快照…' : '没有符合当前条件的已收录资料。'}</p></div>}
    {filtered.length > PAGE_SIZES[0] && <div className="ipo-pagination"><select aria-label="每页记录数" value={pageSize} onChange={event=>{setPageSize(Number(event.target.value));goToPage(1);}}>{PAGE_SIZES.map(size=><option key={size} value={size}>每页 {size} 条</option>)}</select><button type="button" className="wt-button" disabled={step===1} onClick={() => goToPage(step-1)}>上一页</button><span>第 {step} / {pages} 页</span><button type="button" className="wt-button" disabled={step===pages} onClick={() => goToPage(step+1)}>下一页</button></div>}
  </section></>;
}

const COST_FIELDS = [
  ['price','申购价（港元 / 股）','0.01','0.01'], ['lotSize','每手股数','1','1'], ['lots','申购手数','1','1'],
  ['financing','融资比例（%）','0','1',100], ['annualRate','融资年化利率（%）','0','0.01'], ['days','融资天数','0','1'], ['fees','其他预计费用（港元）','0','0.01'],
];

function CostTool({ record }) {
  const initial = { price: record?.price ?? '', lotSize: record?.lotSizeBasis?.includes('最低申请') ? '' : record?.lotSize ?? '', lots: '1', financing: '0', annualRate: '0', days: '0', fees: '0' };
  const [values,setValues] = useState(initial);
  const result = calculateHkCost(values);
  const principal = record ? minimumApplicationPrincipal(record) : null;
  const prices = record ? [...new Set([record.price,record.priceLow,record.priceHigh].filter(value => numberValue(value)>0))] : [];
  return <section className="ipo-panel ipo-cost" id="ipo-hk-cost" aria-labelledby="ipo-cost-heading"><header className="ipo-panel-heading"><div><h2 id="ipo-cost-heading"><IPOArt kind="cost"/>港股 IPO 申购成本测算</h2><p>填写券商页面的实际申购参数和拟用融资条件</p></div><button type="button" className="wt-button" onClick={() => setValues(initial)}>重置</button></header>{record && <div className="ipo-cost-context"><div><b>{record.name}（{record.symbol}）</b><span>{offerPrice(record)}{principal && ` · 最低申请 ${principal.shares} 股`}</span></div>{prices.length>0 && <div>{prices.map(price => <button key={price} type="button" className="wt-button" onClick={() => setValues(previous => ({ ...previous, price }))}>采用 {money(price,'HKD',2)}</button>)}</div>}</div>}<div className="ipo-cost-layout"><div className="ipo-cost-inputs">{COST_FIELDS.map(([key,label,min,step,max]) => <label key={key}><span>{label}</span><input className="wt-input" type="number" inputMode="decimal" min={min} step={step} max={max} value={values[key]} onChange={event => setValues(previous => ({...previous,[key]:event.target.value}))} /></label>)}</div><div className="ipo-cost-result" aria-live="polite"><span>预计自付资金（含利息和费用）</span><strong>{result ? money(result.cash,'HKD',2) : '—'}</strong><dl><div><dt>申请金额</dt><dd>{money(result?.principal,'HKD',2)}</dd></div><div><dt>融资本金</dt><dd>{money(result?.loan,'HKD',2)}</dd></div><div><dt>估算融资利息</dt><dd>{money(result?.interest,'HKD',2)}</dd></div><div><dt>其他费用</dt><dd>{money(result?.other,'HKD',2)}</dd></div></dl><p>融资利息按本金 × 年化利率 × 天数 / 365 试算，自付金额假设利息和费用一并支付。实际冻结资金、费用、退款与获配结果以券商为准。</p></div></div></section>;
}

function Guides({ market, record }) {
  const hasCompanyProfile = record?.market === 'us' && STOCK_SYMBOLS.has(record.symbol);
  const companyHref = hasCompanyProfile ? getStockCompanyPage(record.symbol)?.path || `/stocks?view=companies&symbol=${encodeURIComponent(record.symbol)}` : '/stocks?view=companies';
  const guides = market ? IPO_GUIDES.filter(guide => !guide.market || guide.market === market || guide.market === 'all') : IPO_GUIDES;
  return <section className="ipo-panel ipo-guides"><header className="ipo-panel-heading"><div><h2><IPOArt kind="book"/>IPO 与账户学习</h2><p>先理解发行流程、费用和账户条件，再核对原始发行资料</p></div><Link className="ipo-inline-link" href={IPO_SERVICE_URL}>Wise Invest IPO 服务</Link></header><div className="ipo-guide-list"><Link href="/etf/encyclopedia"><IPOIcon type="units" tone="blue"/><b>ETF 百科</b><span>从基金成分与市场指数了解行业配置</span><Arrow/></Link><Link href="/learn/stocks"><IPOIcon type="learn" tone="violet"/><b>美股学习</b><span>认识公司、财报与证券订单</span><Arrow/></Link><Link href="/stocks?view=events"><IPOIcon type="calendar" tone="amber"/><b>市场事件日历</b><span>结合财报与市场日程核对事件</span><Arrow/></Link><Link href={companyHref}><IPOIcon type="companies" tone="teal"/><b>{hasCompanyProfile ? `${record.symbol} 公司研究` : '公司研究'}</b><span>跟进赛道、公司业务与公开信息</span><Arrow/></Link>{guides.map(guide => <Link key={guide.id} href={guide.href}><GuideMark id={guide.id}/><b>{guide.label}</b><span>{guide.description}</span></Link>)}</div></section>;
}

function DetailInfo({ label, value }) { return <div><dt>{label}</dt><dd>{value ?? '—'}</dd></div>; }

const RETAINED_FIELD_LABELS = {
  listingDate: '上市日', applyDate: '申购开始', applyEndDate: '申购截止', applyCode: '申购代码',
  price: '发行价', sharesOffered: '发行数量', firstDayGain: '首日涨跌', firstDayOpenPremium: '首日开盘涨跌',
  ballotRate: '中签率', subscriptionMultiple: '认购倍数', issuePE: '发行市盈率', industryPE: '行业市盈率',
  mainBusiness: '主营业务', underwriter: '承销商', exchange: '交易所', board: '上市板块', fullName: '公司全称',
};

function IssuanceSources({ record }) {
  const retained = Object.entries(record.retainedFields || {});
  const priorProspectus = record.prospectusSourceUrl && record.prospectusSourceUrl !== record.sourceUrl;
  if (!retained.length && !priorProspectus) return null;
  return <div className="ipo-source-notes">
    {priorProspectus && <div className="ipo-source-line"><Source name="原招股章程中的发行条款" href={record.prospectusSourceUrl}/></div>}
    {retained.length > 0 && <p className="ipo-caption">以下字段沿用此前已收录资料（原采集时间）{retained.map(([field, date]) => `${RETAINED_FIELD_LABELS[field] || field} ${formatTimestamp(date,record.market)}`).join('；')}。</p>}
  </div>;
}

function ListedTracking({ record, records }) {
  const peers = record.industry && records.filter(item => item.id !== record.id && item.industry === record.industry && item.listingDate && recordStatus(item) === 'listed');
  const peerRecords = peers ? selectRecords(peers,{ history:true }).slice(0,5) : [];
  const { close:latest, gain:total, first:firstDayGain } = issuePerformance(record);
  const listed = recordStatus(record) === 'listed';
  const firstDayDate = record.firstDayAsOf || record.listingDate;
  return <><section className="ipo-panel"><header className="ipo-panel-heading"><div><h2><IPOArt kind="trend"/>上市后跟踪</h2><p>首日涨跌按发行价计算，后续收盘价对应标注日期</p></div></header>
    <PostListing record={record}/>
    <dl className="ipo-details-grid">
      <DetailInfo label="首日涨跌" value={<ReturnValue value={firstDayGain}/>}/>
      {latest!==null && <><DetailInfo label="最近收录价格" value={money(latest,record.currency)}/>
      <DetailInfo label="报价日期" value={latest !== null ? formatTimestamp(record.latestPriceAsOf,record.market) : '—'}/>
      <DetailInfo label="与发行价相比" value={<ReturnValue value={total}/>}/></>}
      {listed && numberValue(record.firstDayOpenPremium)!==null && <DetailInfo label="首日开盘涨跌" value={<ReturnValue value={record.firstDayOpenPremium}/>}/>}
      {listed && numberValue(record.firstDayClose)!==null && <DetailInfo label="上市首日收盘价" value={money(record.firstDayClose,record.currency)}/>}
      {firstDayGain !== null && firstDayDate && <DetailInfo label="首日表现日期" value={formatDate(firstDayDate)}/>}
    </dl>
    {(firstDayGain !== null || latest !== null) && <div className="ipo-source-line ipo-quote-sources">
      {firstDayGain !== null && <Source name="首日表现来源" href={record.firstDaySourceUrl || record.sourceUrl}/>}
      {latest !== null && <Source name="最近报价来源" href={record.latestPriceSourceUrl || record.sourceUrl}/>}
    </div>}
    {firstDayGain === null && latest === null && <p className="ipo-caption">当前没有可核对的上市后表现数据。</p>}
    </section>{peerRecords.length > 0 && <section className="ipo-panel"><header className="ipo-panel-heading"><div><h2><IPOArt kind="chart"/>同行业 IPO</h2><p>{record.industry} · {ipoMarket(record.market).label}已收录上市样本，同市场发行资料对照</p></div></header><DataTable records={peerRecords} compact/></section>}</>;
}

function OfferTerms({record}) {
  // The timeline already carries all the dated events.
  const terms = [
    ['发行数量', numberValue(record.sharesOffered) === null ? null : sharesLabel(record.sharesOffered, issueUnit(record))],
    record.market === 'cn' && numberValue(record.price)>0 && numberValue(record.sharesOffered)>0
      ? ['估算发行额', amount(record.price * record.sharesOffered,record.currency)]
      : ['发行规模', amount(record.offerAmount,record.currency)],
    ['上市板块', record.board],
    ['所属行业', record.industry],
    ['证券类型', record.securityType],
    ['申购代码', record.applyCode],
  ];
  if (record.market === 'cn') {
    terms.push(['网上中签率',ballot(record.ballotRate)], ['网上申购倍数',multiple(record.subscriptionMultiple)],
      ['发行市盈率',multiple(record.issuePE)], ['行业市盈率',multiple(record.industryPE)],
      ['相对行业估值差',industryGap(record)!==null ? <ReturnValue value={industryGap(record)}/> : null]);
  }
  const pending = [];
  if (record.market === 'hk') {
    const byApplication = record.lotSizeBasis?.includes('最低申请');
    const minimum = record.minApplicationShares || (byApplication && record.lotSize);
    const applicationTerms = [
      ['每手股数', record.lotSize && !byApplication ? record.lotSize + ' 股' : null],
      ['最低申请股数', minimum ? minimum + ' 股' : null],
      ['申购倍数', numberValue(record.subscriptionMultiple) === null ? null : record.subscriptionMultiple + ' 倍'],
      ['中签率', numberValue(record.ballotRate) === null ? null : record.ballotRate + '%'],
    ];
    for (const term of applicationTerms) {
      if (term[1]) terms.push(term);
      else pending.push(term[0]);
    }
  }
  const available = terms.filter(([,value]) => value && value !== '—');
  return <>
    {available.length > 0 && <dl className="ipo-details-grid">
      {available.map(([label,value]) => <DetailInfo key={label} label={label} value={value}/>)}
    </dl>}
    {record.underwriter && <p className="ipo-agent-line"><b>{record.market==='hk' ? '保荐人' : '承销商'}</b>{record.underwriter}</p>}
    {pending.length > 0 && <details className="ipo-terms-missing">
      <summary>未收录的申购资料（{pending.length}）</summary>
      <p>{pending.join('、')}</p>
    </details>}
  </>;
}

function PriceComparison({record, performance}) {
  if (performance.close === null) return null;
  const max = Math.max(record.price,performance.close);
  const bars = [['发行价',record.price], ['收盘价',performance.close]];
  return <div className="ipo-price-comparison">
    <div><b>发行价与收盘价</b><Source name={performance.asOf + ' 收盘行情'} href={record.latestPriceSourceUrl}/></div>
    {bars.map(([label,value]) => <div className="ipo-price-line" key={label}>
      <span>{label}</span>
      <i aria-hidden="true"><i style={{width: (value / max * 100) + '%'}}/></i>
      <strong>{money(value,record.currency)}</strong>
    </div>)}
  </div>;
}

function DetailComparison({ record, records }) {
  const others = records.filter(item => item.id !== record.id);
  const active = currentIssuance(others,record.market).slice(0,2);
  const listed = selectRecords(others,{ history:true }).slice(0,4);
  const priced = record.market==='us' && !listed.length ? others.filter(item => recordStatus(item)==='priced' && (item.pricingDate || item.filingDate || item.prospectusDate)).sort((a,b) => (b.pricingDate || b.filingDate || b.prospectusDate).localeCompare(a.pricingDate || a.filingDate || a.prospectusDate)).slice(0,4) : [];
  return <section className="ipo-panel ipo-detail-comparison"><div className="ipo-panel-heading"><h2><IPOArt kind="compare"/>同市场参照</h2><Link href={`/ipo/${record.market}`}>全部 <Arrow/></Link></div>
    {active.length>0 && <><h3>近期发行安排</h3>{active.map(item => <div className="ipo-compare-row" key={item.record.id}><CompanyLink record={item.record} showMark/><div><b>{offerPrice(item.record)}</b><small>{item.label} {formatDate(item.date)}</small></div></div>)}</>}
    {listed.length>0 && <><h3>近期确认上市</h3>{listed.map(item => {
      const {first} = issuePerformance(item);
      const hasReturn = first !== null;
      return <div className="ipo-compare-row" key={item.id}><CompanyLink record={item} showMark/><div>
        <b>{hasReturn ? <ReturnValue value={first}/> : offerPrice(item)}</b>
        <small>{item.listingDate} · {hasReturn ? '首日' : '发行价'}</small>
      </div></div>;
    })}</>}
    {priced.length>0 && <><h3>近期披露定价</h3>{priced.map(item => <div className="ipo-compare-row" key={item.id}><CompanyLink record={item} showMark/><div><b>{offerPrice(item)}</b><small>{item.pricingDate || item.filingDate || item.prospectusDate}</small></div></div>)}</>}
    {!active.length && !listed.length && !priced.length && <p className="ipo-caption">暂未收录可核实的同市场参照资料。</p>}
    <p className="ipo-caption">按同一市场日期排列，未收录首日涨跌时列出发行价。</p>
  </section>;
}

function DetailPage({ record, snapshot, errors, loading, market }) {
  if (!record) return <main className="wt-main ipo-page"><div className="ipo-panel ipo-empty-small"><h1>{loading ? '正在读取公司发行资料' : errors[market] ? '暂时无法读取该 IPO 资料' : '暂未收录该 IPO 详情'}</h1><Link className="wt-button" href={`/ipo/${market}`}>返回{ipoMarket(market).label} IPO <Arrow/></Link></div></main>;
  const events = recordEvents(record).sort((a,b) => a.date.localeCompare(b.date));
  const research = researchReturn(window.location.hash, record);
  const saved = readTableReturn();
  const map = readMapReturn();
  const fromLens = window.location.hash === '#from-market-lens';
  const fromMap = map?.detail === window.location.pathname && window.location.hash === '#from-issuance-map';
  const fromTable = window.location.hash === '#from-ipo-table' && saved?.detail === window.location.pathname && /^\/ipo(?:\/(?:hk|cn|us|history))?$/.test(saved.origin);
  const principal = minimumApplicationPrincipal(record);
  const performance = issuePerformance(record);
  const offer = offerPrice(record);
  return <main className="wt-main ipo-page ipo-detail-page">
    <div className="ipo-detail-actions">{research ? <Link className="ipo-back" href={research.href}><IPOIcon type="back"/>{research.label}</Link>
      : fromLens ? <Link className="ipo-back" href={'/ipo/'+record.market+'#ipo-market-lens'}><IPOIcon type="back"/>返回市场对比</Link>
      : fromMap ? <Link className="ipo-back" href={map.origin+'#ipo-issuance-map'}><IPOIcon type="back"/>返回发行规模图</Link>
      : <Link className="ipo-back" href={fromTable ? `${saved.origin}${saved.query?.startsWith('?') ? saved.query : ''}${saved.anchor === 'trend' ? '#ipo-history-trend' : '#ipo-records'}` : `/ipo/${record.market}`}><IPOIcon type="back"/>{fromTable ? saved.anchor === 'trend' ? '返回历史趋势' : '返回筛选结果' : `返回${ipoMarket(record.market).label} IPO`}</Link>}

    <a className="wt-button" href={comparisonUrl([record,...comparableIssues(record,snapshot.records).peers.slice(0,1)])}><IPOIcon type="compare"/>新股对比</a>
    <IPOShare kind="detail" record={record}/></div>
    <header className={`ipo-detail-hero ipo-panel ipo-market-${record.market}`}><div className="ipo-detail-identity"><div className="ipo-title-row"><IssuerMark record={record}/><h1>{record.name}<span>（{record.symbol}）</span><span>IPO 发行资料</span></h1><Status record={record}/></div><p>{[ipoMarket(record.market).label, record.exchange, record.board, record.securityType, record.industry].filter(Boolean).join(' · ')}</p>{record.market==='us' && record.sourceUrl && !errors.us
        ? <div className="ipo-source-line"><Source name={record.source} href={record.sourceUrl}/>{snapshot.status==='stale' && <span className="ipo-snapshot is-stale">部分日历数据缺失</span>}</div>
        : <SnapshotNotice snapshot={snapshot} market={record.market} error={errors[record.market]}/>}</div>
      <div className="ipo-detail-key-values">
        <div><span><IPOIcon type="price" tone="violet"/>{numberValue(record.price)>0 ? '发行价' : market==='us' && record.priceLow ? '原拟定价 / 区间' : '发行价 / 区间'}</span>
          <strong>{record.symbol==='PS' && record.securityNote ? '无独立发行价' : offer==='—' ? '待披露' : offer}</strong>
          {performance.first !== null && (performance.gain !== null || record.market==='us') && <small>首日涨跌 <ReturnValue value={performance.first}/></small>}
        </div>
        {record.market==='us' && record.price && record.sharesOffered ? <div>
          <span><IPOIcon type="wallet" tone="blue"/>{record.offerAmount ? '披露发行规模' : '估算发行规模'}</span><strong>{amount(record.offerAmount || record.price*record.sharesOffered,'USD')}</strong>
          <small>{amount(record.sharesOffered)}{issueUnit(record)}</small><a className="ipo-calc-link" href="#ipo-us-cost">获配试算 →</a>
        </div> : performance.gain !== null ? <div>
          <span><IPOIcon type="market" tone="blue"/>收盘价相对发行价</span><strong><ReturnValue value={performance.gain}/></strong>
          <small className="ipo-price-date"><time>{performance.asOf}</time> <span>{money(performance.close,record.currency)}</span></small>
        </div> : performance.first !== null ? <div>
          <span><IPOIcon type="market" tone="blue"/>首日涨跌</span><strong><ReturnValue value={performance.first}/></strong>
        </div> : principal ? <div>
          <span><IPOIcon type="wallet" tone="amber"/>最低申请本金</span>
          <strong>{money(principal.high,'HKD',2)}</strong><small>{principal.shares} 股 · {principal.isRange ? '上限价' : '招股价'} · 未含费用</small><a className="ipo-calc-link" href="#ipo-hk-cost">申购试算 →</a>
        </div> : record.sharesOffered ? <div><span><IPOIcon type="units" tone="blue"/>发行数量</span><strong>{amount(record.sharesOffered)} {issueUnit(record)}</strong></div>
          : record.offerAmount ? <div><span><IPOIcon type="funds" tone="blue"/>发行规模</span><strong>{amount(record.offerAmount,record.currency)}</strong></div>
          : <div><span><IPOIcon type="calendar" tone="blue"/>上市安排</span><strong>{listingLabel(record) === '—' ? '待披露' : listingLabel(record)}</strong></div>}
      </div>
      <IssuerProfile record={record} summary={getIpoPageMeta(window.location.pathname,{[market]:snapshot})?.summary}/>
    </header>
    {record.market === 'us' ? <USOffering key={record.id} record={record} snapshot={snapshot} records={snapshot.records}>
      <IssuanceSources record={record}/>
      <PriceComparison record={record} performance={performance}/>
    </USOffering> : <div className="ipo-detail-workbench"><div className="ipo-detail-primary"><section className={`ipo-panel ipo-detail-terms ipo-market-${record.market}`}><div className="ipo-panel-heading"><div><h2><IPOArt kind="file"/>发行条款与进程</h2><p className="ipo-terms-time">{[record.statusAsOf ? `状态 ${formatTimestamp(record.statusAsOf,record.market)}` : '',record.retrievedAt ? `采集 ${formatTimestamp(record.retrievedAt,record.market)}` : '',record.updatedAt ? `资料更新 ${formatTimestamp(record.updatedAt,record.market)}`:''].filter(Boolean).map(item=><span key={item}>{item}</span>)}</p></div><Source name={record.market==='cn' ? '发行数据来源' : record.source || snapshot.source} href={record.sourceUrl || snapshot.sourceUrl}/></div>
        {events.length>0 && <ol className="ipo-timeline">{events.map(event => <li key={`${event.date}-${event.label}`}><span className={`ipo-event-type is-${event.type}`}><IPOIcon type={event.label==='申购截止' ? 'clock' : eventIcons[event.type]}/>{event.label}</span><time dateTime={event.date}>{event.date}</time></li>)}</ol>}
        <PriceComparison record={record} performance={performance}/>
        <OfferTerms record={record}/>
        <IssuanceSources record={record}/>{record.market==='hk' && <a className="ipo-cost-action ipo-detail-cost-action" href="#ipo-hk-cost"><PlatformIcon type="estimate"/> 测算申购成本 <Arrow/></a>}
      </section>
      {recordStatus(record) === 'listed' && <ListedTracking record={record} records={snapshot.records}/>}
      </div><DetailComparison record={record} records={snapshot.records}/></div>}
    {record.market==='us' && recordStatus(record) === 'listed' && <ListedTracking record={record} records={snapshot.records}/>}{record.market==='hk' && <CostTool record={record}/>}<RelatedOfferings record={record} records={snapshot.records}/><Guides market={record.market} record={record}/>
  </main>;
}

function useDetailMeta(route, snapshots, errors, loading, pathname) {
  useEffect(() => {
    if (!route || loading) return;
    const staticCanonical = document.querySelector('link[rel="canonical"]')?.href;
    if (errors[route.market] && !snapshots[route.market] && document.querySelector('script[data-wise-ipo="true"]') && staticCanonical === `${SITE_ORIGIN}${pathname}`) return;
    const meta = getIpoPageMeta(pathname, snapshots);
    document.title = meta?.title ?? '暂未收录的 IPO - WiseTicks';
    const description = meta?.description ?? '该 IPO 详情当前暂未收录，查看市场发行资料。';
    const canonical = `${SITE_ORIGIN}${meta?.path ?? pathname}`;
    const tags = [['meta[name="description"]','meta',{name:'description',content:description}],['meta[name="robots"]','meta',{name:'robots',content:meta ? 'index,follow' : 'noindex,follow'}],['meta[property="og:title"]','meta',{property:'og:title',content:document.title}],['meta[property="og:description"]','meta',{property:'og:description',content:description}],['meta[property="og:url"]','meta',{property:'og:url',content:canonical}],['link[rel="canonical"]','link',{rel:'canonical',href:canonical}]];
    document.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"]').forEach(node => node.remove());
    tags.push(['meta[name="twitter:card"]','meta',{name:'twitter:card',content:'summary'}],
      ['meta[name="twitter:title"]','meta',{name:'twitter:title',content:document.title}],
      ['meta[name="twitter:description"]','meta',{name:'twitter:description',content:description}]);
    for (const [selector, tag, attributes] of tags) {
      const node = document.head.querySelector(selector) || document.createElement(tag);
      for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      if (!node.isConnected) document.head.append(node);
    }
  }, [route,snapshots,errors,loading,pathname]);
}

export default function IPOPage({ path = window.location.pathname }) {
  const route = useMemo(() => ipoRoute(path),[path]);
  const market = route?.market;
  const { snapshots, errors, loading, refresh } = useIpoData(market);
  const records = useMemo(() => Object.values(snapshots).flatMap(snapshot => snapshot.records),[snapshots]);
  const [calendarDate,setCalendarDate] = useState(()=>ipoDate(new URLSearchParams(window.location.search).get('week')) || '');
  const [calendarMonth,setCalendarMonth] = useState(() => (calendarDate || localDate(market)).slice(0,7));
  const [costRecord,setCostRecord] = useState(null);
  function selectCalendarDate(date) {
    setCalendarDate(date);
    replaceView({ week:date });
  }
  function focusCalendar(date) {
    setCalendarMonth(date.slice(0,7));
    selectCalendarDate(date);
    document.getElementById('ipo-calendar')?.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function focusCost(record) {
    setCostRecord(record);
    document.getElementById('ipo-hk-cost')?.scrollIntoView({block:'start',behavior:'smooth'});
  }
  useDetailMeta(route,snapshots,errors,loading,path);
  useEffect(() => {
    if (loading) return;
    const target = window.location.hash.slice(1);
    if (!['ipo-us-cost','ipo-compare','ipo-issuance-map','ipo-records','ipo-hk-cost','ipo-calendar','ipo-history-trend','ipo-market-lens'].includes(target)) return;
    const frame = requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({block:'start'}));
    return () => cancelAnimationFrame(frame);
  },[loading,path]);
  if (!route) return <main className="wt-main ipo-page"><h1>页面暂无资料</h1><Link href="/ipo">返回 IPO 总览</Link></main>;
  if (route.kind==='detail') {
    const record = snapshots[market]?.records.find(item => ipoDetailPath(market,item) === path.replace(/\/$/,''));
    return <DetailPage key={path} record={record} snapshot={snapshots[market]} errors={errors} loading={loading} market={market}/>;
  }
  const pageMeta = IPO_PAGE_META.find(item => item.path === path.replace(/\/$/,''));
  const history = route.kind==='history';
  const hasCost = !history && (!market || market==='hk');
  const partialMarkets = loading ? [] : IPO_MARKETS.filter(({id}) =>
    (!market || market === id) && (errors[id] || snapshots[id]?.status !== 'ok')
  ).map(item => item.label);
  return <main className={'wt-main ipo-page' + (history ? ' ipo-history-page' : '')}>
    <header className={`ipo-heading${market ? ' is-market' : ''}`}><div className="ipo-page-title"><IPOArt kind={market || (history?'trend':'bell')}/><div><h1>{pageMeta?.heading || '全球 IPO'}</h1>{!market && <p>{history ? '按确认上市日期、发行条件和首日表现检索' : '近期招股、发行规模与上市表现'}</p>}</div></div><div className="ipo-heading-actions">
      {!market && <a className="ipo-jump-action" href={history ? '#ipo-records':'/ipo/history'}><IPOIcon type={history?'news':'market'}/>{history?'上市明细':'趋势与胜率'} <Arrow/></a>}
      {market && <a className="ipo-jump-action" href="#ipo-market-lens"><IPOIcon type="compare"/>{market==='hk'?'发行对比':market==='cn'?'打新对比':'定价对比'} <Arrow/></a>}
      <a className="ipo-jump-action" href="#ipo-issuance-map"><IPOIcon type="map"/>发行规模图 <Arrow/></a>
      {hasCost && <button className="ipo-cost-action" type="button" onClick={() => focusCost(null)}><PlatformIcon type="estimate"/> 申购成本 <Arrow/></button>}
      <button type="button" className="wt-button" onClick={refresh}><IPOIcon type="refresh"/><span>刷新<span className="ipo-refresh-label">数据</span></span></button>
    </div></header>
    {!history && <ResearchBar key={'search'+path} records={records} loading={loading} market={market} partialMarkets={partialMarkets} onPick={focusCalendar}/>}
    {market && snapshots[market] && <MarketPulse market={market} records={records}/>}
    {!history && <div className="ipo-workbench"><div className="ipo-workbench-main"><IssuanceFocus records={records} snapshots={snapshots} market={market} loading={loading} onPickDate={focusCalendar} onPickCost={focusCost}/>{market && snapshots[market] && <IPOMarketLens market={market} records={records} snapshot={snapshots[market]}/>}
      {market && <IPOIssuanceTreemap records={records} market={market}/>}</div><aside className="ipo-workbench-rail">{hasCost && <CostPreview records={records} onPickCost={focusCost}/>}<Calendar records={records} market={market} month={calendarMonth} selectedDate={calendarDate} setMonth={setCalendarMonth} setSelectedDate={selectCalendarDate}/>{!market && <HistoryPreview snapshots={snapshots}/>}{market==='us' && <MarketCoverage snapshots={snapshots} errors={errors} market={market}/>}</aside></div>}
    {!market && !history && <IPOIssuanceTreemap records={records}/>}
    <RecordsTable key={path} records={records} market={market} history={history} loading={loading}/>
    {history && <IPOIssuanceTreemap records={records} historyMode/>}
    {hasCost && <CostTool key={costRecord?.id || 'manual'} record={costRecord}/>}
    {market!=='us' && <MarketCoverage snapshots={snapshots} errors={errors} market={market} history={history}/>}
    <Guides market={market}/>
  </main>;
}
