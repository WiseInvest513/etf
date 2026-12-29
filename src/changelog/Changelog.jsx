import { useEffect } from 'react';
import releases from './releases.json';
import './changelog.css';

export default function Changelog() {
  useEffect(()=>{
    const anchor = window.location.hash.slice(1);
    if (anchor) document.getElementById(anchor)?.scrollIntoView();
  },[]);
  return <main className="wt-main wt-log">
    <div className="wt-log-body">
      <header>
        <h1>WiseTicks 更新日志</h1>
        <p>按北京时间记录功能上线与维护。行情和额度的更新时间请看各产品页。</p>
      </header>
      {releases.map(({date,title,items},i)=><article id={date} key={date}>
        {date < '2026-12-04' && releases[i-1]?.date >= '2026-12-04' &&
          <div className="wt-log-archive"><h2>早期 ETF 站</h2><p>仅收录可核实的阶段性更新，链接指向现行入口。</p></div>}
        <a className="wt-log-date" href={'#'+date} aria-label={'定位到 '+date+' 的更新'}>
          <time dateTime={date}>{date}</time>
        </a>
        <div>
          <h2>{title}</h2>
          <ul>{items.map(([label,href,text])=><li key={label}><a href={href}>{label}</a> {text}</li>)}</ul>
        </div>
      </article>)}
    </div>
  </main>;
}
