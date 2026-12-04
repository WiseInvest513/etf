import {useMarketDate} from './useCountdownClock.js';
import {Arrow,Panel} from '../src/platform/PlatformUI.jsx';
import {Icon,Note,Segments,TextButton,WorkspaceHeading} from './StockPrimitives.jsx';
import {Change,QuoteCoverage} from './StockQuotes.jsx';
import {useStockQuotes} from '../src/data/useStockQuotes.js';
import {RESEARCH_DATE,MU_FINANCIALS,OFFICIAL_EVENTS,sectorChange,weekDates,addDays} from './stock-model.js';
import {quoteBreadth,filterEvents,eventTime} from './event-helpers.js';
import {RESEARCH_EVENTS} from './research-events.js';
import catalog from './taxonomy.json';
const MODES=['盘前关注','收盘复盘','每周观察','专题跟踪'];
const TRACKS=[
 {id:'memory',title:'存储：增长如何兑现到收入与利润',subtitle:'美光 · HBM / DRAM / NAND',icon:'memory',tone:'teal',kind:'已核验资料',symbols:['MU'],sector:'memory',question:'下一季度结果能否兑现管理层指引？增长来自哪些业务分部？',checks:['将实际营收与同口径指引区间比较，记录差异。','分别核对云存储、核心数据中心与客户端收入，避免把全部增长归因于 HBM。','继续核对毛利率、现金流和资本开支，观察增长质量。']},
 {id:'ai',title:'从云厂商投入，跟到供应链收入',subtitle:'云平台 → 芯片 → 服务器与配套',icon:'network',tone:'purple',kind:'研究框架',symbols:['MSFT','AVGO','NVDA'],sector:'ai_chip',question:'资本开支、订单和收入之间的传导，在哪一环得到了验证？',checks:['从云厂商财报核对资本开支口径、时间区间和投入用途。','从供应商公告核对订单与交付，区分客户意向和确认收入。','把产业链各环节放在相同期间比较，记录相互支持或矛盾的证据。']},
 {id:'macro',title:'通胀与政策：追踪预期怎样变化',subtitle:'PCE / CPI → 政策判断 → 市场反应',icon:'macro',tone:'amber',kind:'观察清单',symbols:[],sector:null,question:'新公布的数据，是否改变了此前对通胀与政策路径的判断？',checks:['保存发布前的市场预期及来源时点，不能事后覆盖。','分开记录总项、核心分项和前值修订，统一同比或环比口径。','再观察利率与股价反应；同一时段波动不直接认定由该数据造成。']},
];
export default function ObservationsWorkspace({route,go,goSector,openEvent}){
 const mode=MODES.includes(route.mode)?route.mode:'专题跟踪';
 const topic=TRACKS.find(t=>t.id===route.topic)||TRACKS[0];
 const selectMode=next=>go('observations',{mode:next,topic:topic.id},{replace:true,scroll:false});
 return <>
  <WorkspaceHeading title="Wise 观察" description="保留事实，提出问题，跟踪后续验证" action={<span className="sp-draft-state">研究底稿 · 未发布</span>}/>
  <div className="sp-observation-toolbar"><Segments items={MODES} label="观察类型" value={mode} onChange={selectMode}/><span>{RESEARCH_DATE} 研究快照</span></div>
  {mode==='专题跟踪'?<div className="sp-observation-layout"><Panel className="sp-track-index" title="持续跟踪的主题" tone="purple"><label className="sp-mobile-topic-select">当前主题<select aria-label="选择观察主题" value={topic.id} onChange={e=>go('observations',{mode,topic:e.target.value},{replace:true,scroll:false})}>{TRACKS.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label><nav aria-label="观察主题">{TRACKS.map(t=><button key={t.id} className={`wt-tone-${t.tone}`} aria-pressed={t.id===topic.id} onClick={()=>go('observations',{mode,topic:t.id},{replace:true,scroll:false})}><Icon type={t.icon}/><span><b>{t.title}</b><small>{t.subtitle}</small><em>{t.kind}</em></span><Arrow/></button>)}</nav><Note>研究问题不等于投资结论。新的证据需要保留时间、出处与口径。</Note></Panel><Panel className="sp-track-detail" tone={topic.tone}><div className={`sp-track-title wt-tone-${topic.tone}`}><Icon type={topic.icon}/><div><span>{topic.kind}</span><h2>{topic.title}</h2></div></div><p className="sp-observation-question">{topic.question}</p><TrackEvidence topic={topic}/><h3>接下来怎样验证</h3><ol className="sp-verification-list">{topic.checks.map((item,i)=><li key={item}><span>{String(i+1).padStart(2,'0')}</span><p>{item}</p><small>待验证</small></li>)}</ol><div className="sp-observation-links">{topic.symbols.map(symbol=><TextButton key={symbol} onClick={()=>go('companies',{symbol})}>{symbol} 公司档案<Arrow/></TextButton>)}{topic.sector&&<TextButton onClick={()=>goSector(topic.sector)}>关联赛道<Arrow/></TextButton>}<TextButton onClick={()=>go('events',{kind:topic.id==='macro'?'macro':'earnings'})}>下一次事件<Arrow/></TextButton></div><details className="sp-list-notes"><summary>判断记录如何更新</summary><p>每次更新保存「当时的问题 → 新增证据及日期 → 支持或反驳什么 → 下一次验证条件」。当前只有资料与研究框架，没有虚构过往判断或验证结果。</p></details></Panel></div>:
   mode==='收盘复盘'?<ClosingObservation go={go} goSector={goSector}/>:<AgendaObservation mode={mode} go={go} openEvent={openEvent}/>}
 </>;
}
function TrackEvidence({topic}){
 if(topic.id==='memory')return <section className="sp-evidence-block"><div className="sp-section-line"><h3>已经核验的事实</h3><span>公司官方披露</span></div><div className="sp-evidence-row"><time>{MU_FINANCIALS.released}</time><div><b>{MU_FINANCIALS.period} 结果</b><p>营收 ${MU_FINANCIALS.revenueB}B，稀释 EPS ${MU_FINANCIALS.eps}；均为 {MU_FINANCIALS.basis} 口径。</p><a href={MU_FINANCIALS.source} target="_blank" rel="noreferrer">财报原文<Arrow external/></a></div></div><div className="sp-evidence-row"><time>2026-11-19</time><div><b>下一次电话会议已确认</b><p>美东 12 月 17 日 16:30，北京 12 月 18 日 05:30。会议时刻与结果发布时刻分别记录。</p><a href={OFFICIAL_EVENTS.find(e=>e.symbol==='MU').url} target="_blank" rel="noreferrer">公司公告<Arrow external/></a></div></div><Note>上季结果作为历史基线，不代表本期结果，也没有据此计算市场预期差。</Note></section>;
 return <section className="sp-evidence-block"><h3>{topic.id==='macro'?'已确认的下一步安排':'需要汇集的证据'}</h3>{topic.id==='macro'?<><p>先跟踪官方数据日程，再补充实际值、市场一致预期与修订记录。</p><div className="sp-evidence-row"><time>2026-11-25</time><div><b>PCE · 个人收入与支出</b><p>BEA 官方日程：美东 08:30，北京 21:30。</p><a href="https://www.bea.gov/news/schedule" target="_blank" rel="noreferrer">BEA 发布日程<Arrow external/></a></div></div></>:<><p>云厂商资本开支、芯片供应商交付、服务器及配套设备收入。</p><Note>目前保留研究路径；尚未汇集同一期间的完整数据，暂不下“需求已兑现”的判断。</Note></>}</section>;
}
function ClosingObservation({go,goSector}){
 const {quotes}=useStockQuotes();
 const stats=quoteBreadth(Object.values(quotes));
 const inProgress=Object.values(quotes).some(q=>q.marketState==='REGULAR');
 const sectors=catalog.sectors.map(s=>({...s,change:sectorChange(s.primary_symbols,quotes)})).filter(s=>s.change.date===stats.date&&s.change.value!==null).sort((a,b)=>b.change.value-a.change.value);
 return <>
  <Panel className="sp-observation-stats" tone="teal"><div><span>关注公司快照 · {stats.date}</span><QuoteCoverage/><h2>{inProgress?'常规时段行情仍在更新':'这份快照中，覆盖公司的表现如何？'}</h2><p>{stats.count} / {stats.total} 家有效报价，同交易日常规时段；非全市场统计。{inProgress?'当前为盘中快照，尚非最终收盘结果。':''}</p></div><dl><div><dt>上涨</dt><dd className="sp-positive">{stats.up}</dd></div><div><dt>下跌</dt><dd className="sp-negative">{stats.down}</dd></div><div><dt>持平</dt><dd>{stats.flat}</dd></div><div><dt>涨跌中位数</dt><dd><Change value={stats.median}/></dd></div></dl></Panel>
  <div className="sp-observation-two-columns"><Panel title="赛道表现对照" tone="purple"><div className="sp-observation-sector-list">{sectors.map(s=><button key={s.id} onClick={()=>goSector(s.id)}><span>{s.label}<small>同日成分等权 · {s.change.count}/{s.change.total}</small></span><Change value={s.change.value}/><Arrow/></button>)}</div></Panel><Panel title="复盘怎样形成判断" tone="amber"><ol className="sp-verification-list">{['先记录价格表现和有效覆盖范围。','再逐项核对公司新闻、财报与宏观事件。','把有证据的解释与待验证假设分开。','最后留下下一交易日的关注条件。'].map((text,i)=><li key={text}><span>0{i+1}</span><p>{text}</p></li>)}</ol><Note>当前已完成价格层统计，尚未对本次涨跌作因果归因。历史收益、市场资金净流入等缺失指标不推算填充。</Note><div className="sp-actions"><button className="wt-button" onClick={()=>go('news')}>核对相关新闻<Arrow/></button><button className="wt-button" onClick={()=>go('events')}>查看后续事件<Arrow/></button></div></Panel></div>
 </>;
}
function AgendaObservation({mode,go,openEvent}){
 const weekly=mode==='每周观察',today=useMarketDate();
 const week=weekDates(today),from=weekly?week[0]:today,to=weekly?addDays(week[0],6):today;
 const events=filterEvents(RESEARCH_EVENTS,{from,to,confirmed:true});
 return <div className="sp-observation-two-columns"><Panel title={weekly?'本周已确认安排':'今日发布前关注'} tone="amber" action={<TextButton onClick={()=>go('events')}>事件日历<Arrow/></TextButton>}><p className="sp-muted">{from}{weekly?` — ${to}`:''} · 美东日期</p><div className="sp-observation-agenda">{events.map(e=><button key={e.id} onClick={()=>openEvent(e)}><Icon type={e.kind==='market'?'calendar':'macro'}/><span><b>{e.title}</b><small>{eventTime(e)} · {e.source}</small></span><Arrow/></button>)}{!events.length&&<Note>所选期间没有已收录的官方确认事件。可在日历中查看估计日程。</Note>}</div><Note>这是一份发布前检查清单；安排已过也不代表结果已录入。</Note></Panel><Panel title={weekly?'本周要留下哪些观察':'发布前先记下三个问题'} tone="teal"><ol className="sp-verification-list">{(weekly?['哪些原有研究问题有了新证据？','数据、产业链与公司经营之间，哪里相互印证？','哪些结论仍缺少证据，下周在哪次事件验证？']:['这次数据对应哪个时期？预期来自何处、何时采集？','哪些分项与前值修订值得重点对照？','新信息需要满足什么条件，才会改变原有判断？']).map((text,i)=><li key={text}><span>0{i+1}</span><p>{text}</p></li>)}</ol><div className="sp-actions"><button className="wt-button" onClick={()=>go('observations',{mode:'专题跟踪',topic:'macro'})}>进入通胀与政策跟踪<Arrow/></button><button className="wt-button" onClick={()=>go('observations',{mode:'专题跟踪',topic:'memory'})}>进入公司跟踪<Arrow/></button></div><Note>尚未填写的预期和判断保持空缺，不将模板包装成已发布的研究报告。</Note></Panel></div>;
}
