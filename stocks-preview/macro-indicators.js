import reference from './macro-reference.json' with {type:'json'};
import fredHistory from './macro-history-reference.json' with {type:'json'};
import {humanPoint} from './macro-insights.js';
import {macroDay,macroPeriod,macroReleaseTime,nextMacroEvent} from './macro-model.js';
import {officialSchedule,pceHistory} from './macro-pce.js';
import {savedForecasts} from './macro-expectations.js';

const priceModes = label=>[
  {name:'同比',fields:[['headline',label],['core','核心 '+label]]},
  {name:'环比',fields:[['monthly',label],['coreMonthly','核心 '+label]]},
];
const specs = {
  pce:{ids:['PCEPI','PCEPILFE'],modes:priceModes('PCE'),
    series:[['PCEPI','yoy','headline'],['PCEPILFE','yoy','core'],['PCEPI_MOM','mom','monthly'],['PCEPILFE_MOM','mom','coreMonthly']],
    note:'整体和核心 PCE 均由季调指数计算。核心 PCE 剔除了食品和能源。'},
  cpi:{series:[['CPIAUCNS','yoy','headline'],['CPILFENS','yoy','core'],['CPIAUCSL','mom','monthly'],['CPILFESL','mom','coreMonthly']],
    modes:priceModes('CPI'),note:'同比采用未季调指数，环比采用季调指数。核心 CPI 剔除了食品和能源。'},
  ppi:{series:[['PPIFIS','mom','monthly'],['PPIFIS_YOY','yoy','headline']],ids:['PPIFIS'],
    modes:[{name:'环比',fields:[['monthly','最终需求 PPI']]},{name:'同比',fields:[['headline','最终需求 PPI']]}],
    note:'环比与同比均按最终需求季调指数 PPIFIS 计算。同比与按未季调指数发布的同比可能有差异。'},
  'nonfarm-payrolls':{series:[['PAYEMS','delta','headline']],name:'Nonfarm Payrolls',unit:'万人',
    modes:[{name:'月度变化',fields:[['headline','新增非农']]}],
    note:'按季调后的非农就业人数减去上月人数，负数表示就业岗位减少。'},
  'unemployment-rate':{series:[['UNRATE','level','headline']],name:'Unemployment Rate',
    modes:[{name:'季调',fields:[['headline','失业率']]}],
    note:'失业率是失业人数占劳动力人口的比例。它来自家庭调查，与非农就业的企业调查口径不同。'},
  gdp:{series:[['A191RL1Q225SBEA','level','headline']],name:'GDP',frequency:'Quarterly',
    modes:[{name:'年化环比',fields:[['headline','实际 GDP']]}],
    note:'比较相邻季度实际 GDP 的季调年化增速。历史序列含修订，首次估计和后续估计分开核对。'},
  'fed-rate':{name:'Fed Interest Rate Decision',frequency:'Policy',ids:[],
    modes:[{name:'目标区间',fields:[['upper','上限'],['headline','下限']]}],
    note:'阶梯线按美联储公布的调整生效日绘制。日历中的利率预期为单值，不能直接作为完整目标区间。'},
};

const validDay = (day,now)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Date.parse(day)<=Number(now);
const asList = rows=>Array.isArray(rows)?rows:[];
export function indicatorValue(page,value){
  return humanPoint({value,unit:specs[page.slug].unit||'%'},page.metric);
}
export const indicatorPeriod = (page,period)=>macroPeriod(period,specs[page.slug].frequency||'Monthly');

const seasonal=(page,id)=>['CPIAUCNS','CPILFENS'].includes(id)?'未季调':page.slug==='gdp'?'季调年化环比':'季调';
const validPeriod=(day,quarterly,now)=>validDay(day,now)&&day.endsWith('-01')&&
  (!quarterly||/-(01|04|07|10)-01$/.test(day));

function detailPoints(r,quarterly,now) {
  const points=asList(r.detail_history);
  if(!points.length||points.length>(quarterly?16:36)||
    points.at(-1)?.period!==(r.latest_observation_period||r.period))return null;
  // Both fields are calculated from a single FRED response. A partial deploy
  // or stale cache must never supersede the current short series.
  const byDate=new Map();
  for(const point of points){
    if(!validPeriod(point?.period,quarterly,now)||!(point.value===null||Number.isFinite(point.value)))return null;
    if(byDate.size){
      const expected=new Date(points[byDate.size-1].period);
      expected.setUTCMonth(expected.getUTCMonth()+(quarterly?3:1));
      if(expected.toISOString().slice(0,10)!==point.period)return null;
    }
    byDate.set(point.period,point.value);
  }
  for(const item of [...asList(r.history),r]){
    if(!Number.isFinite(item?.value)||byDate.get(item.period)!==item.value)return null;
  }
  return points;
}

function seriesHistory(page,data,now,detail) {
  const config=specs[page.slug];
  const incoming=asList(data?.metrics?.[page.metric]?.readings);
  if(page.slug==='pce'&&(!detail||!incoming.length)){
    if(detail&&Number(now)>=Date.parse(fredHistory.checkedAt)){
      return {rows:fredHistory.pce,archive:true,checkedAt:fredHistory.checkedAt};
    }
    return pceHistory(data,now);
  }
  const useArchive=Number(now)>=Date.parse(reference.checkedAt);
  if(page.metric==='fomc'){
    const valid=p=>validDay(p?.period,now)&&validDay(p?.checkedOn,now)&&Number.isFinite(p.value)
      &&Number.isFinite(p.upper)&&p.value<=p.upper&&Number.isFinite(p.change_bps);
    const current=asList(data?.policy_history).filter(valid);
    const archive=!current.length&&useArchive;
    const rows=(archive?reference.policy_history.filter(valid):current)
      .map(p=>({period:p.period,headline:p.value,upper:p.upper,bps:p.change_bps,checkedOn:p.checkedOn}))
      .sort((a,b)=>a.period.localeCompare(b.period));
    return {rows,archive,checkedAt:rows.at(-1)?.checkedOn};
  }

  const archive=!incoming.length&&useArchive;
  const readings=archive?reference.metrics[page.metric].readings:incoming;
  const byPeriod=new Map(),stamps=[];
  const quarterly=config.frequency==='Quarterly';
  const saved=fredHistory[page.slug];
  const savedByDate=new Map(saved.map(point=>[point.period,point]));
  let canUseArchive=detail&&Number(now)>=Date.parse(fredHistory.checkedAt);
  let short=false;
  for(const [id,method,field] of config.series){
    const matches=readings.filter(r=>r?.id===id);
    // Earlier versions had no PCE MoM or PPI YoY transforms. When all
    // available fields match, the entire dated vintage is still comparable.
    if(!matches.length&&((page.slug==='pce'&&id.endsWith('_MOM')&&!readings.some(r=>r?.method==='mom'))||
      (page.slug==='ppi'&&id==='PPIFIS_YOY'))){
      short=true;
      continue;
    }
    const r=matches[0];
    if(matches.length!==1||r.method!==method||r.frequency!==(config.frequency||'Monthly')||
      r.vintage!=='latest_revised'||r.unit!==(config.unit||'%')||
      (r.seasonal&&r.seasonal!==seasonal(page,id))||!(Date.parse(r.fetched_at)<=Number(now))||
      !validPeriod(r.period,quarterly,now)||!Number.isFinite(r.value)){
      canUseArchive=false;
      continue;
    }
    stamps.push(r.fetched_at);
    const extended=detail&&detailPoints(r,quarterly,now);
    const values=extended||[...asList(r.history),r];
    if(!extended&&r.latest_transform_missing)values.push({period:r.latest_observation_period});
    if(!extended||extended.length<saved.length)short=true;
    // The fetch time alone is not a revision. For old/short snapshots require
    // every overlapping period, including holes, to match the dated archive.
    const fields=new Map();
    const expectedUrl='https://fred.stlouisfed.org/series/'+id.replace(/_(MOM|YOY)$/,'');
    if((r.detail_history&&!extended)||r.latest_transform_missing||r.period!==saved.at(-1).period||
      r.seasonal!==seasonal(page,id)||(r.source_urls&&!asList(r.source_urls).includes(expectedUrl))||
      (r.latest_observation_period&&r.latest_observation_period!==r.period))canUseArchive=false;
    for(const p of values){
      if(!validPeriod(p?.period,quarterly,now)){canUseArchive=false;continue}
      if(!byPeriod.has(p.period))byPeriod.set(p.period,{period:p.period});
      if(Number.isFinite(p.value)){
        fields.set(p.period,p.value);
        byPeriod.get(p.period)[field]=p.value;
      }
      if(!savedByDate.has(p.period)||(p.value??undefined)!==savedByDate.get(p.period)[field])canUseArchive=false;
    }
    const first=[...fields.keys()].sort()[0];
    if(fields.size<(quarterly?11:13)||saved.some(row=>row.period>=first&&fields.get(row.period)!==row[field]))canUseArchive=false;
  }
  const checkedAt=stamps.sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
  if(short&&canUseArchive&&stamps.length){
    return {rows:saved,checkedAt:fredHistory.checkedAt,archive:true,
      matchedAt:!archive&&Date.parse(checkedAt)>Date.parse(fredHistory.checkedAt)?checkedAt:undefined};
  }
  const dates=[...byPeriod.keys()].sort();
  const rows=[];
  if(dates.length){
    const dt=new Date(dates.at(-1));
    for(let i=0;i<(quarterly?16:36)&&dt.toISOString().slice(0,10)>=dates[0];i++){
      const period=dt.toISOString().slice(0,10);
      rows.unshift(byPeriod.get(period)||{period});
      dt.setUTCMonth(dt.getUTCMonth()-(quarterly?3:1));
    }
  }
  return {rows,archive,checkedAt:archive?reference.checkedAt:checkedAt};
}

function nextOfficial(page,data,now){
  if(page.metric!=='fomc')return nextMacroEvent(officialSchedule(data,now),page.metric,now);
  const timed=asList(data?.releases).filter(e=>e?.name==='Fed Interest Rate Decision'&&e.confirmation==='confirmed'&&
    Date.parse(e.at)>Number(now)&&/^https:\/\/www\.federalreserve\.gov\//.test(e.official_url)).map(e=>({...e,url:e.official_url}));
  const upcoming=asList(data?.events).filter(e=>e?.metric==='fomc'&&e.source==='Federal Reserve'&&e.confirmation==='confirmed'&&
    e.endDate>=macroDay(now,'America/New_York')&&validDay(e.checkedOn,now)&&/^https:\/\/www\.federalreserve\.gov\//.test(e.url));
  const fallback=Number(now)>=Date.parse(reference.checkedAt)&&!upcoming.length?reference.events:[];
  const first=nextMacroEvent([...upcoming,...fallback],'fomc',now);
  const decision=nextMacroEvent(timed,'fomc',now);
  return first&&(!decision||decision.date>first.endDate)?first:decision;
}

function forecastFor(page,data,now){
  const {name}=specs[page.slug];
  if(!name)return null;
  const records=asList(data?.releases).filter(r=>r?.metric===page.metric&&r.name===name&&r.country==='US')
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  for(const release of records){
    const history=savedForecasts(release,now);
    if(!history.length)continue;
    const event=asList(data?.events).find(e=>e?.metric===page.metric&&e.confirmation==='confirmed'&&
      Date.parse(e.at)===Date.parse(release.at)&&e.referencePeriod===release.referencePeriod);
    if(page.metric==='gdp'&&(!event||event.source!=='BEA'||!/首次估计|第二次估计|第三次估计/.test(event.title)))continue;
    const actual=Date.parse(release.at)<=Number(now)&&Date.parse(release.fetched_at)<=Number(now)?release.actual:null;
    return {history,release,edition:page.metric==='gdp'?event.title:'',actual};
  }
  return null;
}

export function buildIndicator(page,data,now=Date.now(),zone='Asia/Shanghai',detail=true){
  const spec=specs[page.slug];
  const source=seriesHistory(page,data,now,detail);
  const next=nextOfficial(page,data,now);
  const forecast=forecastFor(page,data,now);
  const modes=spec.modes.filter(mode=>source.rows.some(row=>mode.fields.some(([field])=>Number.isFinite(row[field]))));
  const ids=spec.ids || spec.series.map(([id])=>id);
  const nextLabel=next?(next.at?'下次公布 ':'下次会议 ')+macroReleaseTime(next,zone):'下次公布时间待核验';
  const reason=['pce','cpi','ppi'].includes(page.metric)
    ?'暂未收录能区分同比、环比的公布前预期。':'暂无同口径的公布前预期留档。';
  return {...source,modes,ids,reason,next,nextLabel,forecast,unit:spec.unit||'%',note:spec.note};
}
