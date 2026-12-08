import { entryCosts, feeComparison, stockCosts, fxImpact, cryptoCosts, yieldConversion } from './tool-models.js';
import {riskBudget,riskReward,leverageScenario} from './risk-models.js';
import { calculateDca } from './dca-calculator.js';

const field = (key, label, min, max, step = 'any') => ({ key, label, min, max, step });
const direction={key:'direction',label:'计算方向',options:[['long','做多情景'],['short','做空情景']]};
const entry=field('entry','假设入场价（同一报价币）',.000001,1e8);
const stop=field('stop','假设止损价（同一报价币）',.000001,1e8);
export const TOOLS = [
  {id:'risk',group:'风险情景',icon:'⚖️',title:'风险预算与数量',short:'能承担多少，折算多少数量',description:'填写一笔交易可承担的损失金额，观察入场价与止损距离如何影响数量。',calculate:riskBudget,initial:{direction:'long',budget:'100',entry:'100',stop:'95'},fields:[direction,field('budget','本次可承担损失（同一报价币）',.01,1e8),entry,stop],note:'数量＝风险预算÷入场价与止损价的距离。股票可按交易规则向下取整；代币数量按平台精度向下取整。未计费用、滑点及跳空；止损单不保证按填写价格成交，实际亏损可能超过预算。无需提供账户余额或持仓。'},
  {id:'reward',group:'风险情景',icon:'↔️',title:'风险回报比',short:'目标空间是否覆盖预设风险',description:'对照入场、止损和目标三个价格，明确每承担 1 单位风险对应的目标回报。',calculate:riskReward,initial:{direction:'long',entry:'100',stop:'95',target:'110'},fields:[direction,entry,stop,field('target','假设目标价（同一报价币）',.000001,1e8)],note:'回报风险比＝目标价格距离÷止损价格距离。理论保本胜率＝风险÷（风险＋回报），仅适用于每次盈亏固定且无费用的数学情景，不是实际胜率或行情预测。'},
  {id:'leverage',group:'风险情景',icon:'📐',title:'杠杆情景',short:'看清保证金和价格波动',description:'固定名义金额，看看杠杆如何改变初始保证金与保证金收益率。',calculate:leverageScenario,initial:{direction:'long',entry:'100',exit:'95',notional:'1000',leverage:'5'},fields:[direction,entry,field('exit','假设平仓价（同一报价币）',.000001,1e8),field('notional','名义金额（同一报价币）',.01,1e8),field('leverage','杠杆倍数（1–100）',1,100)],note:'初始保证金＝名义金额÷杠杆倍数。按线性合约和一次成交计算，未计手续费、资金费率、维持保证金与强平。本工具不计算强平价；结果亏损超过保证金时，实际交易通常已受强平机制影响。'},
  { id:'compare', group:'ETF 与基金', icon:'🧺', title:'基金 / ETF 对比', short:'对比费率、规模与跟踪表现', description:'选同一指数下的产品，横向核对费用、额度与历史表现。' },
  { id:'entry', group:'ETF 与基金', icon:'⚖️', title:'场内外买入成本', short:'把佣金与溢价换成金额', description:'用相同预算，对照场外申购费与场内佣金、折溢价。', calculate:entryCosts,
    initial:{amount:'10000',subscribe:'0.1',premium:'1',commission:'0.03',minimum:'5'},
    fields:[field('amount','买入预算（元）',1,1e8),field('subscribe','场外申购费率（%）',0,50),field('premium','场内折溢价（%，可为负）',-90,100),field('commission','场内佣金率（%）',0,10),field('minimum','最低佣金（元）',0,1e5)],
    note:'按一笔买入、相同净值敞口比较。场外申购费按外扣法，场内预算先扣佣金，再除以 1＋折溢价率；不含持有及卖出费用。' },
  {
    id: 'dca', group: 'ETF 与基金', icon: '🌱', title: '定投计算器',
    short: '估算长期积累和达标所需月投',
    description: '按月投入能累积多少？给定期限或月投金额，倒推达标条件。',
    calculate: calculateDca,
    initial: { monthlyContribution: '3000', years: '15', initialPrincipal: '0', annualReturn: '6', target: '1000000' },
    fields: [
      field('monthlyContribution', '每月投入（元）', 0, 1e8),
      field('years', '计划年数（1–60）', 1, 60, 1),
      field('initialPrincipal', '起始本金（元，可填 0）', 0, 1e9),
      field('annualReturn', '假设净年化回报（%）', -99, 100),
      field('target', '目标金额（元）', .01, 1e10),
    ],
    note: '先将有效年化回报折算为等效月回报，每月先计收益，再在月末投入。按填写的净年化假设测算，不另扣费用或税费，不调整通胀。所需月投向上取整到分；以当前月投查找首次达标时间，范围为起点至第 60 年。',
  },
  { id:'fees', group:'ETF 与基金', icon:'📉', title:'长期费用对比', short:'看费率差如何累积', description:'在相同收益假设下，比较两档年费率对长期结果的影响。', calculate:feeComparison,
    initial:{amount:'10000',years:'10',growth:'5',feeA:'0.2',feeB:'1'},
    fields:[field('amount','示例本金（元）',1,1e8),field('years','比较年数（1–30）',1,30,1),field('growth','假设费前年收益率（%）',-95,100),field('feeA','方案 A 年费率（%）',0,10),field('feeB','方案 B 年费率（%）',0,10)],
    note:'一次投入，每年先计算假设收益，再扣年费。差额同时包含费用和复利影响；实际基金通常每日计提。本工具是数学情景，不是收益预测。', source:['费用如何影响结果','https://www.investor.gov/introduction-investing/getting-started/understanding-fees'] },
  { id:'stocks', group:'美股与汇率', icon:'📈', title:'美股交易成本', short:'比较两种佣金方案', description:'比较按股收费、最低佣金与每笔附加费，看看小额订单的实际成本。', calculate:stockCosts,
    initial:{price:'100',shares:'100',rateA:'0.005',minimumA:'1',otherA:'0',rateB:'0',minimumB:'0',otherB:'2'},
    fields:[field('price','假设成交价（美元 / 股）',.01,1e6),field('shares','交易股数（整股）',1,1e6,1),field('rateA','A · 每股佣金（美元）',0,10),field('rateB','B · 每股佣金（美元）',0,10),field('minimumA','A · 每笔最低佣金（美元）',0,1000),field('minimumB','B · 每笔最低佣金（美元）',0,1000),field('otherA','A · 每笔其他费用（美元）',0,1000),field('otherB','B · 每笔其他费用（美元）',0,1000)],
    note:'A / B 均为可改的费用示例，不对应特定券商。按相同股数、相同收费规则各买卖一次；保本价只覆盖填写的费用，不含换汇、税费、滑点或未填写的交易费用。' },
  { id:'fx', group:'美股与汇率', icon:'💱', title:'汇率影响拆解', short:'美元涨幅与人民币收益', description:'看清资产价格与美元兑人民币汇率，如何共同改变收益。', calculate:fxImpact,
    initial:{amount:'10000',start:'7.2',end:'7',growth:'10'},
    fields:[field('amount','示例本金（美元）',1,1e8),field('growth','美元资产涨跌（%）',-100,1000),field('start','期初汇率（人民币 / 美元）',.01,1000),field('end','期末汇率（人民币 / 美元）',.01,1000)],
    note:'人民币收益率＝(1＋美元资产收益率)×(期末汇率÷期初汇率)－1。汇率为可改的情景值，不是即时报价；不含换汇点差、费用和税项。' },
  { id:'crypto', group:'加密与通用', icon:'🪙', title:'加密现货成本', short:'拆开手续费、滑点与提币费', description:'把一次买入与提币的费用放在一起，查看预算中有多少消耗在成本上。', calculate:cryptoCosts,
    initial:{amount:'1000',fee:'0.1',slippage:'0.2',transfer:'2'},
    fields:[field('amount','兑换预算（报价币，如 USDT）',.01,1e8),field('fee','交易手续费率（%）',0,20),field('slippage','不利成交价偏离（%）',0,50),field('transfer','提币总费用（折合报价币）',0,1e6)],
    note:'先从预算扣交易费，再按成交价偏离折算基准价值，最后扣提币费用。所有金额使用同一报价币；提币费如已包含网络费，不要重复加入。默认值仅为示例，不是平台报价。', source:['核对平台当前交易费率','https://help.coinbase.com/en/coinbase/trading-and-funding/advanced-trade/advanced-trade-fees'] },
  { id:'yield', group:'加密与通用', icon:'🔁', title:'APR / APY 换算', short:'统一年化与复利口径', description:'把标注的年利率换成相同复利口径，比较数字代表的实际含义。', calculate:yieldConversion,
    initial:{amount:'10000',rate:'6',periods:'12',mode:'apr'},
    fields:[{key:'mode',label:'已知年化口径',options:[['apr','APR · 名义年利率'],['apy','APY · 有效年收益率']]},field('rate','已知年化数值（%）',0,100),{key:'periods',label:'复利频次',options:[['1','每年 1 次'],['12','每月 1 次'],['365','每日 1 次']]},field('amount','示例本金（同一计价单位）',1,1e8)],
    note:'APY＝(1＋APR÷每年复利次数)^复利次数－1。假设利率恒定、收益足额再投入，未扣手续费；不代表任何加密产品的保证收益或安全性。', source:['年收益率口径说明','https://www.consumerfinance.gov/rules-policy/regulations/1030/a/'] },
];
