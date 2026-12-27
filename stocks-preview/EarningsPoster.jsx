import {useRef,useState} from 'react';
import {Arrow,Dialog} from '../src/platform/PlatformUI.jsx';
import {EARNINGS_SEO,SITE_ORIGIN} from '../src/seo/seo-content.js';
import {EarningsCompanyMark} from './EarningsCompanyMark.jsx';
import EarningsPosterPreview from './EarningsPosterPreview.jsx';
import {NAMES} from './stock-content.js';
import {EXTRA_NAMES,dateTime} from './stock-model.js';
import {calendarBackupSources,emptyCalendarDayMessage,posterDays,periodHealth,SESSION_LABELS} from './earnings-calendar-model.js';
import {EARNINGS_LOGO_ATTRIBUTION,getEarningsLogo} from './earnings-logo-sources.js';
import {exportEarningsPoster} from './earnings-poster-image.js';

const LABELS=['周一','周二','周三','周四','周五'];
const SESSION_MARKS={before:'☀',after:'☾',unknown:'◷'};
const SITE='wise-etf.com';
const shortDate=date=>date.slice(5).replace('-','/');
const eventName=event=>NAMES[event.symbol]||EXTRA_NAMES[event.symbol]||event.name||event.symbol;
const eventSession=event=>SESSION_LABELS[event.session]||SESSION_LABELS.unknown;
const etfLabel=etfs=>etfs.map(etf=>etf.ticker).join(' / ');

function PosterFocus({entries,holdings}){
  if (!entries.length) return null;
  return <section className="sp-poster-focus" aria-label="赛道焦点">
    <header><h3>赛道焦点</h3>{entries.length>4&&<span className="sp-poster-focus-count">图内重点 {entries.length} 家</span>}</header>
    <div className="sp-poster-focus-grid">
      {entries.slice(0,4).map(event=>{
        const etfs=holdings(event);
        return <div className="sp-poster-focus-item" key={`${event.date}:${event.symbol}`}>
          <EarningsCompanyMark event={event} eager/>
          <div className="sp-poster-focus-copy">
            <b>{event.symbol}</b>
            {eventName(event)!==event.symbol&&<span>{eventName(event)}</span>}
            <small>{shortDate(event.date)} · {event.eventType==='call'?'电话会议':eventSession(event)} · {event.confirmation==='confirmed'?'官方确认':'日历估计'}</small>
            {etfs.length>0&&<span className="sp-poster-etf">ETF · {etfLabel(etfs)}</span>}
          </div>
        </div>;
      })}
    </div>
  </section>;
}

function PosterDay({day,label,coverage,holdings}){
  const covered=Boolean(coverage?.lastSuccessAt||coverage?.isFallback);
  return <section>
    <header>
      <div className="sp-poster-day-label"><time dateTime={day.date}>{shortDate(day.date)}</time><b>{label}</b></div>
      {(covered||day.total>0)&&<span className="sp-poster-day-count">{day.total} 家</span>}
    </header>
    {coverage?.isFallback&&<p className="sp-poster-more">备用日历</p>}
    <div className="sp-poster-day-sessions">{Object.entries(SESSION_LABELS).map(([session,label])=>{
      const rows=day.events.filter(e=>(e.session||'unknown')===session);
      if (session==='unknown'&&!rows.length) return null;
      return <div className={`sp-poster-session is-${session}`} key={session}>
        <h3><span aria-hidden="true">{SESSION_MARKS[session]}</span>{label}</h3>
        <div className="sp-poster-company-grid">{rows.map(event=>{
          const etfs=holdings(event);
          const confirmed=event.confirmation==='confirmed';
          const name=eventName(event);
          return <div className="sp-poster-company" key={event.symbol} title={name}>
            <EarningsCompanyMark event={event} eager/>
            <span className="sp-poster-ticker">
              <b>{event.symbol}</b>
              <span className={`sp-poster-status${confirmed?' is-confirmed':''}`} aria-label={confirmed?'官方确认':'日历估计'}>{confirmed?'●':'○'}</span>
            </span>
            <span className="sp-poster-company-name">{event.eventType==='call'?'电话会议':name!==event.symbol?name:''}</span>
            {etfs.length>0&&<span className="sp-poster-tile-etf">{etfLabel(etfs)}</span>}
          </div>;
        })}</div>
      </div>;
    })}</div>
    {!day.events.length&&<p className="sp-poster-empty">{emptyCalendarDayMessage(coverage,{hasUnfilteredEvents:Boolean(coverage?.events?.length)})}</p>}
    {day.total>day.events.length&&<p className="sp-poster-more">另有 {day.total-day.events.length} 家 · 站内查看</p>}
  </section>;
}

export default function EarningsPoster({events,anchor,coverage,tracked,filtered,selectionLabel,etfHoldings,onClose}){
  const ref=useRef(null),[busy,setBusy]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [expanded,setExpanded]=useState(false);
  const days=posterDays(events,anchor,8,tracked),shown=days.reduce((n,d)=>n+d.events.length,0);
  const total=days.reduce((n,d)=>n+d.total,0),health=periodHealth(coverage,days.map(d=>d.date));
  const backupSources=calendarBackupSources(coverage,days.map(day=>day.date));
  const included=days.flatMap(day=>day.events);
  const focus=included.filter(event=>tracked?.has(event.symbol));
  const showCredit=included.some(event=>getEarningsLogo(event.symbol,event.name)?.attribution);
  const holdings=event=>tracked?.has(event.symbol)?etfHoldings?.get(event.symbol)||[]:[];
  const sources=[...new Map(included.flatMap(holdings).map(item=>[item.ticker,item])).values()];
  const [first,last]=[days[0].date,days.at(-1).date];
  const firstYear=first.slice(0,4),lastYear=last.slice(0,4);
  const dateRange=firstYear===lastYear?`${firstYear} · ${shortDate(first)}–${shortDate(last)}`:
    `${first.replaceAll('-','/')} – ${last.replaceAll('-','/')}`;
  const download=async()=>{
    if(!ref.current||busy)return;
    setBusy('download');setError('');setNotice('');
    try{
      const blob=await exportEarningsPoster(ref.current);
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download=`WiseTicks-earnings-${days[0].date}.png`;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
    }catch{setError('图片未能生成，请稍后重试。');}
    finally{setBusy(null);}
  };
  const copyImage=async()=>{
    if(!ref.current||busy)return;
    setError('');setNotice('');
    if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined'){
      setError('当前浏览器不支持直接复制图片，请使用下载 PNG。');
      return;
    }
    setBusy('copy');
    const image=exportEarningsPoster(ref.current);
    try{
      // Start writing during the click so browsers with transient user-gesture
      // requirements can wait for the PNG to finish rendering.
      await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);
      setNotice('图片已复制，可以直接粘贴。');
    }catch{setError('复制图片失败，请检查剪贴板权限后重试，或使用下载 PNG。');}
    finally{
      await image.catch(()=>{});
      setBusy(null);
    }
  };
  return <Dialog title="财报周历图片" onClose={onClose} className="sp-earnings-export-dialog">
    <div className="sp-export-actions">
      <p>采用当前筛选，每天最多 8 家。PNG 宽 2200 px。</p>
      <div className="sp-export-buttons">
        <button type="button" className="wt-button" onClick={()=>setExpanded(value=>!value)}>{expanded?'适应窗口':'放大查看'}</button>
        <button type="button" className="wt-button" disabled={Boolean(busy)||!shown} onClick={copyImage}>{busy==='copy'?'正在复制…':'复制图片'}</button>
        <button type="button" className="wt-button wt-primary" disabled={Boolean(busy)||!shown} onClick={download}>{busy==='download'?'正在生成…':'下载 PNG'}</button>
      </div>
    </div>
    {error&&<p className="sp-export-error" role="alert">{error}</p>}
    {notice&&<p className="sp-export-notice" role="status">{notice}</p>}
    <EarningsPosterPreview expanded={expanded}>
      <article ref={ref} className="sp-earnings-poster">
        <header className="sp-poster-heading">
          <div className="sp-poster-brand"><img data-poster-brand src="/wiseticks/brand/apple-touch-icon.png" width="30" height="30" alt=""/><span>WISE<b>TICKS</b></span></div>
          <div className="sp-poster-title">
            <h2>美股财报周历</h2>
            <p className="sp-poster-period">{dateRange} · 美东日期</p>
            {filtered&&selectionLabel&&<p>{selectionLabel}</p>}
          </div>
          <div className="sp-poster-author">
            <img src="/wiseticks/brand/wise-invest-signature.png" width="582" height="159" alt="@Wise Invest"/>
          </div>
        </header>
        <PosterFocus entries={focus} holdings={holdings}/>
        <div className="sp-poster-days"><div className="sp-poster-watermark" aria-hidden="true">WiseInvest</div>{days.map((day,i)=><PosterDay key={day.date} day={day} label={LABELS[i]}
          coverage={coverage.find(entry=>entry.date===day.date)} holdings={holdings}/>)}</div>
        <footer className="sp-poster-footer">
          <div className="sp-poster-footer-main">
            <a href={`${SITE_ORIGIN}${EARNINGS_SEO.path}`} target="_blank" rel="noopener">{SITE} <Arrow external/></a>
            <span>图内 {shown} 家 · 本周{filtered?'匹配':'收录'} {total} 家</span>
            <span>● 官方确认 · ○ 日历估计</span>
          </div>
          <div className="sp-poster-footer-sources">
            <p>Nasdaq / 公司 IR · {health.oldest?`最早快照 ${dateTime(health.oldest)} 北京`:'快照尚未更新'}{health.missing||health.stale?' · 部分日程缺失或待更新':''}{health.bundled?` · ${health.bundled} 天使用存档`:''}{health.fallback?` · ${health.fallback} 天使用备用日历`:''}</p>
            {backupSources.length>0&&<p>备用日历来源：{backupSources.map(source=>source.provider).join('、')} · 日期及时间待公司确认</p>}
            {sources.length>0&&<p>ETF 重仓披露 · {sources.map(({ticker,source,asOf})=>`${ticker} ${source} ${asOf}`).join(' · ')}</p>}
            {showCredit&&<a className="sp-poster-logo-credit" href={EARNINGS_LOGO_ATTRIBUTION} target="_blank" rel="noopener">部分公司标识由 AllInvestView 提供</a>}
          </div>
        </footer>
      </article>
    </EarningsPosterPreview>
  </Dialog>;
}
