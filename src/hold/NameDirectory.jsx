import {useState} from 'react';
import {Arrow} from '../platform/PlatformUI.jsx';
import {Avatar,Empty,Search} from './HoldVisuals.jsx';
import {money,quarter} from './holdings-model.js';
import {weightText} from './hold-view-model.js';
import {namedFunds,personName,reportPath} from './directory-model.js';
import {colors} from './portfolio-chart-model.js';

function Snapshot({fund}){
  const total=fund.top.reduce((n,r)=>n+r.weight,0);
  const segments=fund.top.map((r,i)=>{
    const from=fund.top.slice(0,i).reduce((n,t)=>n+t.weight,0);
    return colors[i]+' '+from+'% '+(from+r.weight)+'%';
  });
  return <a className="hold-person-feature" href={reportPath(fund.id,true)}>
    <div className="hold-identity"><Avatar person={fund.profile}/>
      <div><h2>{personName(fund)}</h2><span>{fund.profile.name}</span></div>
      <div className="hold-person-value"><strong>{money(fund.value)}</strong><small>{fund.count} 项持仓</small></div>
    </div>
    <div className="hold-person-positions">
      <div className="hold-person-pie" aria-hidden="true" style={{background:'conic-gradient('+segments.join(',')+', var(--wt-ui-border) '+total+'% 100%)'}}>
        <div><strong>{total.toFixed(1)}%</strong><small>前五占比</small></div>
      </div>
      <div className="hold-mini-legend">{fund.top.map((r,i)=><div key={r.key}>
        <i style={{background:colors[i]}}/><span>{r.displayName}</span><b>{weightText(r.weight)}</b>
      </div>)}</div>
    </div>
    <div className="hold-person-bottom">
      <span>{fund.comparable?'新建 '+fund.counts.new+' · 增持 '+fund.counts.increase+' · 减持 '+fund.counts.decrease:'查看本季申报'}</span>
      <strong>持仓详情 <Arrow/></strong>
    </div>
  </a>;
}

export function NameDirectory({index}){
  const [query,setQuery]=useState(()=>new URLSearchParams(location.search).get('q')||'');
  function search(value){
    setQuery(value);
    const url=new URL(location.href);
    if(value)url.searchParams.set('q',value);else url.searchParams.delete('q');
    history.replaceState(history.state,'',url);
  }
  const funds=namedFunds(index);
  const key=query.trim().toLowerCase();
  const matches=funds.filter(f=>[f.id,f.profile.person,f.profile.name,f.profile.entity,...(f.profile.searchAliases||[]),...f.top.flatMap(t=>[t.displayName,t.ticker])].join(' ').toLowerCase().includes(key));
  const showTrump=!key||'特朗普 donald trump'.includes(key);
  const records=index.people.filter(p=>[p.id,p.name].join(' ').toLowerCase().includes(key));
  const featured=['buffett','duan','lilu'].map(id=>matches.find(f=>f.id===id&&f.top.length>0)).filter(Boolean);
  const others=matches.filter(f=>!featured.includes(f));
  return <>
    <div className="hold-name-controls">
      <div><b>{quarter(index.currentReportDate)}</b> · 依据关联机构的 13F 申报，仓位按股票和 ETF 计算。</div>
      <a href="/hold/celebrities">政商人物披露 <Arrow/></a>
      <Search value={query} onChange={search} placeholder="姓名、机构或重仓股"/>
    </div>
    {featured.length>0&&<section aria-label="重点人物" className="hold-person-features">{featured.map(f=><Snapshot key={f.id} fund={f}/>)}</section>}
    {(records.length>0||showTrump)&&<section className="hold-officials">
      <h2>政商人物<span>交易与资产披露</span></h2>
      <div>{records.map(p=><a key={p.id} href={'/hold/people/'+p.id}>{p.name}</a>)}{showTrump&&<a href="/hold/trump">特朗普</a>}</div>
    </section>}
    {others.length>0&&<section className="hold-name-list">
      <h2>{key?'匹配的投资人':'更多投资人'} <small>按关联机构查阅 · 截至 {index.currentReportDate}</small></h2>
      <div>{others.map(f=><a key={f.id} className="hold-investor" href={reportPath(f.id,true)}>
        <div className="hold-identity"><Avatar person={f.profile}/><div><h3>{f.profile.person}</h3><span>{f.profile.name}</span></div><Arrow/></div>
        <div className="hold-investor-data"><span>{f.top.length?'首位持仓':'报告状态'}</span>
          {f.top.length?<><strong>{f.top[0].ticker||f.top[0].displayName}</strong><b>{weightText(f.top[0].weight)}</b></>:<strong>本期缺少申报</strong>}
        </div>
        <div className="hold-investor-data"><span>申报市值</span><strong>{money(f.value)}</strong>{f.count!=null&&<span>{f.count} 项</span>}</div>
      </a>)}</div>
    </section>}
    {!matches.length&&!records.length&&!showTrump&&<Empty>未找到匹配的人物或前五重仓。<a href="/hold/companies">按公司反查全部持有人</a></Empty>}
  </>;
}
