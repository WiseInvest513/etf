import {EVENTS,RESEARCH_DATE,MARKET_NOTES,EXTRA_NAMES} from './stock-model.js';
import {NAMES} from './stock-content.js';
import {mergeEarningsEvents,filterEvents} from './event-helpers.js';
export const EVENT_CHECKED_ON='2026-11-25';
const BLS_NOV='https://www.bls.gov/schedule/2026/11_sched.htm',BLS_DEC='https://www.bls.gov/schedule/2026/12_sched.htm';
const BEA='https://www.bea.gov/news/schedule',FED='https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
const FED_DEC='https://www.federalreserve.gov/newsevents/2026-December.htm';
const macro=(date,metric,title,referencePeriod,source,url)=>({id:`${metric}-${date}`,kind:'macro',metric,date,title,referencePeriod,at:`${date}T13:30:00Z`,source,url,confirmation:'confirmed',symbols:[],note:'官方日程已核对；实际值、市场预期与历史修订尚未接入。'});
export const MACRO_EVENTS=[
 macro('2026-11-06','jobs','非农就业与失业率','2026年10月','BLS',BLS_NOV),
 macro('2026-11-10','cpi','CPI / 核心 CPI','2026年10月','BLS',BLS_NOV),
 macro('2026-11-13','ppi','PPI / 核心 PPI','2026年10月','BLS',BLS_NOV),
 macro('2026-11-25','pce','PCE · 个人收入与支出','2026年10月','BEA',BEA),
 macro('2026-11-25','gdp','GDP 第二次估计与企业利润','2026年第三季度','BEA',BEA),
 macro('2026-12-04','jobs','非农就业与失业率','2026年11月','BLS',BLS_DEC),
 {id:'fomc-2026-12',kind:'fed',metric:'fomc',date:'2026-12-08',endDate:'2026-12-09',title:'FOMC 会议 · 经济预测',at:null,source:'Federal Reserve',url:FED,confirmation:'confirmed',symbols:[],checkedOn:'2026-12-09',note:'官方日历确认两日会议。决议与发布会另列。'},
 {id:'fed-release-decision-2026-12-09',kind:'fed',metric:'fomc',subtype:'decision',date:'2026-12-09',title:'美联储利率决议与声明',at:'2026-12-09T19:00:00Z',source:'美联储官方月历',url:FED_DEC,confirmation:'confirmed',symbols:[],checkedOn:'2026-12-09'},
 {id:'fed-release-press_conference-2026-12-09',kind:'fed',metric:'fomc',subtype:'press_conference',date:'2026-12-09',title:'美联储新闻发布会',at:'2026-12-09T19:30:00Z',source:'美联储官方月历',url:FED_DEC,confirmation:'confirmed',symbols:[],checkedOn:'2026-12-09'},
 macro('2026-12-10','cpi','CPI / 核心 CPI','2026年11月','BLS',BLS_DEC),
 macro('2026-12-15','ppi','PPI / 核心 PPI','2026年11月','BLS',BLS_DEC),
 macro('2026-12-23','pce','PCE · 个人收入与支出','2026年11月','BEA',BEA),
 macro('2026-12-23','gdp','GDP 第三次估计','2026年第三季度','BEA',BEA),
];
export const EVENT_KINDS={all:['全部事件','calendar','blue'],macro:['宏观数据','macro','amber'],fed:['美联储','macro','purple'],earnings:['财报与电话会','earnings','teal'],market:['交易安排','calendar','blue'],company:['公司活动','companies','purple']};
const market=Object.entries(MARKET_NOTES).map(([date,e])=>({id:`market-${date}`,date,kind:'market',title:e.title,note:e.text,at:date==='2026-11-27'?'2026-11-27T18:00:00Z':null,symbols:[],source:'NYSE',url:'https://www.nyse.com/trade/hours-calendars',confirmation:'confirmed'}));
export const RESEARCH_EVENTS=filterEvents([...MACRO_EVENTS,...mergeEarningsEvents(EVENTS),...market].map(e=>({...e,checkedOn:e.checkedOn||EVENT_CHECKED_ON,searchText:(e.symbols||[]).map(s=>NAMES[s]||EXTRA_NAMES[s]||s).join(' ')})));
export const NEXT_EVENTS=filterEvents(RESEARCH_EVENTS,{from:RESEARCH_DATE,confirmed:true});
