import {macroDay,macroPeriod} from './macro-model.js';

const FED='https://www.federalreserve.gov/aboutthefed/fedexplained/monetary-policy.htm';
const BEA='https://www.bea.gov/resources/learning-center';
export const GUIDES={
 fomc:{name:'美联储利率决议',question:'本次调整多少，之后的路径怎样变？',meaning:'利率上调会提高借贷成本，并通过折现率影响资产估值。实际市场反应还取决于企业盈利、后续政策路径，以及这些变化已经被预期计入多少。',watch:['比较实际决议与发布前预期的差距。','即使幅度符合预期，声明、经济预测和发布会仍可能改变后续路径。','把融资成本变化与经济增长、企业盈利放在一起判断。'],scenarios:[['低于预期','若同口径的调整小于预期，关注是否意味着政策路径缓和；也要区分是否因为增长恶化。'],['符合预期','幅度本身的新信息有限，继续看声明、点阵图与发布会。'],['高于预期','若调整大于预期，融资与估值约束可能增强，仍需核对未来路径和市场此前的定价。']],sources:[['美联储：政策如何传导',FED],['美联储：通胀与就业','https://www.federalreserve.gov/faqs/money_12856.htm']]},
 cpi:{name:'CPI 与核心 CPI',question:'物价变化是单月扰动，还是持续性增强？',meaning:'CPI 衡量消费者面对的价格变化。同比反映过去一年，环比更贴近近期动能；核心 CPI 剔除食品与能源，有助于观察更持续的价格压力。',watch:['同比和环比、总体和核心分别比较。','关注住房、核心服务与商品分项。','结合基数效应及连续数月变化，避免用一次波动推导政策转向。'],sources:[['BLS：CPI 说明','https://www.bls.gov/cpi/questions-and-answers.htm']]},
 pce:{name:'PCE 与核心 PCE',question:'消费价格是否继续向长期目标靠拢？',meaning:'PCE 衡量个人消费支出的价格变化。美联储的 2% 长期通胀目标以总体 PCE 同比衡量；核心 PCE 可辅助观察持续性，但两者不能混为同一个指标。',watch:['总体 PCE 与核心 PCE 分开看。','同时比较收入、实际消费和储蓄的变化。','2% 是长期目标，不是单月或核心指标的机械分界线。'],sources:[['BEA：PCE 价格指数','https://www.bea.gov/data/personal-consumption-expenditures-price-index'],['美联储：政策目标','https://www.federalreserve.gov/monetarypolicy/monetary-policy-what-are-its-goals-how-does-it-work.htm']]},
 ppi:{name:'PPI 生产者价格',question:'上游价格压力有没有继续传递？',meaning:'PPI 观察生产者销售商品和服务时面对的价格变化。它与居民消费价格的范围、权重和时点不同，不能把 PPI 的变动直接当作未来 CPI 的同幅变化。',watch:['区分总体、剔除食品能源以及贸易服务后的口径。','结合服务、商品与相关 PCE 分项。','核对环比、同比和修订，避免混用。'],sources:[['BLS：PPI 常见问题','https://www.bls.gov/ppi/faqs/']]},
 jobs:{name:'就业与失业率',question:'就业增量、失业率和工资是否指向同一方向？',meaning:'新增非农反映企业调查中的就业人数变化，失业率来自家庭调查。两者可以短期背离；工资、参与率和前月修订有助于判断就业变化是否持续。',watch:['把非农增量与日历预期及前月修订一起看。','失业率还会受到劳动参与变化影响。','工资与工时可帮助判断收入和消费支撑。'],sources:[['BLS：就业报告说明','https://www.bls.gov/news.release/empsit.tn.htm']]},
 claims:{name:'初请与续请失业金',question:'裁员压力是否持续增加，再就业是否更难？',meaning:'初请是新申请人数，续请反映仍在领取待遇的人数。人数低于预期通常意味着申请压力较小，但周度数据会受假期、季节调整和修订影响。',watch:['初请结合四周均值，减少单周噪声。','续请与初请的参考周可能不同，不直接相加。','观察是否连续走高，再与非农等月度数据对照。'],sources:[['美国劳工部：周度报告','https://www.dol.gov/ui/data.pdf']]},
 gdp:{name:'实际 GDP',question:'增长来自最终需求，还是库存与贸易扰动？',meaning:'美国季度 GDP 常按实际、季调年化环比发布，不等于季度同比。消费、投资、库存和净出口的贡献不同，初值与后续估计也可能调整。',watch:['确认是初值、第二次还是第三次估计。','关注消费和私人国内最终需求的支撑。','区分修订与真正新增的统计期间。'],sources:[['BEA：GDP 学习资料',BEA]]},
 retail:{name:'零售销售',question:'消费支出有韧性，还是价格推高了金额？',meaning:'零售销售主要记录名义销售金额，没有直接扣除价格影响。汽车、汽油等波动较大；控制组可以提供另一种消费观察，但也不代表全部消费。',watch:['总体、剔除汽车和控制组分别核对。','结合价格与实际消费，区分名义和实际增长。','同时留意前月修订。'],sources:[['Census：零售统计','https://www.census.gov/retail/index.html']]},
 pmi:{name:'ISM 采购经理指数',question:'活动还在扩张吗，扩张速度是否改变？',meaning:'ISM 采用扩散指数：50 以上通常表示所调查行业活动扩张，50 以下表示收缩。指数从 55 降至 52 仍可能是扩张放缓，并不等于产出已经下降。',watch:['制造业与服务业分开看。','同时关注新订单、就业与价格分项。','指数点数不是 GDP 增长百分比。'],sources:[['ISM：报告与方法','https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/']]},
};
const EXTRA={adp:['ADP 私营就业','私营就业调查与非农使用的覆盖范围、样本和方法不同。它能提供就业线索，但不能直接当作非农结果的预测。'],jolts:['JOLTS 职位空缺','职位空缺、招聘、离职与裁员共同描述劳动力需求。空缺下降可能意味着需求降温，需结合实际招聘与失业率判断。'],sp_pmi:['S&P Global PMI','与 ISM 属于不同机构的调查，样本和权重不同，不把两者接成同一条历史序列。50 是扩张与收缩的常用观察线。'],durables:['耐用品与资本品订单','汽车、飞机等大额订单会带来波动。非国防且剔除飞机的资本品订单，可辅助观察企业设备投资需求。'],production:['工业产出与产能','产出变化与产能利用率是不同概念。结合制造业、矿业、公用事业和天气因素观察变化。'],michigan:['密歇根大学消费者调查','信心是调查指标，不等于实际支出；通胀预期的期限不同，也不能直接当作未来 CPI 的数值预测。'],confidence:['消费者信心','信心反映调查参与者的感受和预期。需要结合收入、就业与实际消费，检验情绪是否转化为行为。'],housing:['美国住房数据','开工、许可、签约和成交处于不同环节，不能当作同一批住房的即时变化。结合利率、库存与价格观察。'],consumption:['个人收入与支出','收入和消费分别观察名义与实际变化；还需关注储蓄率和价格，以判断支出的可持续性。'],trade_prices:['进出口价格','进出口价格指数反映跨境交易的价格变化，不等于进出口金额或贸易量。注意汇率、能源和统计口径。'],productivity:['生产率与单位劳动力成本','单位劳动力成本同时受报酬和生产率变化影响；季度年化数据可能波动较大，需要留意修订。'],trade:['贸易与经常账户','贸易与经常账户覆盖范围不同。金额变动可能来自价格、数量和跨境收入，不能单独等同于国内需求强弱。'],regional:['地区制造业调查','这是特定地区的调查指标，不代表全美国经济。不同地区指数不能直接相加或拼接成同一序列。'],leading:['领先经济指标','领先指标是多项数据的组合，能提供方向线索，但不能据此确定经济拐点的准确日期。']};
const EXTRA_WATCH={
 adp:['比较新增人数与前期，区分增量放慢和就业减少。','结合行业构成与薪资变化，观察放缓是否广泛。','再与 BLS 非农交叉验证，不机械推算非农结果。'],
 jolts:['职位空缺与实际招聘分开看。','同时观察主动离职和裁员，区分流动减少与裁员增加。','与失业率及工资变化交叉验证劳动力供需。'],
 sp_pmi:['先区分制造业、服务业及综合指数。','初值与终值分开记录，留意修订。','结合新订单、就业和价格，不与 ISM 拼接历史。'],
 durables:['剔除交通运输后再观察广泛需求。','核心资本品订单与出货量分开看。','核对前月修订，避免单笔大额订单造成误判。'],
 production:['总产出与制造业产出分开观察。','天气可能显著影响公用事业分项。','结合产能利用率和制造业调查验证需求。'],
 michigan:['现状与未来预期分项分开看。','一年与长期通胀预期不要混用。','初值、终值及实际消费需交叉验证。'],
 confidence:['现状与预期的变化是否一致？','就业感受与收入预期分别观察。','结合实际消费，检验情绪是否转化为支出。'],
 housing:['许可、开工与成交对应不同阶段。','结合库存与按揭利率判断供需。','单月波动较大，需核对修订及连续数月方向。'],
 consumption:['名义支出与扣除价格后的实际支出分开。','比较收入、消费与储蓄率的组合。','同时看 PCE 价格，避免把涨价当成需求增长。'],
 trade_prices:['进口与出口、含能源与不含能源分别核对。','结合汇率和大宗商品价格变化。','价格指数不能代替实际贸易量。'],
 productivity:['确认非农商业部门与制造业的统计范围。','单位劳动力成本结合报酬和生产率拆分。','核对季度年化与修订，避免外推单季变化。'],
 trade:['商品与服务、贸易与经常账户分开。','区分价格变化和实际数量变化。','净出口对 GDP 的贡献还需核对进口与出口方向。'],
 regional:['核对调查覆盖的地区与行业。','结合新订单、就业和价格分项。','与全国制造业数据交叉，不代表全国增速。'],
 leading:['观察连续数月方向及分项广度。','结合就业、消费等同步数据验证。','不以单次变化确定衰退或复苏的日期。'],
};
export function guideFor(key){return GUIDES[key]||{name:EXTRA[key]?.[0]||'宏观指标',question:'变化是否持续，是否得到其他指标验证？',meaning:EXTRA[key]?.[1]||'先核对统计对象、参考期和单位，再把结果与预期及前值比较。',watch:EXTRA_WATCH[key]||['核对来源和参考期。','结合连续几期变化与其他指标。','预期差、趋势和市场反应分别观察。'],sources:key==='adp'?[['ADP：私营就业报告','https://adpemploymentreport.com/']]:[]};}

const n=(value,digits=1)=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:digits}).format(value);
const PEOPLE=new Set(['jobs','claims','adp','jolts']);
export function humanPoint(point,key='',signed=false){
 if(!Number.isFinite(point?.value))return '—';
 const value=point.value,sign=signed&&value>0?'+':'';
 const rate=v=>new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
 if(Number.isFinite(point.upper))return rate(value)+'–'+rate(point.upper)+'%';
 if(PEOPLE.has(key)&&['K','M','人','万人'].includes(point.unit)){
  const people=value*(point.unit==='K'?1000:point.unit==='M'?1000000:point.unit==='万人'?10000:1);
  return sign+(Math.abs(people)>=10000||(key==='jobs'&&Math.abs(people)>=1000)?n(people/10000,2)+'万人':n(people,0)+'人');
 }
 if(point.unit==='%')return sign+(key==='fomc'?rate(value):new Intl.NumberFormat('zh-CN',{minimumFractionDigits:1,maximumFractionDigits:1}).format(value))+'%';
 return sign+n(value,2)+(point.unit||'');
}
export function difference(actual,expected,key){
 if(!actual||!expected||actual.unit!==expected.unit||!Number.isFinite(actual.value)||!Number.isFinite(expected.value))return null;
 const delta=Number((actual.value-expected.value).toFixed(8));
 const amount=actual.unit==='%'?(key==='fomc'?n(Math.abs(delta)*100,2)+' 个基点':n(Math.abs(delta),2)+' 个百分点'):humanPoint({value:Math.abs(delta),unit:actual.unit},key);
 return {delta,amount,label:delta>0?'高于预期':delta<0?'低于预期':'符合预期',comparison:delta===0?'与日历预期一致':'较日历预期'+(delta>0?'多 ':'少 ')+amount};
}
export function policyExpectation(release){
 if(release?.name!=='Fed Interest Rate Decision'||release.consensus?.unit!=='%'||release.previous?.unit!=='%'||!Number.isFinite(release.consensus.value)||!Number.isFinite(release.previous.value))return null;
 const bps=Number(((release.consensus.value-release.previous.value)*100).toFixed(4));
 return {bps,value:(bps>0?'+':'')+n(bps,2),title:bps===0?'日历隐含维持不变':'日历隐含'+(bps>0?'加息 ':'降息 ')+n(Math.abs(bps),2)+' 个基点',note:'按日历前值与预期的单值口径相减；不是官方决议或概率。'};
}
export function explainRelease(r){
 if(r.name==='FOMC Meeting Minutes')return {headline:'关注委员对通胀和就业的分歧',detail:'纪要记录上次议息会议的讨论，可与当时的声明对照阅读。',tone:'neutral'};
 const guide=guideFor(r.metric),expected=policyExpectation(r),diff=difference(r.actual,r.consensus,r.metric);
 if(r.basis_status==='ambiguous')return {headline:'暂不判断预期差',detail:'来源尚未区分同比、环比或统计口径。查看原始条目后再比较。',tone:'neutral'};
 if(expected&&!r.actual)return {headline:expected.title,detail:'公布后先看实际幅度是否偏离预期，再看声明和后续政策路径。',tone:'neutral',expected};
 if(!r.actual)return {headline:r.text_event?'关注政策措辞与路径':'等待公布，先明确比较口径',detail:guide.question,tone:'neutral'};
 let detail=guide.question;
 if(r.metric==='jobs'&&r.name==='Nonfarm Payrolls')detail=diff?.delta<0?'就业增量弱于日历预期，继续核对工资、失业率和前月修订。':'结合失业率、工资与前月修订判断就业韧性。';
 if(r.metric==='adp')detail=(diff?.delta<0?'私营部门新增就业弱于日历预期。':'私营就业提供另一份劳动力需求线索。')+'继续对照非农、工资与修订，不把 ADP 等同于非农结果。';
 if(r.name==='Unemployment Rate')detail='失业率还受劳动参与变化影响，和新增就业一起观察。';
 if(r.metric==='claims')detail=diff?.delta<0?'新增申请压力低于日历预期；结合四周均值和续请判断持续性。':'单周申请可能受假期影响，连续数周变化更有参考意义。';
 if(['pmi','sp_pmi'].includes(r.metric))detail=r.actual.value>50?'高于50，调查活动仍在扩张；再看新订单、就业和价格。':r.actual.value<50?'低于50，调查活动处于收缩区间；继续看是否持续。':'位于50附近，调查活动接近扩张与收缩分界。';
 if(['cpi','pce','ppi'].includes(r.metric))detail='确认总体与核心、同比与环比后，再判断价格压力是否持续。';
 return {headline:diff?.comparison||'已公布，尚无同口径预期',detail,tone:diff?.delta>0?'above':diff?.delta<0?'below':'neutral',diff};
}
export function readingSummary(key,r){
 if(!r)return {headline:'暂未取得可核对的数值',detail:guideFor(key).question};
 const delta=r.previous?Number((r.value-r.previous.value).toFixed(4)):null;
 if(key==='fomc')return {headline:Number.isFinite(r.change_bps)?'最近一次'+(r.change_bps>0?'加息 ':r.change_bps<0?'降息 ':'维持 ')+Math.abs(r.change_bps)+'bp':'已收录的政策目标区间',detail:'利率水平、后续路径与市场预期需要一起判断。'};
 if(key==='pmi')return {headline:r.value>50?'调查活动仍处于扩张区间':r.value<50?'调查活动处于收缩区间':'处于50分界附近',detail:'与50比较行业方向，再与预期、上期比较变化。'};
 if(key==='jobs'&&r.id==='PAYEMS')return {headline:delta===null?'本期新增就业':(delta>0?'较上月多增 ':'较上月少增 ')+humanPoint({value:Math.abs(delta),unit:r.unit},key),detail:'人数变化需要结合失业率、工资与修订。'};
 const change=delta===null?'前期未收录':delta===0?'与前期持平':'较前期'+(delta>0?'上升 ':'下降 ')+n(Math.abs(delta),2)+(r.unit==='%'?' 个百分点':r.unit||'');
 return {headline:change,detail:r.latest_transform_missing?'最新期缺少同比基期，图中保留最近可计算月份。':guideFor(key).question};
}
export function importantUpcoming(releases,now,group='全部'){
 return releases.filter(r=>r.at&&Date.parse(r.at)>now&&r.priority<=2&&(group==='全部'||r.category===group)&&!r.text_event)
  .sort((a,b)=>a.at.localeCompare(b.at)||a.priority-b.priority)[0]||null;
}
export function latestMeaningful(releases,now,group='全部'){
 return releases.filter(r=>r.actual&&r.at&&Date.parse(r.at)<=now&&r.priority<=2&&(group==='全部'||r.category===group))
  .sort((a,b)=>b.at.localeCompare(a.at)||a.priority-b.priority||Number(b.name==='Nonfarm Payrolls')-Number(a.name==='Nonfarm Payrolls'))[0]||null;
}
export function monthlyChartPoints(reading){
 const points=[...(reading?.history||[])].sort((a,b)=>a.period.localeCompare(b.period));
 if(reading?.frequency!=='Monthly'||points.length<2)return points;
 const byDate=new Map(points.map(p=>[p.period,p]));const result=[];
 const last=points.at(-1).period;let day=points[0].period;
 for(let i=0;i<36&&day<=last;i++){
  result.push(byDate.get(day)||{period:day,value:null});
  const dt=new Date(day+'T12:00:00Z');dt.setUTCMonth(dt.getUTCMonth()+1);day=macroDay(dt,'UTC');
 }
 return result;
}
export function primaryReading(key,readings=[]){return (key==='cpi'?readings.find(r=>r.id==='CPIAUCSL'):null)||readings[0]||null;}
export const periodLabel=r=>(r?.frequency==='Release'?'发布日 ':'')+macroPeriod(r?.period,r?.frequency);
