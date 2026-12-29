import {lazy,useState} from 'react';
import DeferredPage from '../src/platform/DeferredPage.jsx';
import {Arrow,Dialog} from '../src/platform/PlatformUI.jsx';
import {macroReleaseTime,macroTimestamp,releaseStatus} from './macro-model.js';
import {explainRelease,guideFor,humanPoint,importantUpcoming,latestMeaningful,policyExpectation,primaryReading,readingSummary,periodLabel} from './macro-insights.js';
import {useCountdownClock} from './useCountdownClock.js';
import {calendarReading} from './macro-expectations.js';
import {Icon} from './StockPrimitives.jsx';

const MacroHistory = lazy(() => import('./MacroHistory.jsx'));

function MeaningIcon(){return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 16c0-3-3-3.5-3-7a7 7 0 0 1 14 0c0 3.5-3 4-3 7M8 17h8m-7 3h6m-5 2h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;}

export default function MacroDetails({metricKey,release,snapshot,zone='Asia/Shanghai',onClose}){
 const [tab,setTab]=useState('数据与解读');
 const now=useCountdownClock(),readings=snapshot.data?.metrics?.[metricKey]?.readings||[];
 const guide=guideFor(metricKey),all=(snapshot.data?.releases||[]).filter(r=>r.metric===metricKey).map(r=>calendarReading(r,now));
 const next=importantUpcoming(all,now),recent=latestMeaningful(all,now);
 const target=release||(metricKey==='fomc'?next:recent),primary=primaryReading(metricKey,readings);
 const insight=target?explainRelease(target):primary?readingSummary(metricKey,primary):{headline:guide.question,detail:guide.meaning};
 const expected=policyExpectation(target);
 const sources=[...new Map([...(target?[[target.url,target.source],[target.official_url,target.agency]]:[]),...readings.flatMap(r=>(r.source_urls||[]).map(url=>[url,new URL(url).hostname==='fred.stlouisfed.org'?'FRED 原始序列':'官方政策历史'])),...guide.sources.map(([label,url])=>[url,label])].filter(([url])=>url).map(([url,label])=>[url,{url,label}])).values()];
 const showCurrentPolicy=metricKey==='fomc'&&!target?.actual;
 const title=release?.title||guide.name;
 let referenceNote=primary?periodLabel(primary):'统计参考期未提供';
 if(target)referenceNote=target.referencePeriod?`统计参考期 ${target.referencePeriod}`:'统计参考期未提供';
 if(showCurrentPolicy){
  const dateLabel=primary?.frequency==='Policy'?'生效于':'样本内首次观察于';
  referenceNote=primary?.period?`${dateLabel} ${primary.period} 美东`:'政策区间日期待核实';
 }
 const forecastTiming={pre_release:'已在发布前留存',post_release:'发布后收录的日历预期'};
 const forecastNote=!target?'当前修订口径':!target.consensus?'日历未提供同口径预期':forecastTiming[target.consensus_timing]||'预期留存时点待核对';
 return <Dialog title={title} onClose={onClose} className="mi-dialog">
  <p className="mi-dialog-meta">{target?<>{target.actual?'发布于':'计划发布'} <time dateTime={target.at||target.date}>{macroReleaseTime(target,zone)}</time> · {target.actual?target.source:target.schedule_source||target.source}</>:primary?periodLabel(primary)+' · 最新已收录数据':'数值待核验'}</p>
  <div className="mi-view-tabs" role="group" aria-label="宏观详情内容">{['数据与解读','历史变化'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
  {tab==='历史变化'?<DeferredPage compact><MacroHistory metricKey={metricKey} readings={readings}/></DeferredPage>:<>
   <section className="mi-detail-lead">
    <span className="mi-lead-icon" aria-hidden="true"><Icon type={metricKey==='fomc'?'macro':'earnings'}/></span>
    <div className="mi-result-body"><h3>{insight.headline}</h3>
    <dl className="mi-value-strip">
    <div><dt>{showCurrentPolicy?'当前政策区间':target?'公布值':primary?.label||'最新值'}</dt><dd>{showCurrentPolicy?humanPoint(primary,metricKey):target?target.basis_status==='ambiguous'||!target.actual?releaseStatus(target,now):humanPoint(target.actual,metricKey):humanPoint(primary,metricKey)}</dd><small>{referenceNote}</small></div>
    <div><dt>{target?'日历预期':'前期值'}</dt><dd>{target?humanPoint(target.consensus,metricKey):humanPoint(primary?{...primary.previous,unit:primary.unit}:null,metricKey)}</dd><small>{forecastNote}</small></div>
    <div><dt>{target?'日历前值':'数据口径'}</dt><dd>{target?humanPoint(target.previous,metricKey):primary?.seasonal||'待核验'}</dd><small>{target?'可能包含来源修订':'前期与本期分别保留参考期'}</small></div>
   </dl>
    <p className="mi-result-note">{expected?'单值日历口径，尚非官方决议或概率。':insight.detail}</p>
    </div>
   </section>
   {target?.basis_status==='ambiguous'&&<details className="mi-source-details"><summary>查看待核对的来源条目</summary><p>以下条目尚未区分同比、环比或统计口径，不指定名称，也不计算预期差。</p><div className="wt-table-scroll"><table className="mi-history-table"><thead><tr><th>条目</th><th>实际</th><th>预期</th><th>前值</th></tr></thead><tbody>{target.variants.map((r,i)=><tr key={i}><td>{i+1}</td><td>{r.actual||'—'}</td><td>{r.consensus||'—'}</td><td>{r.previous||'—'}</td></tr>)}</tbody></table></div></details>}
   <section className="mi-reading"><h3><span className="mi-meaning-icon"><MeaningIcon/></span>这意味着什么</h3><p>{guide.meaning}</p></section>
   {guide.scenarios&&target?<section className="mi-scenarios"><h3><span aria-hidden="true">🎯</span> 公布后验证什么</h3><div className="mi-scenario-grid">{guide.scenarios.map(([label,text],i)=><div key={label} className={'wt-tone-'+['teal','blue','amber'][i]}><b><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={i===0?'M12 4v16m-6-6 6 6 6-6':i===1?'M5 8h14M5 16h14':'M12 20V4m-6 6 6-6 6 6'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>{label}</b><p>{text}</p></div>)}</div><p className="mi-caption">情景分析，并非结果预测；仍需核对政策措辞与市场已有定价。</p></section>:<section className="mi-watch"><h3><span aria-hidden="true">🎯</span> 接下来验证什么</h3><ol>{guide.watch.map((text,i)=><li key={text}><span aria-hidden="true">0{i+1}</span><p>{text}</p></li>)}</ol></section>}
   {readings.length>0&&<DeferredPage compact><MacroHistory metricKey={metricKey} readings={readings} compact/></DeferredPage>}
   {readings.length>1&&<details className="mi-source-details"><summary>查看同组其他指标</summary><div className="mi-other-readings">{readings.map(r=><div key={r.id}><span>{r.label}</span><b>{humanPoint(r,metricKey)}</b><small>{periodLabel(r)} · {r.seasonal}</small></div>)}</div></details>}
  </>}
  <details className="mi-source-details"><summary>数据来源、口径与留存版本</summary><p>{target?.basis||primary?.seasonal||'以发布机构定义为准'}。数值、预期差和本页的分析说明分开展示。</p>{target?.fetched_at&&<p>采集于 {macroTimestamp(target.fetched_at,zone)}。{forecastNote}。</p>}{target?.revisions?.map((v,i)=><p key={i}>{macroTimestamp(v.observed_at,zone)} · 此前记录实际 {humanPoint(v.actual,metricKey)}，预期 {humanPoint(v.consensus,metricKey)}，前值 {humanPoint(v.previous,metricKey)}。</p>)}<nav>{sources.map(s=><a href={s.url} key={s.url} target="_blank" rel="noreferrer">{s.label}<Arrow external/></a>)}</nav></details>
  <p className="mi-caption mi-dialog-foot">数据是已收录的事实；解读说明可能的传导与验证条件，不构成买卖结论。</p>
 </Dialog>;
}
