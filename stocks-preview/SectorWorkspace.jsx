import {useEffect,useRef,useState} from 'react';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {Icon,Note,TextButton,WorkspaceHeading} from './StockPrimitives.jsx';
import {QuoteRow,Change,QuoteCoverage} from './StockQuotes.jsx';
import {useStockQuotes} from '../src/data/useStockQuotes.js';
import {SECTOR_STYLE,SECTOR_INTRO,sectorChange} from './stock-model.js';
import catalog from './taxonomy.json';
import IndustryRelationships from './IndustryRelationships.jsx';
import {industryFor} from './industry-catalog.js';
const FEATURED=['ai_chip','memory','optical_network','platform_cloud','power_equipment','robotics','commercial_space','foundry_equipment'];
export default function SectorWorkspace({sectorId,productId='',setSectorId,openCompany,onNews,go}){
 const [direction,setDirection]=useState('all'),[expanded,setExpanded]=useState(false),[sort,setSort]=useState('default');
 const detail=useRef(null),productTarget=useRef(null);
 useEffect(()=>{
  if(!productId||!productTarget.current)return;
  const frame=requestAnimationFrame(()=>{productTarget.current?.scrollIntoView({block:'center',behavior:'instant'});productTarget.current?.focus({preventScroll:true});});
  return()=>cancelAnimationFrame(frame);
 },[sectorId,productId]);
 const {quotes}=useStockQuotes();
 const filtered=catalog.sectors.filter(s=>direction==='all'||s.major_direction_id===direction);
 const ordered=sort==='default'?[...filtered].sort((a,b)=>{const ai=FEATURED.indexOf(a.id),bi=FEATURED.indexOf(b.id);return (ai<0?99:ai)-(bi<0?99:bi);}):[...filtered].sort((a,b)=>{const av=sectorChange(a.primary_symbols,quotes).value,bv=sectorChange(b.primary_symbols,quotes).value;if(av===null)return 1;if(bv===null)return -1;return sort==='up'?bv-av:av-bv;});
 const shown=direction==='all'&&!expanded?ordered.slice(0,8):ordered;
 const sector=catalog.sectors.find(x=>x.id===sectorId)||catalog.sectors[0];
 const select=id=>{setSectorId(id);requestAnimationFrame(()=>detail.current?.scrollIntoView({behavior:'smooth',block:'start'}));};
 return <>
  <WorkspaceHeading title="赛道与公司" description="从产业方向，找到公司与产品" action={<QuoteCoverage/>}/>
  <div className="sp-sector-toolbar"><div className="sp-direction-tabs" role="group" aria-label="产业方向"><button aria-pressed={direction==='all'} onClick={()=>setDirection('all')}>全部赛道</button>{catalog.major_directions.map(d=><button key={d.id} aria-pressed={direction===d.id} onClick={()=>setDirection(d.id)}>{d.label.replace('数据中心与 AI 基础设施','数据中心').replace('科技平台与软件','平台与软件').replace('机器人与自动化','机器人').replace('航空航天与国防','航天与国防')}</button>)}</div><label className="sp-sort-label">排序<select aria-label="赛道排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="default">默认</option><option value="up">涨幅优先</option><option value="down">跌幅优先</option></select></label></div>
  <div className="sp-sector-grid">{shown.map(s=>{const [label,icon,tone]=SECTOR_STYLE[s.id],change=sectorChange(s.primary_symbols,quotes);return <section key={s.id} className={`sp-sector-card wt-tone-${tone} ${s.id===sectorId?'is-selected':''}`}>
   <button className="sp-sector-card-heading" aria-label={`查看${s.label}赛道`} aria-pressed={s.id===sectorId} onClick={()=>select(s.id)}><span><Icon type={icon}/><b>{label}</b></span><Change value={change.value}/></button>
   <div className="sp-sector-card-companies">{s.primary_symbols.slice(0,2).map(symbol=><QuoteRow key={symbol} symbol={symbol} openCompany={openCompany}/>)}</div>
   <div className="sp-sector-card-foot"><span>{change.date?.slice(5)||'暂无'} · 等权 {change.count}/{change.total}</span><TextButton onClick={()=>select(s.id)}>{industryFor(s.id)?'产业关系 · ':''}{s.primary_symbols.length} 家公司<Arrow/></TextButton></div>
  </section>;})}</div>
  <div className="sp-sector-grid-foot"><span>上涨绿色 · 下跌红色 · 成分等权变化，不代表行业指数</span>{direction==='all'&&<TextButton onClick={()=>setExpanded(!expanded)}>{expanded?'收起部分赛道':`展开全部 ${catalog.sectors.length} 个赛道`}<Arrow/></TextButton>}</div>
  <section className="sp-selected-sector" ref={detail}>
   <Panel title={sector.label} tone={SECTOR_STYLE[sector.id][2]} action={<TextButton onClick={onNews}>相关动态<Arrow/></TextButton>}>
    <p className="sp-sector-intro">{SECTOR_INTRO[sector.id]||`围绕${sector.products.slice(0,3).map(p=>p.label).join('、')}，观察产品、需求与公司业务之间的联系。`}</p>
    <div className="sp-sector-all-companies">{sector.primary_symbols.map(symbol=><QuoteRow key={symbol} symbol={symbol} openCompany={openCompany}/>)}</div>
    <IndustryRelationships key={sector.id} sectorId={sector.id} onCompany={openCompany}/>
    <div className="sp-section-line"><h3>产品与业务</h3><span>{sector.products.length} 类产品 / 服务</span></div>
    <div className="sp-products-rows">{sector.products.map(p=><div key={p.id} className={p.id===productId?'sp-business-target':undefined} ref={p.id===productId?productTarget:undefined} tabIndex={p.id===productId?-1:undefined}><div><b>{p.label}</b><p>{p.examples_and_scope}</p></div><div>{p.company_symbols.map(symbol=><button key={symbol} onClick={()=>openCompany(symbol)}>{symbol}<Arrow/></button>)}</div></div>)}</div>
   </Panel>
   <div className="sp-stack"><Panel title="继续跟踪" tone="amber"><div className="sp-sector-follow"><button onClick={()=>go('earnings')}><Icon type="calendar"/><span><b>财报日历</b><small>盘前、盘后与财报结果</small></span><Arrow/></button><button onClick={()=>openCompany(sector.primary_symbols[0],'funds')}><Icon type="earnings"/><span><b>国内基金持仓</b><small>查看已披露的公司持仓占比</small></span><Arrow/></button></div></Panel><Panel title="研究资料" tone="teal"><div className="sp-source-links">{sector.sources.slice(0,3).map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}<Arrow external/></a>)}</div><Note>分类来源：本地产品目录。候选公司与正式覆盖分开，行业均值只计算同一交易日的有效报价。</Note></Panel></div>
  </section>
 </>;
}
