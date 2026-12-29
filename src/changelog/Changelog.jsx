import { PAGE_NAVIGATION_EVENT } from '../navigation/page-navigation.js';
import { Fragment, useEffect, useRef, useState } from 'react';
import { DirectorySidebar, DirectoryWorkspace } from '../platform/DirectoryWorkspace.jsx';
import { Arrow } from '../platform/PlatformUI.jsx';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import releases from './releases.json';
import './changelog.css';

function selectedIndex() {
  return Math.max(0, releases.findIndex(row => row.date === window.location.hash.slice(1)));
}

function entryStyle(href) {
  if (href.startsWith('/etf/')) return ['market', 'teal', '查看详情'];
  if (href.startsWith('/etf')) return ['funds', 'blue', href.includes('sort=') ? '查看排行' : '查看列表'];
  if (href.startsWith('/today/')) return ['estimate', 'teal', '查询额度'];
  if (href.startsWith('/tools')) return ['tools', 'purple', '打开工具'];
  if (href.startsWith('/learn')) return ['learn', 'purple', '开始学习'];
  if (href.startsWith('/stocks/companies')) return ['companies', 'blue', '查看公司'];
  if (href.startsWith('/stocks/')) return ['calendar', 'purple', '查看日历'];
  if (href.startsWith('/crypto')) return ['active', 'gold', '查看行情'];
  if (href === '/') return ['network', 'gold', '前往首页'];
  return ['news', 'blue', '打开页面'];
}

function month(date) {
  return date.slice(0,4) + ' 年 ' + Number(date.slice(5,7)) + ' 月';
}

function Entry({item}) {
  const [label, href, text] = item;
  const [type, tone, action] = entryStyle(href);
  return <li data-tone={tone}>
    <span className="wl-icon"><PlatformIcon type={type}/></span>
    <h3>{label}</h3>
    <p>{text}</p>
    <a href={href} aria-label={action+' · '+label}>{action}<Arrow/></a>
  </li>;
}

function Release({row, index, active}) {
  const {date,title,items} = row;
  const early = date < '2026-12-04';
  const section = items[0][1].split('/')[1].split('?')[0];
  const art = ({stocks:'stocks',ipo:'stocks',crypto:'crypto',hold:'hold',tools:'book',learn:'book','':'book'})[section] || 'etf';

  return <article id={date} hidden={!active}>
    <header>
      <div>
        <div className="wl-meta">
          <time dateTime={date}>{date}</time>
          {!index && <strong>最新一期</strong>}
          {early && <strong>早期 ETF 站</strong>}
          <span>{items.length} 项更新</span>
        </div>
        <h2>{title.split(/(公司、币种详情)/).map((part,i)=>part==='公司、币种详情'
          ? <span key={i} className="wl-word">{part}</span>
          : part)}</h2>
      </div>
      <span aria-hidden="true" className={'wl-art wl-'+art}/>
    </header>
    <ul>{items.map(item=><Entry key={item[0]} item={item}/>)}</ul>
    <div className="wl-end">
      <span>{early?'早期仅收录可核实的阶段性更新，链接指向现行入口。':'行情和额度的更新时间请看各产品页。'}</span>
      {releases[index+1] && <a href={'#'+releases[index+1].date}>上一期 · {releases[index+1].date}<Arrow/></a>}
    </div>
  </article>;
}

export default function Changelog() {
  const [index, setIndex] = useState(selectedIndex);
  const current = useRef(null);
  const {date} = releases[index];

  useEffect(() => {
    const sync = () => {
      if (window.location.hash !== '#wt-content') setIndex(selectedIndex());
    };
    window.addEventListener('hashchange', sync);
    window.addEventListener(PAGE_NAVIGATION_EVENT, sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener(PAGE_NAVIGATION_EVENT, sync);
    };
  }, []);
  useEffect(() => {
    const link = current.current;
    const rail = link.closest('aside');
    const box = link.getBoundingClientRect();
    const area = rail.getBoundingClientRect();
    if (box.top < area.top || box.bottom > area.bottom) rail.scrollTop += box.top - area.top - 56;
    window.scrollTo(0,0);
  },[index]);

  function revisit(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const hash = '#'+date;
    if (window.location.hash !== hash) window.history.pushState(window.history.state, '', hash);
    window.scrollTo(0,0);
  }

  return <main className="wt-main wt-log">
    <div className="wt-log-body">
      <header className="wl-top">
        <h1><span className="wl-icon"><PlatformIcon type="rocket"/></span>更新日志</h1>
        <span className="wl-count">{releases.length} 期更新 · 北京时间</span>
        <nav aria-label="切换版本">
          <button disabled={!index} aria-label="较新版本" onClick={()=>{window.location.hash = releases[index-1].date;}}><Arrow/></button>
          <label><span>{date}</span><select aria-label="选择更新日期" value={date} onChange={e=>{window.location.hash=e.target.value;}}>
            {releases.map(row=><option key={row.date} value={row.date}>{row.date} · {row.title}</option>)}
          </select></label>
          <button disabled={index===releases.length-1} aria-label="较早版本" onClick={()=>{window.location.hash = releases[index+1].date;}}><Arrow/></button>
        </nav>
      </header>
      <DirectoryWorkspace className="wl-grid">
        <DirectorySidebar aria-label="版本时间线">
          {releases.map((row,i)=><Fragment key={row.date}>
            {month(row.date)!==month(releases[i-1]?.date || '') && <h2>{month(row.date)}</h2>}
            <a className="wt-log-date" ref={i===index?current:null} aria-current={i===index?'date':undefined} href={'#'+row.date} onClick={i===index?revisit:undefined}>
              <time dateTime={row.date}>{row.date.slice(5).replace('-',' / ')}</time>
              <span>{row.title}</span>
            </a>
          </Fragment>)}
        </DirectorySidebar>
        <div className="wl-issues" aria-live="polite">
          {releases.map((row,i)=><Release key={row.date} row={row} index={i} active={i===index}/>)}
        </div>
      </DirectoryWorkspace>
    </div>
  </main>;
}
