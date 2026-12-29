import {Fragment,lazy,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {EARNINGS_SEO,MACRO_SEO} from '../src/seo/seo-content.js';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {METRICS} from './stock-content.js';
import {TextButton,WorkspaceHeading} from './StockPrimitives.jsx';
import {useCountdownClock} from './useCountdownClock.js';
import {defaultMacroWeek,filterMacroReleases,macroClock,macroReleaseTime,macroTimestamp,macroWeek,releaseDay,releaseStatus,WEEK_OFFSETS} from './macro-model.js';
import {explainRelease,humanPoint,importantUpcoming,latestMeaningful,policyExpectation,primaryReading,readingSummary,periodLabel} from './macro-insights.js';
import MacroDetails from './MacroDetails.jsx';
import DeferredPage from '../src/platform/DeferredPage.jsx';
import {calendarWithOfficialDates} from './macro-pce.js';
import {MACRO_PAGES} from './macro-pages.js';
import './macro.css';
const PceHistory=lazy(()=>import('./PceHistory.jsx'));

const GROUPS=['全部','美联储','通胀','就业','增长','消费与地产'];
const TONES={'美联储':'purple','通胀':'amber','就业':'teal','增长':'blue','消费与地产':'purple'};
const EMOJI={fomc:'🏛️',cpi:'🛒',ppi:'🏭',pce:'🧺',jobs:'👷',claims:'📋',gdp:'🌐',retail:'🛍️',pmi:'📊'};
const VIEWS=['宏观日历','指标与趋势','PCE 走势'];
const HASHES=['#calendar','#indicators','#pce'];
const readView=()=>VIEWS[HASHES.indexOf(window.location.hash)]||VIEWS[0];
function subscribeView(notify){
 window.addEventListener('hashchange',notify);
 return ()=>window.removeEventListener('hashchange',notify);
}
function IndicatorLinks({selected,tabs}){
 return <nav ref={tabs} aria-label="宏观指标数据页" className="mi-indicator-links">
  {selected&&<a href={MACRO_SEO.path}>宏观日历</a>}
  {MACRO_PAGES.map(page=><a key={page.slug} href={page.path} aria-current={selected?.slug===page.slug?'page':undefined}>{page.label}</a>)}
 </nav>;
}
export default function MacroWorkspace({openMacro,snapshot,indicator}){
 const mode=useSyncExternalStore(subscribeView,readView,()=>VIEWS[0]);
 const tabs=useRef(null);
 // The no-script summary and the mounted workspace have different heights.
 // Position the tabs once per explicit entry into PCE. Loading the chart,
 // changing its metric and receiving later snapshots must not move the page.
 useLayoutEffect(()=>{
  if(indicator){
   const nav=tabs.current,active=nav?.querySelector('[aria-current]');
   if(active)nav.scrollLeft=active.offsetLeft-(nav.clientWidth-active.clientWidth)/2;
  }
  if(indicator||mode===VIEWS[2])tabs.current?.scrollIntoView({block:'start',behavior:'instant'});
 },[mode,indicator]);
 const [selectedWeek,setSelectedWeek]=useState(null),[group,setGroup]=useState('全部'),[priorityChoice,setPriorityChoice]=useState(null),[zone,setZone]=useState('Asia/Shanghai'),[selectedId,setSelectedId]=useState(null);
 const now=useCountdownClock(),releases=calendarWithOfficialDates(snapshot.data,now),metrics=snapshot.data?.metrics||{};
 const week=selectedWeek??defaultMacroWeek(now,zone);
 const range=macroWeek(now,WEEK_OFFSETS[week],zone),allItems=filterMacroReleases(releases,{now,offset:WEEK_OFFSETS[week],zone,group});
 const important=allItems.filter(item=>item.priority<=2);
 const onlyImportant=priorityChoice??(important.length>0||!allItems.length);
 const items=onlyImportant?important:allItems;
 const next=importantUpcoming(releases,now),recent=latestMeaningful(releases,now);
 const selected=releases.find(release=>release.id===selectedId);
 const show=release=>setSelectedId(release.id);
 if(indicator)return <section className="sp-macro-workspace mi-workspace">
  <IndicatorLinks selected={indicator} tabs={tabs}/>
  <Panel className="mi-board">
   <DeferredPage compact><PceHistory indicator={indicator} data={snapshot.data} now={now} zone={zone}/></DeferredPage>
   <Sources snapshot={snapshot} zone={zone}/>
  </Panel>
  <div className="mi-page-sources sp-prototype-foot">
   <a href={MACRO_SEO.path} className="wt-text-button">返回美国经济数据日历 <Arrow/></a>
   <TextButton onClick={snapshot.refresh} disabled={snapshot.loading}>{snapshot.loading?'读取快照…':'检查更新'}</TextButton>
  </div>
 </section>;
 let description=mode===VIEWS[2]?'按数据月份对比美国整体和核心 PCE 的同比、环比变化。':MACRO_SEO.description;
 if(snapshot.error)description=snapshot.data?'读取失败，正在显示已收录数据。':'暂时无法读取宏观数据。';
 else if(snapshot.meta?.collection_status==='stale'&&mode!==VIEWS[2])description='Nasdaq 日历更新延迟。官方日程与经济指标按各自的来源和日期展示。';
 return <section className="sp-macro-workspace mi-workspace">
  <WorkspaceHeading title={MACRO_SEO.heading} description={description} action={<TextButton onClick={snapshot.refresh} disabled={snapshot.loading}>{snapshot.loading?'读取快照…':'检查更新'}</TextButton>}/>
  {mode!==VIEWS[2]&&<div className="mi-focus-grid">
   {next?<FocusCard item={next} zone={zone} onOpen={()=>show(next)}/>:<Panel className="mi-focus-card mi-focus-next"><h2>接下来的重点</h2><p>{snapshot.loading?'正在读取发布安排…':'当前快照尚未收录下一项重点，保留已有数值与日期。'}</p></Panel>}
   {recent&&<FocusCard item={recent} zone={zone} recent onOpen={()=>show(recent)}/>}
  </div>}
  <nav ref={tabs} id={mode===VIEWS[2]?'pce':undefined} className="mi-view-tabs" aria-label="宏观数据视图">{VIEWS.map((v,i)=><a key={v} href={HASHES[i]} aria-current={mode===v?'page':undefined}>{v}</a>)}</nav>
  {mode===VIEWS[1]&&<IndicatorLinks/>}
  <Panel className="mi-board">
   {mode===VIEWS[2]?<DeferredPage compact><PceHistory data={snapshot.data} now={now} zone={zone}/></DeferredPage>:<>
   <div className="mi-controls">
    {mode===VIEWS[0]&&<label>时间<select aria-label="宏观周范围" value={week} onChange={e=>setSelectedWeek(e.target.value)}>{Object.entries(WEEK_OFFSETS).map(([label,offset])=>{const w=macroWeek(now,offset,zone);return <option key={label} value={label}>{label} {w.from.slice(5)}—{w.to.slice(5)}</option>;})}</select></label>}
    <label>类别<select aria-label="宏观类别" value={group} onChange={e=>setGroup(e.target.value)}>{GROUPS.map(g=><option key={g}>{g}</option>)}</select></label>
    {mode===VIEWS[0]&&<label className="mi-check"><input type="checkbox" checked={onlyImportant} onChange={e=>setPriorityChoice(e.target.checked)}/>只看重点</label>}
    <label className="mi-zone">时区<select aria-label="宏观显示时区" value={zone} onChange={e=>setZone(e.target.value)}><option value="Asia/Shanghai">北京时间</option><option value="America/New_York">美东时间</option></select></label>
   </div>
   <div className="mi-board-heading"><h2>{mode===VIEWS[0]?week+'宏观日历':'核心指标与趋势'}</h2><span>{mode===VIEWS[0]?range.from.slice(5)+' — '+range.to.slice(5)+' · '+items.length+' 条已收录安排':'每项保留各自参考期，点击查看变化过程'}</span></div>
   {mode===VIEWS[0]?<ReleaseCalendar items={items} zone={zone} now={now} onOpen={show} loading={snapshot.loading}/>:<MetricOverview metrics={metrics} group={group} openMacro={key=>openMacro(key,zone)}/>}
   </>}
   <Sources snapshot={snapshot} zone={zone}/>
  </Panel>
  <div className="mi-page-sources sp-prototype-foot">
   <a className="wt-text-button" href={EARNINGS_SEO.path}>查看美股公司财报日历 <Arrow/></a>
   <a className="wt-text-button" href="/learn/stocks">学习读懂美股数据 <Arrow/></a>
  </div>
  {selected&&<MacroDetails metricKey={selected.metric} release={selected} snapshot={snapshot} zone={zone} onClose={()=>setSelectedId(null)}/>}
 </section>;
}

function FocusCard({item:r,zone,onOpen,recent=false}){
 const insight=explainRelease(r),expected=policyExpectation(r);
 const source=r.source?.startsWith('Nasdaq')?'Nasdaq':r.source;
 return <Panel className={'mi-focus-card '+(recent?'mi-focus-recent wt-tone-teal':'mi-focus-next wt-tone-blue')}>
  <header><span className="mi-focus-icon" aria-hidden="true">{EMOJI[r.metric]||'📊'}</span><h2>{recent?source+' '+releaseDay(r,zone).slice(5).replace('-','/')+' · ':'下一项重点数据 · '}{r.title}</h2></header>
  {recent?<><strong className="mi-focus-value">{humanPoint(r.actual,r.metric)}</strong><p className="mi-focus-comparison">{insight.headline}</p><p className="mi-focus-note"><time dateTime={r.at||r.date}>发布于 {macroReleaseTime(r,zone)}</time>{insight.detail}</p><TextButton onClick={onOpen}>读懂这条数据<Arrow/></TextButton></>:<>
   <div className="mi-focus-main"><div><span>{expected?'日历隐含变动':'计划发布日期'}</span><strong className="mi-focus-value">{expected?<>{expected.value}<small>bp</small></>:releaseDay(r,zone).slice(5).replace('-','/')}</strong></div>
    {!r.scheduleOnly&&<dl><div><dt>日历前值</dt><dd>{humanPoint(r.previous,r.metric)}</dd></div><Arrow/><div><dt>日历预期</dt><dd>{humanPoint(r.consensus,r.metric)}</dd></div></dl>}
   </div>
   <footer><span><time dateTime={r.at||r.date}>{macroReleaseTime(r,zone)}</time><small>{r.schedule_source||(expected?'单值口径，尚非官方决议':'安排可能调整，以原始公告为准')}</small></span><button className="wt-button wt-primary" onClick={onOpen}>读懂这次{r.metric==='fomc'?'决议':'发布'}<Arrow/></button></footer>
  </>}
 </Panel>;
}

function ReleaseCalendar({items,zone,now,onOpen,loading}){
 const days=[...new Set(items.map(r=>releaseDay(r,zone)))];
 const companions=day=>items.filter(r=>releaseDay(r,zone)===day&&r.metric==='fomc'&&r.text_event);
 const bundled=day=>companions(day).length>1&&items.some(r=>releaseDay(r,zone)===day&&r.name==='Fed Interest Rate Decision');
 if(!items.length)return <p className="mi-empty">{loading?'正在读取已核对的快照…':'当前筛选没有已收录事件。可切换周次、类别或取消“只看重点”。未收录不等于没有事件。'}</p>;
 return <div className="wt-table-scroll mi-calendar-scroll" role="region" tabIndex="0" aria-label="宏观日历，窄屏可横向滚动"><table className="mi-table mi-release-table"><colgroup><col style={{width:'26%'}}/><col style={{width:'14%'}}/><col style={{width:'18%'}}/><col style={{width:'34%'}}/><col style={{width:'8%'}}/></colgroup><thead><tr><th>事件与时间</th><th>公布值</th><th>预期与前值</th><th>读懂这条数据</th><th>读解</th></tr></thead>{days.map(day=><tbody key={day}><tr className="mi-day-row"><th colSpan="5"><span aria-hidden="true">📅</span>{day.slice(5).replace('-','月')}日 · {new Intl.DateTimeFormat('zh-CN',{weekday:'long',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'))}</th></tr>{items.filter(r=>releaseDay(r,zone)===day&&!(bundled(day)&&r.metric==='fomc'&&r.text_event)).map(r=>{const insight=explainRelease(r);return <Fragment key={r.id}><tr data-release={r.id}>
  <td><div className={'mi-event-identity wt-tone-'+(TONES[r.category]||'blue')}><span aria-hidden="true">{EMOJI[r.metric]||'📊'}</span><div><button onClick={()=>onOpen(r)}>{r.title}</button>{r.priority===1&&<em>重点</em>}<small>{r.at?macroClock(r.at,zone):'美东 · 时刻待定'}{r.referencePeriod?' · '+r.referencePeriod:''}</small></div></div></td>
  <td><strong>{r.actual?humanPoint(r.actual,r.metric):<span className={'mi-state '+(r.basis_status==='ambiguous'?'is-unclear':'')}>{releaseStatus(r,now)}</span>}</strong></td>
  <td><div className="mi-comparison-pair"><span><small>预期</small>{humanPoint(r.consensus,r.metric)}</span><span><small>前值</small>{humanPoint(r.previous,r.metric)}</span></div></td>
  <td><div className={'mi-row-insight is-'+insight.tone}><b>{insight.headline}</b><small>{insight.detail}</small></div></td>
  <td><TextButton aria-label={'读解'+r.title} onClick={()=>onOpen(r)}><Arrow/></TextButton></td>
 </tr>{bundled(day)&&r.name==='Fed Interest Rate Decision'&&<tr className="mi-companion-row"><td colSpan="5"><div><span>同场关注</span>{companions(day).map(item=><button key={item.id} data-release={item.id} onClick={()=>onOpen(item)}><b>{item.title}</b><time dateTime={item.at||item.date}>{item.at?macroClock(item.at,zone):'美东 · 时刻待定'}</time><Arrow/></button>)}</div></td></tr>}</Fragment>;})}</tbody>)}</table></div>;
}

function MetricOverview({metrics,group,openMacro}){
 const items=METRICS.filter(m=>group==='全部'||m.group===group);
 if(!items.length)return <p className="mi-empty">这个类别的更多数据可在宏观日历查看。</p>;
 return <div className="mi-metric-list">{items.map(m=>{const readings=metrics[m.key]?.readings||[],r=primaryReading(m.key,readings),summary=readingSummary(m.key,r);return <button key={m.key} className={'mi-metric-row wt-tone-'+TONES[m.group]} data-metric={m.key} onClick={()=>openMacro(m.key)}>
  <span className="mi-metric-icon" aria-hidden="true">{EMOJI[m.key]}</span><span className="mi-metric-identity"><b>{m.name}</b><small>{r?r.label+' · '+periodLabel(r):'数值待核验'}</small></span><span className="mi-metric-number"><strong>{humanPoint(r,m.key)}</strong><small>{r?.previous?'前期 '+humanPoint({...r.previous,unit:r.unit},m.key):'前期未收录'}</small></span><span className="mi-metric-meaning"><b>{summary.headline}</b><small>{summary.detail}</small></span><Arrow/>
 </button>;})}</div>;
}

function Sources({snapshot,zone}){
 const issues=snapshot.meta?.collection_issues||{},limited=Boolean(issues.failed_days?.length||issues.schedule_sources?.length||issues.failed_series?.length);
 return <details className="mi-source-details mi-page-sources"><summary><span>来源、口径与采集状态</span><small>{snapshot.error?'快照读取失败':snapshot.meta?.collection_status==='stale'?'Nasdaq 日历更新延迟':limited?'部分自动读取受限':snapshot.meta?.last_checked_at?'查询于 '+macroTimestamp(snapshot.meta.last_checked_at,zone):''}</small></summary>
  <p>只收录美国。美联储官方月历提供已核验的决议和发布会时间。预期和日历结果来自 Nasdaq，核心序列来自 FRED。页面读取共用快照。</p>
  <p>高于或低于预期不等于利好或利空。同比、环比或统计口径无法识别时不计算预期差。没有提前保存的预期标注为发布后收录；历史曲线采用当前修订版本。</p>
  {snapshot.meta?.last_checked_at&&(limited||snapshot.meta.collection_status==='stale'||snapshot.error)&&<p>Nasdaq 日历最近成功读取：{macroTimestamp(snapshot.meta.last_checked_at,zone)}。</p>}
  {snapshot.meta?.last_attempt_at&&<p>最近一次采集尝试：{macroTimestamp(snapshot.meta.last_attempt_at,zone)}。主日历与各指标的更新时间可能不同。</p>}
  {limited&&<p>本次未能复核的日程日期：{issues.failed_days?.join('、')||'无'}；受限的官方自动日程：{issues.schedule_sources?.join('、')||'无'}。原值和人工核验日期继续保留。</p>}
  <p>优先级表示本站关注程度，不是投资评级。数值保留参考期、来源时点和缺失状态；失败或日期冲突时不覆盖旧记录。</p>
 </details>;
}

export function MacroDialog({metric,close,snapshot,zone}){return <MacroDetails metricKey={metric.key} snapshot={snapshot} zone={zone} onClose={close}/>;}
