import { useQueryResult } from './useQueryResult.js';
import { useReadingEvents } from './useReadingEvents.js';
import QuotaNoticeLink from './QuotaNoticeLink.jsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Arrow, Dialog } from '../platform/PlatformUI.jsx';
import { FundListToolbar } from '../product/FundListControls.jsx';
import MobileMarketTable, { MarketTableReading, MarketTableViewButton } from '../product/MobileMarketTable.jsx';
import { useMobileMarketTable } from '../product/useMobileMarketTable.js';
import { productRoute } from '../product/product-detail-model.js';
import catalog from '../../catalog/products.v1.json';
import { quotaView, premiumView, isCoreIndexProduct } from './tool-public-data.js';
import { querySnapshotState, sortQueryRows } from './query-table-model.js';
import { querySnapshotCsv } from './query-export.js';
import { announcementFor, matchesProduct, quotaProduct, missingQuotaShare, historicalQuotaDates, quotaHistory, quotaRows, pendingQuotaChanges, chinaDay } from './quota-history.js';
import { trackQueryAction } from './tool-events.js';

import { quotaTrend, reviewQuotaChange, noticeSummary } from './quota-trend.js';
const QuotaTrend=lazy(()=>import('./QuotaTrend.jsx'));

const identities = new Map(catalog.products.map(row => [row.code, row]));
const date = value => value ? String(value).slice(0,10) : '日期待确认';
const number = (value, digits=2) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const pct = value => Number.isFinite(value) ? `${value>0?'+':''}${value.toFixed(2)}%` : '—';
const STATES = {
  quota:[['all','全部'],['open','开放'],['limited','限额'],['suspended','暂停'],['unknown','待确认'],['stale','历史']],
  premium:[['all','全部'],['premium','溢价'],['discount','折价'],['par','平价'],['unknown','待确认']],
};
const SHARED = {
  actions:{key:'_act',label:'操作',width:108,align:'left',fixed:true},
  code:{key:'code',label:'代码',width:84,align:'left',fixed:true},
  name:{key:'name',label:'基金名称',width:200,align:'left',fixed:true},
  fee:{key:'fee_rate',label:'费率',width:76,tip:'管理费与托管费的年费率，不含买卖费用；以基金公告为准。'},
  scale:{key:'scale',label:'规模(亿)',width:88,tip:'最新披露的基金净资产。报告期见数值提示，与行情日期可能不同。'},
  rolling:{key:'rolling_1y',label:'1年收益',width:102,tip:'截至该产品净值日的近一年滚动收益，历史表现不代表未来。'},
  error:{key:'track_error',label:'跟踪误差',width:90,tip:'已披露的年化跟踪误差，披露日期见数值提示。'},
  nav:{key:'nav',label:'单位净值',width:118,tip:'基金公布的单位净值，下方保留净值日期。'},
};
const COLUMNS = {
  quota:[
    {...SHARED.actions,width:168},{...SHARED.code,label:'份额代码',width:124},SHARED.name,
    {key:'daily_limit',label:'代销额度',width:140,tip:'仅对应本行份额的代销记录，下方为快照日期。'},
    {key:'subscription_status',label:'快照状态',width:126,align:'center',tip:'历史状态仅供对照，当前能否申购请核对公告和购买渠道。'},
    {key:'code_c',label:'关联份额',width:144,align:'center',tip:'点击查看关联代码的公告列表，额度需单独核对。'},
    SHARED.fee,SHARED.scale,SHARED.rolling,
    {key:'day_change',label:'净值涨跌',width:98,tip:'对应净值日相对上一净值日的涨跌，不是场内成交价涨跌。'},
    SHARED.error,SHARED.nav,
  ],
  premium:[SHARED.actions,SHARED.code,{...SHARED.name,label:'ETF 名称'},SHARED.scale,SHARED.rolling,{key:'market_change_pct',label:'场内涨跌',width:98,tip:'下方场内价格日期对应的涨跌幅。绿色为上涨，红色为下跌。'},SHARED.fee,{key:'premium',label:'折溢价',width:138,align:'center',tip:'场内价格相对公布净值的差异。历史或跨日对照会明确标注，不视为实时交易溢价。'},{key:'market_price',label:'场内价格',width:118,tip:'公开价格快照，下方保留价格日期。'},SHARED.nav,{key:'turnover_cny_100m',label:'成交(亿)',width:96,tip:'对应场内价格日期的成交额，单位为亿元。'},{key:'tracking_index',label:'跟踪指数',width:160,align:'left',optional:true}, {...SHARED.error,optional:true}],
};

function Change({value,asOf}) {
  return <span className={`pt-query-change ${value>0?'is-up':value<0?'is-down':''}`} title={`数据日期：${date(asOf)}`}>{pct(value)}</span>;
}

function Announcement({code, children='查公告 ↗'}) {
  const link = announcementFor(code);
  return link && <QuotaNoticeLink href={link.href} className="pt-quota-announcement" aria-label={code + ' ' + link.label} title={code + ' ' + link.label}>{children}</QuotaNoticeLink>;
}

const shortTypes={all:'全部',resume:'恢复',pause:'暂停',raise:'升额',lower:'降额',limit_change:'其他'};
const changeTypes = {all:'全部变化',resume:'恢复申购',pause:'暂停申购',raise:'提高额度',lower:'降低额度',limit_change:'其他调整'};

function QuotaChanges({history, index, search, onToggle, expanded, initialChange, currentRows, today}) {
  const trackRead=useReadingEvents();
  const openDetail=event=>{
    if(!event.currentTarget.parentElement.open)trackRead(event,'qdii_detail');
  };
  const [filter, setFilter] = useState(initialChange || 'all');
  const [period, setPeriod] = useState(30);
  const [open,setOpen] = useState(false);
  const panel = useRef(null);
  useEffect(()=>{ if (expanded) panel.current.open = true; },[expanded]);
  const changes = quotaHistory(history, identities, index, search);
  const pending = pendingQuotaChanges(history, currentRows, today);
  const end = Date.parse(history?.as_of || changes[0]?.date);
  const within = period && Number.isFinite(end) ? changes.filter(c => {
    const age = (end - Date.parse(c.date))/86400000;
    return age >= 0 && age < period;
  }) : changes;
  const visible = filter === 'all' ? within : within.filter(c=>c.direction === filter);
  const row = ({row, date, from, to, kind, direction, event, pending=false}) => {
    const notice = pending ? null : reviewQuotaChange(event,history.data?.[row.code]?.data,today,history.events).notice;
    return <li key={row.code + date + kind}>
      <time dateTime={date}>{date}</time>
      <a href={productRoute(row)}>{row.code} · {row.name}</a>
      <span><strong>{changeTypes[direction]}</strong> {from} → {to}</span>
      {notice ? <QuotaNoticeLink href={notice.href}>{notice.label} ↗</QuotaNoticeLink> : <Announcement code={row.code}/>}
      {!pending && <small>{noticeSummary(notice,history.data?.[row.code]?.data,date)}{notice?.limitUrl && <> <QuotaNoticeLink href={notice.limitUrl}>同日限额公告 ↗</QuotaNoticeLink></>}</small>}
    </li>;
  };
  return <details className="pt-method pt-quota-history" ref={panel} onToggle={event=>{setOpen(event.currentTarget.open);onToggle(event);}}>
    <summary onClick={openDetail}>额度变化趋势与申购记录{changes.length > 0 && <span> · 最近变化 {changes[0].date}</span>}</summary>
    {history?.status === 'error' ? <p role="status">历史记录读取失败，收起再展开可重试。</p>
      : !history || history.status === 'loading' ? <p role="status">正在读取代销记录…</p>
      : history.status === 'empty' || (!history.events?.length && !history.series?.length) ? <p role="status">暂无代销历史存档，暂时无法判断哪些基金恢复了申购。</p>
      : <>
        {history.failed && <p role="status">本次存档更新失败，保留上次记录。重新展开可重试。</p>}
        {history.rechecking && <p role="status">正在核对代销存档…</p>}
        <div className="pt-history-head">
          <strong>{history.as_of || '日期待核实'} · {currentRows.length && pending.recorded===currentRows.length && !history.failed && !history.rechecking
            ? pending.recorded+' 只已存档' : '代销存档'}</strong>
          <select aria-label="变化记录期间" value={period} onChange={event=>{
            const next=Number(event.target.value);
            if(period!==next)trackRead(event,'qdii_filter');
            setPeriod(next);
          }}>
            <option value={0}>全部存档</option><option value={7}>近 7 天</option><option value={30}>近 30 天</option>
          </select>
        </div>
        {!history.failed && !history.rechecking && pending.recorded<currentRows.length && <section aria-label="当日临时对照">
          <p>{today} 已存档 {pending.recorded} 只。{pending.compared
            ? `另有 ${pending.compared} 只可与 ${pending.previous} 同渠道存档比较，发现 ${pending.changes.length} 条临时变化。`
            : '其余产品暂不可比，尚不能判断有无变化。'}</p>
          {pending.changes.length>0 && <ul>{pending.changes.map(item=>row({...item,pending:true}))}</ul>}
        </section>}
        <div className="pt-history-tabs" role="group" aria-label="代销变化类型">
          {Object.entries(changeTypes).map(([key,label])=>{
            const count=key==='all'?within.length:within.filter(c=>c.direction===key).length;
            return <button type="button" key={key} aria-label={label+' '+count} aria-pressed={filter===key} onClick={event=>{
              if(filter!==key)trackRead(event,'qdii_filter');
              setFilter(key);
            }}>
              <span>{shortTypes[key]}</span><span>{count}</span>
            </button>;
          })}
        </div>
        {open && <Suspense fallback={<p>正在绘制代销记录…</p>}>
          <QuotaTrend points={quotaTrend(history,identities,{index,search,period,filter,today})} period={period} label={changeTypes[filter]}/>
        </Suspense>}
        <strong>已存档变化 · {visible.length} 条</strong>
        <p>按代销记录日展示。未附原文的公告日、生效日与渠道待核实。</p>
        {visible.length ? <ul>{visible.slice(0,3).map(row)}</ul> : <p role="status">当前范围暂无{changeTypes[filter]}记录。</p>}
        {visible.length > 3 && <details key={index+search+filter+period}><summary onClick={openDetail}>查看其余 {visible.length-3} 条记录</summary>
          <ul>{visible.slice(3).map(row)}</ul></details>}
      </>}
  </details>;
}

function QueryCell({column,row,mode,onCompare}) {
  const quota=quotaView(row),premium=premiumView(row);
  const key=column.key;
  if(key==='_act')return <div className="pt-query-actions">{(isCoreIndexProduct(row,'nasdaq')||isCoreIndexProduct(row,'sp500'))&&<button type="button" aria-label={`对比 ${row.code}`} onClick={()=>onCompare(row)}>对比</button>}<a href={productRoute(row)} aria-label={`${row.code} 详情`}>详情</a>{mode==='quota'&&<Announcement code={row.code}/>}</div>;
  if(key==='code')return <a className="pt-query-code" href={productRoute(row)} aria-label={`${row.code} ${row.shareLabel||''} ${row.name}`}>{row.code}{row.shareLabel&&<span className="pt-query-share">{row.shareLabel}</span>}</a>;
  if(key==='name')return <a className="pt-query-name" href={productRoute(row)} title={row.name}>{row.name}</a>;
  if(key==='code_c')return row.code_c?<Announcement code={row.code_c}>{row.relatedLabel} {row.code_c} ↗</Announcement>:<span className="pt-query-muted">—</span>;
  if(key==='fee_rate')return <span className={row.fee_rate>=1?'pt-query-warm':'pt-query-muted'}>{Number.isFinite(row.fee_rate)?`${row.fee_rate}%`:'—'}</span>;
  if(key==='scale')return <b title={`规模报告期：${date(row.scale_as_of)}`}>{number(row.scale)}</b>;
  if(key==='rolling_1y')return <Change value={row.rolling_1y} asOf={row.rolling_1y_as_of||row.nav_date}/>;
  if(key==='day_change')return <Change value={row.day_change} asOf={row.day_change_as_of||row.nav_date}/>;
  if(key==='market_change_pct')return <Change value={row.market_change_pct??row.change_pct} asOf={row.quote_as_of}/>;
  if(key==='track_error')return <span className={row.track_error>2?'pt-query-warm':'pt-query-muted'} title={`误差披露日期：${date(row.track_error_as_of)}`}>{Number.isFinite(row.track_error)?`${row.track_error}%`:'—'}</span>;
  if(key==='daily_limit')return <><b>{quota.value}</b><small>{date(row.subscription_as_of)}</small></>;
  if(key==='subscription_status'){
    const state=querySnapshotState(row,'quota');
    const label={open:'开放',limited:'限额',suspended:'暂停',unknown:'待确认'}[state];
    return <span className={`pt-query-badge is-${quota.fresh ? state : 'muted'}`}>{label}{state!=='unknown'?(quota.fresh?'申购':' · 历史'):''}</span>;
  }
  if(key==='premium')return <><span className={`pt-query-badge pt-query-premium is-${querySnapshotState(row,'premium')}`}>{pct(premium.value)}</span><small>{premium.label}</small></>;
  if(key==='market_price')return <><b>{number(row.market_price,4)}</b><small>{date(premium.quoteDate)}</small></>;
  if(key==='nav')return <><b>{number(row.nav,4)}</b><small>{date(mode==='premium'?premium.navDate:row.nav_as_of||row.nav_date)}</small></>;
  if(key==='turnover_cny_100m')return <span title={`成交额日期：${date(row.quote_as_of)}`}>{number(row.turnover_cny_100m??row.volume)}</span>;
  return <span title={row[key]}>{row[key]||'—'}</span>;
}

function QueryReading({ row, mode }) {
  if (mode === 'quota') {
    const quota = quotaView(row);
    const state = querySnapshotState(row, 'quota');
    const tone = quota.fresh ? { open: 'positive', limited: 'caution', suspended: 'paused' }[state] : undefined;
    const snapshotLabel = { open: '开放', limited: '限额', suspended: '暂停' }[state];
    const label = quota.fresh
      ? (quota.label === quota.value ? null : quota.label)
      : (snapshotLabel ? `${snapshotLabel} · 历史` : quota.label);
    return <>
      <MarketTableReading value={[row.shareLabel,quota.value].filter(Boolean).join(' ')} label={label} tone={tone} dates={[]}/>
      <small className="pt-quota-check">{date(row.subscription_as_of)}<Announcement code={row.code}>公告 ↗</Announcement></small>
    </>;
  }

  const premium = premiumView(row);
  const state = querySnapshotState(row, 'premium');
  const label = premium.label;
  const tone = label === '同日收盘' ? { premium: 'caution', discount: 'positive' }[state] : undefined;
  return <MarketTableReading value={pct(premium.value)} label={label} tone={tone} dates={[[ '价格', premium.quoteDate ], [ '净值', premium.navDate ]]}/>;
}

export default function PublicQueries({snapshot,onCompare,onCost,initialSelection,limitsLanding}) {
  const isNarrow = useMobileMarketTable();
  const trackRead=useReadingEvents();
  const [showFullTable, setShowFullTable] = useState(false);
  const mobileLanding = Boolean(limitsLanding && isNarrow);
  const compact = mobileLanding && !showFullTable;
  const initialMode=initialSelection?.mode==='premium'?'premium':'quota';
  const [mode,setMode]=useState(initialMode);
  const [index,setIndex]=useState(initialSelection?.index||'nasdaq');
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState(initialSelection?.status||'all');
  const [sort,setSort]=useState(initialSelection?.sort||{key:initialMode==='premium'?'premium':'subscription_status',direction:initialMode==='premium'?'desc':'asc'});
  const [hidden,setHidden]=useState({quota:[],premium:COLUMNS.premium.filter(col=>col.optional).map(col=>col.key)});
  const [settings,setSettings]=useState(false);
  const [history,setHistory]=useState(null);
  const historyRequest=useRef(null);
  const openPanels=useRef(new Set());
  const today=chinaDay();
  const readHistory=async()=>{
    if(historyRequest.current)return;
    const controller=new AbortController();historyRequest.current=controller;
    setHistory(previous=>previous?.series?{...previous,rechecking:true}:{status:'loading'});
    const timer=setTimeout(()=>controller.abort(),15000);
    try {
      const response=await fetch('/api/subscription_history',{signal:controller.signal,cache:'no-store'});
      if(!response.ok)throw new Error('history');
      const payload=await response.json();
      if(!Array.isArray(payload?.events)||!Array.isArray(payload?.series))throw new Error('history');
      if(!controller.signal.aborted)setHistory(payload);
    } catch {
      setHistory(previous=>previous?.series?{...previous,rechecking:false,failed:true}:{status:'error'});
    } finally {clearTimeout(timer);historyRequest.current=null;}
  };
  const loadHistory=event=>{
    const panel=event.currentTarget;
    if(!panel.open){openPanels.current.delete(panel);return;}
    openPanels.current.add(panel);
    if(!history?.series || history.failed || history.as_of!==today)readHistory();
  };
  useEffect(()=>()=>historyRequest.current?.abort(),[]);
  useEffect(()=>{
    if(!limitsLanding)return;
    const resume=()=>{
      if(!document.hidden && [...openPanels.current].some(p=>p.isConnected && p.open))readHistory();
    };
    resume();
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  },[limitsLanding,today]);
  const section=snapshot.meta?.[mode==='quota'?'funds':'etfs'];
  const data=mode==='quota'?quotaRows(snapshot.meta,today,Boolean(snapshot.error)):section?.data||[];
  const products=data.map(row=>mode==='quota' ? quotaProduct(row,identities.get(row.code))
    : {...identities.get(row.code),...row,product_type:'etf'});
  const scoped=products.filter(row=>matchesProduct(row,index,search));
  const missingShare=mode==='quota' && !scoped.length && missingQuotaShare(products,index,search);
  const currentCount=scoped.filter(row=>quotaView(row).fresh).length;
  const [lastObserved,setLastObserved]=useState(null);
  useEffect(()=>{
    if (limitsLanding && mode==='quota' && currentCount && snapshot.meta?.generated_at) {
      setLastObserved({index,search,time:snapshot.meta.generated_at.slice(0,16).replace('T',' ')});
    }
  },[limitsLanding,mode,currentCount,snapshot.meta?.generated_at,index,search]);
  const lastTime=lastObserved?.index===index && lastObserved?.search===search && lastObserved.time;
  const matchesStatus=(row,key)=>key==='all'||(mode==='quota' ? quotaView(row).group : querySnapshotState(row,mode))===key;
  const statuses=STATES[mode];
  const rows=sortQueryRows(scoped.filter(row=>matchesStatus(row,status)),sort.key,sort.direction);
  const historyDates=mode==='quota' && historicalQuotaDates(rows);
  const keyFor = (q, scope, state) => JSON.stringify([q.trim(), scope, state]);
  const recordResult = useQueryResult('tools', mode, keyFor(search, index, status),
    !snapshot.loading && !snapshot.error && section?.status === 'fresh' &&
    rows.some(row => mode === 'quota' ? quotaView(row).fresh :
      premiumView(row).fresh));
  const columns=COLUMNS[mode].filter(col=>!hidden[mode].includes(col.key));
  const tableWidth=columns.reduce((sum,col)=>sum+col.width,0);
  const changeMode=value=>{
    setMode(value);
    setStatus('all');
    if(value==='premium'&&index==='us_active')setIndex('all');
    setSort({key:value==='premium'?'premium':'subscription_status',direction:value==='premium'?'desc':'asc'});
    if(value!==mode)trackQueryAction('change',value);
  };
  const sortColumn=key=>setSort(previous=>({key,direction:previous.key===key&&previous.direction==='asc'?'desc':'asc'}));
  const clearFilters=()=>{setSearch('');setStatus('all');setIndex('all');};
  const download=()=>{
    const url=URL.createObjectURL(new Blob([querySnapshotCsv(rows,mode)],{type:'text/csv;charset=utf-8;'}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=`${mode==='quota'?'基金额度':'ETF折溢价'}-${date(section?.as_of)}.csv`;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    trackQueryAction('download',mode);
  };
  const queryActions = <>
    <button className="wt-text-button" type="button" onClick={download} disabled={!rows.length}>导出 CSV</button>
    <button className="wt-text-button" type="button" onClick={snapshot.refresh} disabled={snapshot.loading}>{snapshot.loading?'读取数据…':'刷新数据'}</button>
    <a href={mode==='premium'?'/etf':index==='sp500'?'/sp500':index==='us_active'?'/active':index==='all'?'/indices':'/nasdaq'}>{mode==='premium'?'完整 ETF 列表':index==='all'?'ETF 总览':'完整基金列表'}<Arrow/></a>
  </>;
  return <>
    <div className="pt-query-top">
    <header className="pt-query-heading">
      <div className="pt-query-title"><h2>{mode==='quota'?'基金申购额度':'场内 ETF 折溢价'}</h2><span>{rows.length} 只</span><small>{mode==='quota' && data.length ? `${today} · 当日更新 ${currentCount}/${scoped.length} 只` : `${section?.status==='stale'?'历史快照':'数据截至'} · ${date(section?.as_of)}`}</small></div>
      {mobileLanding
        ? <details className="pt-query-more"><summary>操作</summary><div className="pt-query-heading-actions">{queryActions}</div></details>
        : <div className="pt-query-heading-actions">{queryActions}</div>}
    </header>
    <div className="pt-query-scope">
      <div className="wt-tabs" role="group" aria-label="查询内容"><button type="button" aria-pressed={mode==='quota'} onClick={()=>changeMode('quota')}>{mobileLanding?'查额度':'场外申购额度'}</button><button type="button" aria-pressed={mode==='premium'} onClick={()=>changeMode('premium')}>{mobileLanding?'查溢价':'场内折溢价'}</button></div>
      <label>{!mobileLanding&&<span>查看范围</span>}<select className="wt-input" aria-label="查看范围" value={index} onChange={event=>{
        const scope = event.target.value;
        setIndex(scope);
        recordResult('filter', keyFor(search, scope, status));
      }}><option value="nasdaq">纳指 100</option><option value="sp500">标普 500</option>{limitsLanding&&mode==='quota'&&<option value="us_active">主动管理</option>}<option value="all">全部产品</option></select></label>
    </div>
    </div>
    <div className="pt-query-controls"><FundListToolbar onSettings={compact?undefined:()=>setSettings(true)} viewAction={mobileLanding&&<MarketTableViewButton compact={compact} onClick={()=>setShowFullTable(full=>!full)}/>} search={<div className="pt-query-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input className="wt-input" aria-label="搜索名称或代码" placeholder="搜索基金名称或代码…" autoComplete="off" value={search} onChange={event=>{
      const q = event.target.value;
      setSearch(q);
      recordResult('search', q.trim() && keyFor(q, index, status));
    }}/></div>} status={<div className={`pt-query-filters is-${mode}`} role="group" aria-label={mode==='quota'?'快照申购状态':'快照折溢价'}>{statuses.map(([key,label])=><button key={key} type="button" aria-pressed={status===key} onClick={()=>{
      if (key === status) return;
      setStatus(key);
      recordResult('filter', keyFor(search, index, key));
    }}>{label}<span>{key==='all'?scoped.length:scoped.filter(row=>matchesStatus(row,key)).length}</span></button>)}</div>}/></div>
    <p className="pt-query-notice" role="status">
      {snapshot.error?'公开数据暂时无法刷新，已有数据保留原日期。':snapshot.loading?'正在读取公开快照…':historyDates
        ? `历史快照（${historyDates}），今日待核实。${lastTime && !mobileLanding?'上次读取到当日数据：'+lastTime+'。':''}`
        : mode==='premium' ? (section?.status==='stale'?`历史快照（${date(section.as_of)}）仅供对照，不代表实时交易溢价。`:'价格与净值可能不同日，请结合各自日期查看。') : ''}
      {mode==='quota' && (mobileLanding ? '仅含本份额代销，其他份额及直销另查。' : '代销额度只对应本行代码。其他份额和基金公司直销请另查公告。')}
    </p>
    {mode==='quota' && <QuotaChanges currentRows={scoped} today={today} expanded={initialSelection?.changes} initialChange={initialSelection?.change} history={history} index={index} search={search} onToggle={loadHistory}/>}
    {compact ? <MobileMarketTable rows={rows} hrefFor={productRoute} nameLabel={mode==='quota'?'基金':'ETF'} metricLabel={mode==='quota'?'代销额度':'参考折溢价'} metricKey={mode==='quota'?'daily_limit':'premium'} sortKey={sort.key} sortDirection={sort.direction} onSort={sortColumn} renderReading={row=><QueryReading row={row} mode={mode}/>}/> :
    <div className="wt-data-table pt-query-scroll" role="region" tabIndex="0" aria-label={mode==='quota'?'公开申购额度表，可横向滚动':'公开折溢价表，可横向滚动'}>
      <table className={`pt-query-table is-${mode}`} style={{minWidth:tableWidth}}>
        <colgroup>{columns.map(col=><col key={col.key} style={{width:col.key==='name'?undefined:col.width}}/>)}</colgroup>
        <thead><tr>{columns.map(col=><th key={col.key} data-column={col.key} style={{textAlign:col.align||'right'}} aria-sort={sort.key===col.key?(sort.direction==='asc'?'ascending':'descending'):undefined}>{col.key==='_act'?col.label:<button type="button" className="pt-query-sort" title={col.tip||col.label} aria-label={`按${col.label}排序${col.tip?`。${col.tip}`:''}`} onClick={()=>sortColumn(col.key)}><span>{col.label}</span>{col.tip&&<span className="pt-query-help" aria-hidden="true">?</span>}<span className={sort.key===col.key?'is-active':''} aria-hidden="true">{sort.key===col.key?(sort.direction==='asc'?'↑':'↓'):'↕'}</span></button>}</th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.code}>{columns.map(col=><td key={col.key} data-column={col.key} style={{textAlign:col.align||'right'}}><QueryCell column={col} row={row} mode={mode} onCompare={onCompare}/></td>)}</tr>)}</tbody>
      </table>
    </div>}
    {!rows.length&&<div className="pt-empty">{snapshot.loading?'正在载入产品…':section?.data?.length?<>{missingShare ? <p>{missingShare.code} {missingShare.label} 暂无独立代销记录，不能沿用 {missingShare.otherCode} 的额度。<Announcement code={missingShare.code}/></p> : <p>没有符合条件的产品。</p>}<button className="wt-text-button" type="button" onClick={clearFilters}>清除筛选</button></>:'暂无可用数据，请稍后刷新。'}</div>}
    <div className="pt-query-footer"><span>显示 {rows.length} / {scoped.length} 只 · 当前筛选仅在本页使用</span><span>点击表头排序 · 数值保留各自日期</span>{!compact&&<span className="pt-query-scroll-hint">左右滑动查看全部字段 →</span>}</div>
    {mode==='quota'&&<details className="pt-method" onToggle={loadHistory}><summary onClick={event=>{
      if(!event.currentTarget.parentElement.open)trackRead(event,'qdii_detail');
    }}>已存档的额度变化</summary><p>全站基金的存档统计，与当前表格筛选无关；历史状态不代表现在可买。</p>{history?.status==='loading'?<p role="status">正在读取历史记录…</p>:history?.status==='error'?<p role="status">历史记录暂时无法读取，收起后可重新展开。</p>:history?.series?.length?<div className="pt-query-scroll"><table className="pt-query-table"><thead><tr><th>存档日期</th><th>开放</th><th>限额</th><th>暂停</th></tr></thead><tbody>{history.series.slice(-15).map(item=><tr key={item.date}><td>{item.date}</td><td>{item.open??'—'}</td><td>{item.limited??'—'}</td><td>{item.suspended??'—'}</td></tr>)}</tbody></table></div>:<p>暂无已存档记录，不补造历史数据。</p>}</details>}
    <details className="pt-method"><summary>数据口径与日期说明</summary><p>{mode==='quota'?'额度来自东方财富基金接口，按本行基金代码记录代销平台的申购状态。快照日期是平台记录日。点击“查公告”打开该代码的公告列表，核对生效日期、份额和销售渠道。':'场内价格与东方财富基金净值可能不在同一天。正值为价格高于净值，负值为折价；历史与跨日对照会在数值下方标明，不能作为实时交易状态。'}规模、费率、收益和跟踪误差沿用已披露数据；报告期或计算日期可查看数值提示，缺失显示“—”。</p></details>
    <div className="pt-next-step"><b>比较过产品，再算一笔买入成本</b><button className="wt-button wt-primary" type="button" onClick={onCost}>打开成本计算<Arrow/></button></div>
    {settings&&<Dialog title="查询列表显示字段" className="pm-columns-dialog pt-query-columns" onClose={()=>setSettings(false)}><p>代码、名称和操作固定展示，其余字段可按需调整。</p><div className="pm-columns-grid">{COLUMNS[mode].map(col=><label key={col.key}><input type="checkbox" checked={!hidden[mode].includes(col.key)} disabled={col.fixed} onChange={()=>setHidden(previous=>({...previous,[mode]:previous[mode].includes(col.key)?previous[mode].filter(key=>key!==col.key):[...previous[mode],col.key]}))}/>{col.label}</label>)}</div><button className="pm-button" type="button" onClick={()=>setHidden(previous=>({...previous,[mode]:[]}))}>显示全部字段</button></Dialog>}
  </>;
}
