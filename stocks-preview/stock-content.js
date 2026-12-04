export {STOCK_VIEWS as VIEWS} from '../src/platform/platform-model.js';
export const CHANNELS = [['all', '全部动态', 'news'], ['macro', '宏观与美联储', 'macro'], ['company', '公司与产业', 'sectors'], ['earnings', '财报动态', 'earnings'], ['wise', 'Wise 解读', 'recap']];
export const NAMES = {NVDA:'英伟达',AMD:'超威半导体',AVGO:'博通',MU:'美光科技',INTC:'英特尔',MSFT:'微软',GOOGL:'谷歌',AMZN:'亚马逊',META:'Meta',AAPL:'苹果',TSLA:'特斯拉',ORCL:'甲骨文',TSM:'台积电',VRT:'维谛技术',GEV:'GE Vernova'};
export const NEWS = [
  {id:'fomc', channel:'macro', category:'美联储', title:'利率决议之外，市场还在等什么？', text:'声明措辞、点阵图与发布会，决定政策路径的预期差。一次会议，沿着同一事件持续跟踪。', tags:['FOMC','利率预期'], destination:'macro', label:'查看宏观事件'},
  {id:'nvda', channel:'earnings', category:'科技财报', title:'英伟达：数据中心增长，如何兑现为利润？', text:'营收与 EPS 之外，继续追踪产品交付、毛利率与下一季指引。', tags:['NVDA','AI 芯片'], destination:'earnings', label:'查看财报跟踪', symbol:'NVDA'},
  {id:'pce', channel:'macro', category:'经济数据', title:'CPI、PPI、PCE，三个数字怎样串起来？', text:'从上游价格到居民消费，分清通胀结构与政策传导，再看利率预期如何变化。', tags:['通胀','PCE'], destination:'macro', label:'查看指标详情'},
  {id:'infra', channel:'company', category:'公司与产业', title:'AI 算力之后，电力与散热走到台前', text:'从算力需求到基础设施，沿着产品与订单追踪产业链的传导。', tags:['数据中心','VRT','AVGO'], destination:'sectors', label:'查看相关赛道', sector:'power_equipment'},
  {id:'mu', channel:'earnings', category:'科技财报', title:'美光财报观察：HBM 交付、存储定价与资本开支', text:'从产品结构、供需与产能节奏，梳理下一阶段的业务线索。', tags:['MU','HBM'], destination:'earnings', label:'查看财报跟踪', symbol:'MU'},
  {id:'daily', channel:'wise', category:'Wise 解读', title:'每日复盘：从市场变化，到下一交易日的观察清单', text:'串联市场、宏观、产业链和重点公司，最后落到下一交易日的观察清单。', tags:['盘后复盘','观察清单'], destination:'recap', label:'阅读复盘结构'},
];
export const METRICS = [
  {key:'fomc', name:'美联储利率决议',group:'美联储',unit:'目标利率区间',agency:'Federal Reserve',focus:'决议、声明、发布会、纪要与经济预测分别记录，关注政策预期的变化。'},
  {key:'cpi',name:'CPI / 核心 CPI',group:'通胀',unit:'同比 / 环比',agency:'BLS',focus:'区分住房、核心服务与商品价格，不只看 headline 数字。'},
  {key:'ppi',name:'PPI / 核心 PPI',group:'通胀',unit:'同比 / 环比',agency:'BLS',focus:'观察上游价格及与消费通胀相关的分项，避免把不同口径直接比较。'},
  {key:'pce',name:'PCE / 核心 PCE',group:'通胀',unit:'同比 / 环比',agency:'BEA',focus:'同时保留个人收入与消费背景，结合核心分项观察通胀持续性。'},
  {key:'jobs',name:'非农就业 / 失业率',group:'就业',unit:'新增人数 / 比率',agency:'BLS',focus:'新增就业、工资、失业率与前月修订一起看。'},
  {key:'claims',name:'初请失业金人数',group:'就业',unit:'人数 / 四周均值',agency:'DOL',focus:'结合连续数周变化，区分季节扰动与就业趋势。'},
  {key:'gdp',name:'GDP',group:'增长',unit:'实际增速 / 估计轮次',agency:'BEA',focus:'保留初值与修订版本，拆分消费、投资与库存贡献。'},
  {key:'retail',name:'零售销售',group:'增长',unit:'环比 / 控制组',agency:'Census',focus:'名义消费与实际需求分开解读，关注主要分项。'},
  {key:'pmi',name:'PMI / ISM',group:'增长',unit:'指数 / 子项',agency:'按发布机构区分',focus:'制造业与服务业分开，关注新订单、就业与价格分项。'},
];
export const EARNINGS = [
  {symbol:'NVDA',metric:'数据中心收入 · 毛利率 · 下一季指引',sector:'ai_chip'},
  {symbol:'MSFT',metric:'Azure 增长 · AI 投入 · 资本开支',sector:'platform_cloud'},
  {symbol:'AVGO',metric:'AI 收入 · 定制 ASIC · 网络业务',sector:'ai_chip'},
  {symbol:'MU',metric:'HBM 交付 · 存储定价 · 资本开支',sector:'memory'},
  {symbol:'AMZN',metric:'AWS 增长 · 云利润率 · 资本开支',sector:'platform_cloud'},
  {symbol:'GOOGL',metric:'云业务 · 搜索与广告 · 资本开支',sector:'platform_cloud'},
  {symbol:'INTC',metric:'产品业务 · 代工进展 · 毛利率',sector:'foundry_equipment'},
];
export const RECAP = [
  {title:'市场总览',question:'今天的市场变化，主要由什么推动？',items:['指数与市场广度','利率、美元与风险偏好','事件与价格反应分开记录']},
  {title:'宏观与政策',question:'哪些新信息改变了原有预期？',items:['经济数据与政策事件','实际值、预期差与修订','接下来需要验证的条件']},
  {title:'赛道与产业链',question:'变化传导到了产业链的哪一段？',items:['上游供给与下游需求','订单、价格与交付','关联公司与产品']},
  {title:'重点公司',question:'企业的核心判断有没有变化？',items:['MU / INTC / AVGO 固定跟踪','财报、指引与公司公告','区分新事实与原有判断']},
  {title:'下一交易日',question:'接下来最值得关注的是什么？',items:['已确认的宏观与财报时间','待核实的信息','可证伪的观察条件']},
];

