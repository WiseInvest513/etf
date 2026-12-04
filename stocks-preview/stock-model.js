import {sectorChange as calculateSectorChange} from './stock-data-helpers.js';
import quoteSnapshot from './data/quotes.json';
import calendarSnapshot from './data/calendar.json';
import newsSnapshot from './data/news.json';
import {HEADLINE_ZH} from './headline-translations.js';

export const RESEARCH_DATE='2026-11-25';
export const QUOTE_SNAPSHOT=quoteSnapshot;
export const QUOTES=Object.fromEntries(quoteSnapshot.quotes.map(q=>[q.symbol,q]));
export const CALENDAR_COVERAGE=calendarSnapshot.coverage;
export const SNAPSHOT_AT=calendarSnapshot.fetchedAt;
export const MARKET_NOTES={'2026-11-26':{title:'感恩节 · 美股休市',text:'交易休市，财报披露仍以公司公告为准。'},'2026-11-27':{title:'提前收市',text:'常规交易于美东 13:00 结束。'}};
export const MU_REPORT_URL='https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Fiscal-Fourth-Quarter-and-Full-Year-2026-Results/';
export const OFFICIAL_EVENTS=[
  {symbol:'AVGO',date:'2026-12-09',session:'after',confirmation:'confirmed',fiscalPeriod:'FY2026 Q4',source:'博通 IR',url:'https://investors.broadcom.com/node/64841/pdf',callAt:'2026-12-09T22:00:00Z',releaseAt:null,epsEstimate:null},
  {symbol:'MU',date:'2026-12-17',session:'after',confirmation:'confirmed',eventType:'call',fiscalPeriod:'FY2027 Q1',source:'美光 IR',url:'https://micron.gcs-web.com/node/51226/pdf',callAt:'2026-12-17T21:30:00Z',releaseAt:null,epsEstimate:null},
];
export const EVENTS=[...CALENDAR_COVERAGE.flatMap(d=>d.events),...OFFICIAL_EVENTS];
export const MU_FINANCIALS={period:'FY2026 Q4',released:'2026-09-30',periodEnd:'2026-09-03',currency:'USD',basis:'GAAP',revenueB:54.229,eps:32.87,netIncomeB:37.701,grossMargin:86.8,operatingCashflowB:43.97,source:MU_REPORT_URL,
  segments:[{name:'云存储 CMBU',value:16.283},{name:'核心数据中心 CDBU',value:18.002},{name:'移动与客户端 MCBU',value:13.114},{name:'汽车与嵌入式 AEBU',value:6.824}],
  guidance:{period:'FY2027 Q1',revenue:'$61.5B ± $1.5B',eps:'$38.15 ± $1.00',grossMargin:'约 86.25%',basis:'Non-GAAP'},
};
export const SECTOR_STYLE={
 ai_chip:['AI 芯片','chip','purple'],foundry_equipment:['晶圆与设备','chip','blue'],memory:['HBM 与存储','memory','teal'],
 servers_compute:['服务器与算力','sectors','blue'],optical_network:['光通信与网络','network','purple'],power_equipment:['电力与散热','power','amber'],
 utilities:['电力运营','power','teal'],nuclear_fuel:['核电与铀','atom','purple'],storage_power:['储能与供电','battery','teal'],
 platform_cloud:['云与平台','cloud','blue'],data_ai_software:['AI 与数据平台','sectors','purple'],cybersecurity:['网络安全','shield','teal'],business_software:['企业软件','tools','blue'],
 robotics:['机器人','robot','amber'],commercial_space:['商业航天','rocket','purple'],defense_aerospace:['航空与国防','plane','blue'],
};
export const SECTOR_INTRO={memory:'从 HBM、DRAM 到 NAND、SSD，分别观察带宽、容量、价格与供给节奏。先区分产品，再追踪对应公司。',ai_chip:'从 GPU 到定制 ASIC，沿着芯片设计、客户需求与算力部署观察订单、交付和盈利。',power_equipment:'数据中心的扩张连接供配电、液冷、备用电源与电网设备。关注订单转化和交付节奏。',platform_cloud:'云平台把算力变成服务；观察云收入、资本开支与 AI 服务的变现进度。'};
export const EXTRA_NAMES={MRVL:'迈威尔',ASML:'阿斯麦',AMAT:'应用材料',LRCX:'拉姆研究',SNDK:'闪迪',WDC:'西部数据',SIMO:'慧荣科技',RMBS:'Rambus',DELL:'戴尔',SMCI:'超微电脑',APLD:'Applied Digital',IREN:'IREN',LITE:'Lumentum',COHR:'Coherent',AAOI:'应用光电',ANET:'Arista',ETN:'伊顿',PWR:'Quanta',CEG:'星座能源',VST:'Vistra',NRG:'NRG Energy',NEE:'新纪元能源',OKLO:'Oklo',SMR:'NuScale',CCJ:'Cameco',LEU:'Centrus',BWXT:'BWX Technologies',FLNC:'Fluence',SNOW:'Snowflake',PLTR:'Palantir',MDB:'MongoDB',DDOG:'Datadog',PANW:'Palo Alto',CRWD:'CrowdStrike',NET:'Cloudflare',CRM:'Salesforce',NOW:'ServiceNow',APP:'AppLovin',SHOP:'Shopify',TER:'泰瑞达',HSAI:'禾赛',RKLB:'火箭实验室',ASTS:'AST SpaceMobile',LUNR:'Intuitive Machines',PL:'Planet Labs',LMT:'洛克希德马丁',NOC:'诺斯罗普格鲁曼',RTX:'RTX',BA:'波音',WMT:'沃尔玛',DE:'迪尔',BIDU:'百度',BILI:'哔哩哔哩',PDD:'拼多多',LI:'理想汽车',COST:'好市多',ZM:'Zoom',INTU:'Intuit',WDAY:'Workday',HPQ:'惠普'};
export {finite,pct,money,dateKey,dateTime,addDays,weekDates,monthDates,relatedHoldings} from './stock-data-helpers.js';
export function sectorChange(symbols,quotes=QUOTES){return calculateSectorChange(symbols,quotes);}
const aliases={NVDA:/nvidia|英伟达/i,MU:/micron|美光/i,MSFT:/microsoft|微软/i,AVGO:/broadcom|博通/i,AMZN:/amazon|亚马逊/i,GOOGL:/google|alphabet|谷歌/i,TSLA:/tesla|特斯拉/i};
const officialNews=[{id:'micron-call',title:'Micron Technology to Report Fiscal First Quarter Results on December 17, 2026',titleZh:'美光确认 12 月 17 日举行 FY2027 第一季度财报电话会议',url:OFFICIAL_EVENTS[1].url,publishedAt:'2026-11-19T21:01:00Z',source:'美光 IR',channel:'earnings',symbols:['MU']},{id:'broadcom-call',title:'Broadcom to announce fourth quarter and fiscal year 2026 results on December 9',titleZh:'博通将于 12 月 9 日盘后发布第四季度及全年业绩',url:OFFICIAL_EVENTS[0].url,publishedAt:'2026-11-09',datePrecision:'day',source:'博通 IR',channel:'earnings',symbols:['AVGO']}];
export const PUBLIC_NEWS=[...newsSnapshot.items.filter(n=>n.channel!=='macro'||/discount rate|Federal Open Market Committee|senior financial officers/i.test(n.title)).map((n,i)=>({...n,titleZh:HEADLINE_ZH[n.title],id:'source-'+i,symbols:Object.entries(aliases).filter(([,r])=>r.test(n.title)).map(([s])=>s)})),...officialNews].sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||''));
export const NEWS_FETCHED_AT=newsSnapshot.fetchedAt;
