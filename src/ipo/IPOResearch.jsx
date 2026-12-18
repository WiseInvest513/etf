import { issueUnit } from './ipo-security.js';
import { useMemo, useState } from 'react';
import { IPOArt, IPOIcon, IssuerMark } from './IPOIcons.jsx';
import { IPOShare } from './IPOShare.jsx';
import { amount, firstDayReturn, minimumApplicationPrincipal, money, offerPrice, percent, selectRecords } from './ipo-model.js';
import { ipoDetailPath, ipoMarketLabel, ipoSourceUrl, ipoStatusLabel } from './ipo-seo.js';
import { comparableIssues, comparisonUrl, grossRange, issuerLinks, recordKey, scheduleGroups } from './ipo-research.js';
import { replaceView } from './ipo-view.js';

function Company({ row, children, context = '' }) {
  const path = ipoDetailPath(row.market,row);
  return path ? <a href={path + context}>{children || row.name}</a> : <span>{children || row.name}</span>;
}

function gross(r) {
  const range = grossRange(r);
  if (!range) return '—';
  return amount(range[0],r.currency) + (range[1]===range[0] ? '' : ' – '+amount(range[1]));
}
function Return({ value }) {
  return <b className={value > 0 ? 'ipo-gain' : value < 0 ? 'ipo-loss' : ''}>{percent(value)}</b>;
}
const fields = [
  ['市场', 'macro', 'blue', r=>[ipoMarketLabel(r.market), r.board || r.exchange].filter(Boolean).join(' · ')],
  ['行业', 'sectors', 'violet', r=>r.industry], ['阶段', 'stage', 'teal',r=>ipoStatusLabel(r.market,r)], ['发行价 / 区间', 'price', 'amber', offerPrice],
  ['发行数量', 'units', 'blue',r=> r.sharesOffered && amount(r.sharesOffered)+(issueUnit(r))],
  ['发行规模¹', 'funds', 'violet', gross],
  ['最低申请股数', 'buy', 'blue',r=>r.minApplicationShares && r.minApplicationShares+' 股'],
  ['最低本金¹', 'wallet', 'amber',r=>{
    const p = minimumApplicationPrincipal(r);
    return p && money(p.high,r.currency)+(p.isRange?'（上限价）':'');
  }], ['申购截止', 'clock', 'amber',r=>r.applyEndDate], ['定价日', 'calendar', 'blue',r=>r.pricingDate],
  ['预计上市', 'rocket', 'violet',r=>!r.listingDate && r.expectedDateKind==='listing' && r.expectedDate],
  ['首个交易日', 'calendar', 'teal',r=>r.listingDate], ['网上中签率', 'target', 'blue',r=>r.ballotRate!=null && r.ballotRate.toFixed(4)+'%'],
  ['认购倍数', 'active', 'violet',r=>r.subscriptionMultiple!=null && r.subscriptionMultiple+' 倍'], ['发行市盈率', 'estimate', 'teal',r=>r.issuePE],
  ...[1,5,30,90].map(n=>[n===1?'首日涨跌':'第 '+n+' 日','market','blue',r=>{
    const v = n===1 ? firstDayReturn(r) : r.milestones?.[n]?.gain;
    return v!=null && <Return value={v}/>;
  }]),
  ['发行资料', 'news', 'blue',r=>ipoSourceUrl(r.sourceUrl) && <a href={ipoSourceUrl(r.sourceUrl)} target="_blank" rel="noreferrer">查看原文 ↗</a>],
];

function Compare({ rows, toggle, market }) {
  const context = '#from-compare=' + (market || 'all') + '/' + rows.map(recordKey).join(',');
  return <section className="ipo-compare" id="ipo-compare" aria-label="新股横向对比">
    <header><h2><IPOArt kind="compare"/>新股对比 <small>{rows.length} / 5</small></h2>
      {rows.length>=2 && <IPOShare kind="compare" records={rows} path={comparisonUrl(rows)}/>}</header>
    {rows.length<2 && <p role="status">搜索或选择 2 至 5 家公司，比较发行条款与上市表现。</p>}
    {rows.length>0 && <><div className="ipo-matrix" tabIndex={0} role="region" aria-label="横向滚动查看发行对比">
      <table><thead><tr><th scope="col"><IPOIcon type="companies" tone="blue"/>发行人</th>{rows.map(r=><th scope="col" data-market={r.market} key={recordKey(r)}>
        <div className="ipo-matrix-issuer">
          <Company row={r} context={context}><IssuerMark record={r} compact/><b>{r.name}</b><small>{r.symbol}</small></Company>
          <button type="button" aria-label={'移除'+r.name} onClick={()=>toggle(r)}><IPOIcon type="close"/></button>
        </div></th>)}</tr></thead>
        <tbody>{fields.map(([name,icon,tone,get])=>{
          const values = rows.map(get);
          if (values.every(v=>!v && v!==0) && name!=='首日涨跌') return null;
          return <tr key={name}><th scope="row"><span className="ipo-field-label"><IPOIcon type={icon} tone={tone}/>{name}</span></th>{values.map((v,i)=><td key={recordKey(rows[i])}>{v===0 ? 0 : v || '—'}</td>)}</tr>;
        })}</tbody></table>
    </div><p>¹ 原币列示，未换汇。最低本金不含费用。缺少披露总额时按发行价乘发行数量估算。涨跌按第 N 个交易日收盘相对发行价计算，缺失记为「—」。</p></>}
  </section>;
}

function QuickDates({ records, loading, onPick, market, partialMarkets }) {
  const incomplete = partialMarkets.length > 0;
  const groups = useMemo(()=>scheduleGroups(records),[records]);
  const [active,setActive] = useState(-1);
  const focus = groups[active];
  return <>
    <div className="ipo-fast-dates">{groups.map(({label,items},i)=>
      <button key={label} type="button" aria-expanded={active===i} onClick={()=>setActive(active===i ? -1:i)}>
        <IPOArt kind={['apply','clock','launch'][i]}/><span>{label}</span><b>{loading ? '…' : incomplete && !items.length ? '—' : items.length}</b></button>)}
    </div>
    {focus && <div className="ipo-fast-panel">
      {incomplete && <p>{partialMarkets.join('、')}日历暂不完整，数量仅统计已收录的新股。</p>}
      {focus.items.map(({row,date,label})=><div key={recordKey(row)}><Company row={row} context={'#from-calendar=' + (market || 'all') + '/' + date}/><span>{ipoMarketLabel(row.market)} · {row.symbol}</span>
        <button type="button" onClick={()=>onPick(date)}>{date.slice(5)} {label} →</button></div>)}
      {!focus.items.length && <p>已收录日程中暂无{focus.label}的新股。<a href="#ipo-calendar">查看完整月历 →</a></p>}
    </div>}
  </>;
}

export function ResearchBar({ records, loading, onPick, market, partialMarkets = [] }) {
  const [query,setQuery] = useState('');
  const [keys,setKeys] = useState(()=>[...new Set((new URLSearchParams(location.search).get('compare')||'').split(',').filter(Boolean))].slice(0,5));
  const [open,setOpen] = useState(!!keys.length || location.hash==='#ipo-compare');
  const selected = keys.map(key=>records.find(r=>recordKey(r)===key)).filter(Boolean);
  const matches = useMemo(()=>{
    if (!query.trim()) return [];
    const q = query.trim().toUpperCase();
    return selectRecords(records,{search:query}).sort((a,b)=>Number(b.symbol===q)-Number(a.symbol===q));
  },[records,query]);
  const suggestions = !open ? [] : selected.length ? comparableIssues(selected[0],records).peers
    : records.filter(r=>ipoDetailPath(r.market,r)).slice(0,5);
  function toggle(row) {
    const key = recordKey(row);
    const ids = selected.map(recordKey);
    const next = ids.includes(key) ? ids.filter(k=>k!==key) : [...ids,key].slice(0,5);
    setKeys(next);
    setOpen(true);
    setQuery('');
    replaceView({compare:next.join(',')});
  }
  function expand() {
    if (open && location.hash==='#ipo-compare') window.history.replaceState(window.history.state,'',location.pathname+location.search);
    replaceView({compare:open?'':keys.join(',')});
    setOpen(!open);
  }
  const results = query.trim() ? matches.slice(0,6) : open && selected.length<5 ? suggestions.filter(r=>!keys.includes(recordKey(r))) : [];
  return <section className="ipo-panel ipo-research" aria-label="新股查询和日程">
    <div className="ipo-fast-search"><label className="ipo-search"><IPOIcon type="search"/><input className="wt-input" type="search" aria-label="搜索公司名或股票代码" maxLength={120}
      placeholder="公司名或代码" value={query}
      onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
        if (e.nativeEvent.isComposing) return;
        if (e.key==='Escape') setQuery('');
        const first = matches[0];
        if (e.key==='Enter' && first) {
          if (open && (keys.length<5 || keys.includes(recordKey(first)))) toggle(first);
          else if (!open && ipoDetailPath(first.market,first)) location.assign(ipoDetailPath(first.market,first));
        }
      }}/></label>
      <button className="wt-button" type="button" aria-expanded={open} onClick={expand}><IPOIcon type="compare"/>{open?'收起对比':'新股对比'}{keys.length>0 && ' · '+keys.length}</button>
    </div>
    {!open && !query.trim() && <QuickDates market={market} partialMarkets={partialMarkets} records={records} onPick={onPick} loading={loading}/>}
    {(query.trim() || results.length>0) && <div className="ipo-matches">
      <p aria-live="polite">{query.trim() ? loading ? '正在读取…' : '找到 '+matches.length+' 条记录' : '加入对比'}
        {matches.length>6 && <a href={'/ipo'+(market?'/'+market:'')+'?q='+encodeURIComponent(query)+'#ipo-records'}>查看全部 →</a>}</p>
      {results.map(row=><div key={recordKey(row)}>
        <IssuerMark record={row}/><Company row={row}><b>{row.name}</b><small>{ipoMarketLabel(row.market)} · {row.symbol} · {ipoStatusLabel(row.market,row)}</small></Company>
        <span>{offerPrice(row)}</span><button type="button" className="wt-button" onClick={()=>toggle(row)}
          disabled={!keys.includes(recordKey(row)) && selected.length>=5}>{keys.includes(recordKey(row)) ? '移除' : selected.length>=5 ? '已满' : '+ 对比'}</button></div>)}
    </div>}
    {open && <Compare market={market} rows={selected} toggle={toggle}/>}
  </section>;
}

export function IssuerProfile({record:r, summary}) {
  const source = ipoSourceUrl(r.profileSourceUrl || r.industrySourceUrl || r.identitySourceUrl || r.sourceUrl);
  return <div className="ipo-profile">
    {r.nameEn && r.nameEn!==r.name && <p>{[r.fullNameZh,r.nameEn].filter(Boolean).join(' · ')}</p>}
    {r.mainBusiness && <p><b><IPOIcon type="companies" tone="blue"/>主营业务</b> {r.mainBusiness} {source && <a style={{whiteSpace:"nowrap"}} href={source} target="_blank" rel="noreferrer">资料来源 ↗</a>}</p>}
    {r.sic && ipoSourceUrl(r.industrySourceUrl) ? <p><a href={r.industrySourceUrl} target="_blank" rel="noreferrer">SEC 行业分类 {r.sic} · {r.secIndustry} ↗</a>
      {r.filingSourceUrl && <> <a href={r.filingSourceUrl} target="_blank" rel="noreferrer">招股书 {r.filingDate} ↗</a></>}</p> :
      !r.mainBusiness && r.industry && source && <a href={source} target="_blank" rel="noreferrer">行业资料 ↗</a>}
    {r.securityNote && !(r.mainBusiness && r.securityType==='SPAC unit') && <p>{r.securityNote} {ipoSourceUrl(r.securitySourceUrl) && <a href={r.securitySourceUrl} target="_blank" rel="noreferrer">证券条款 ↗</a>}</p>}
    <p>{summary}</p>
    {issuerLinks(r).map(([href,label])=><a key={href} href={href}>{label} → </a>)}
  </div>;
}

export function RelatedOfferings({ record, records }) {
  const { peers, reason } = comparableIssues(record,records);
  if (!peers.length) return null;
  return <section className="ipo-panel ipo-related">
    <header className="ipo-panel-heading"><div><h2><IPOArt kind="compare"/>同市场新股对照</h2><p>{reason}</p></div>
      <a className="wt-button" href={comparisonUrl([record,...peers])}>横向对比 →</a></header>
    <div>{peers.map(row=><Company key={row.id} row={row}><strong className="ipo-peer-title"><IssuerMark record={row} compact/>{row.name}</strong>
      <small>{row.symbol} · {offerPrice(row)}</small><span>发行规模¹ {gross(row)}</span>
      {row.listingDate && <span>首日 <Return value={firstDayReturn(row)}/></span>}</Company>)}</div>
    <p className="ipo-caption">¹ 缺少披露总额时按发行价和数量估算，区间取上下限。</p>
  </section>;
}

export function PostListing({record:r}) {
  const first = firstDayReturn(r);
  return <><div className="ipo-track">
    {[1,5,30,90].map(n=>{
      const pt = r.milestones?.[n];
      const gain = n===1 ? first : pt?.gain;
      const date = pt?.date || (n===1 && first!=null && r.listingDate);
      const url = ipoSourceUrl(pt?.sourceUrl || (n===1 && (r.firstDaySourceUrl || r.sourceUrl)));
      return <div key={n}><span>{n===1?'首个交易日':'第 '+n+' 个交易日'}</span>
        <Return value={gain}/><small>{pt ? money(pt.close,r.currency) : gain==null ? '暂无记录' : '首日表现'}</small>
        {date && url && <a href={url} target="_blank" rel="noreferrer">{date} ↗</a>}</div>;
    })}</div>
    <p className="ipo-caption">各交易日收盘相对发行价的累计涨跌，未计费用和分红。未到交易日或缺少可核对的报价时留空。
      {ipoSourceUrl(r.listingSourceUrl) && <a href={r.listingSourceUrl} target="_blank" rel="noreferrer">核对首个交易日 ↗</a>}</p></>;
}
