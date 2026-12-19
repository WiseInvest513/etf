import { STOCK_PURCHASE_LESSON } from './purchase-learning-content.js';

const ARTICLES = 'https://www.wise-invest.org/articles';

const BROKER_TUTORIAL = {
  icon: 'account',
  topic: '券商与账户准备',
  label: '美资券商对比',
  href: `${ARTICLES}/cross-border/bbae-schwab-ibkr-comparison`,
  context: '比较开户条件、账户类型和收费项目，再到券商官网核对适用条件。',
};

const FUNDING_TUTORIAL = {
  icon: 'funding',
  topic: '入金与资金核对',
  label: '资金入账与结算',
  href: `${ARTICLES}/us-stocks/settlement-and-withdrawal`,
  context: '沿着汇出、入账、结算和提现核对资金状态。',
};

const ORDER_TUTORIAL = {
  icon: 'order',
  topic: '读懂第一笔美股订单',
  label: '第一笔美股订单',
  href: `${ARTICLES}/us-stocks/first-order`,
  context: '用教程中的限价单示例核对交易时间、报价和成交状态。',
};

export const STOCK_COURSE_FOLLOW_UP = {
  id: 'stocks-practice',
  heading: '从 0 到 1 购买美股',
  description: '学完站内基础课，接下来到 Wise Invest 看实操。从准备券商账户、核对资金到账，到读懂第一笔订单，可以按顺序学，也可以直接打开正在卡住的一步。',
  action: '前往 Wise Invest 查看完整系列',
  coverSrc: '/wiseticks/learning/us-stock-zero-to-one.webp',
  tutorials: [BROKER_TUTORIAL, FUNDING_TUTORIAL, ORDER_TUTORIAL],
};

export const STOCK_COURSE_INTRO = {
  heading: '先分清三个概念',
  description: '股票、指数和 ETF 常常出现在同一个行情页面，看到它们时要核对的信息各不一样。',
  terms: [
    { icon: 'stock', label: '股票', detail: '代表一家公司的部分所有权，持有后会承担这家公司的经营风险和股价波动。' },
    { icon: 'market', label: '指数', detail: '按规则选出一组证券并衡量整体表现。标普 500 和纳斯达克 100 是两种不同的观察口径。' },
    { icon: 'fund', label: 'ETF', detail: '可以在交易所买卖的基金。跟踪指数的 ETF 通常让投资者间接持有一篮子资产，也有费用和价格波动。' },
  ],
};

export const STOCK_COURSE_PRACTICE = {
  heading: '认一张公司的股票名片',
  question: '以下哪一项是苹果普通股的交易代码？',
  fields: [
    { label: '公司名称', value: 'Apple Inc.' },
    { label: '交易代码', value: 'AAPL' },
    { label: '上市交易所', value: 'Nasdaq' },
  ],
  correctIndex: 1,
  feedback: 'AAPL 是交易代码，Apple Inc. 是公司名称，Nasdaq 是上市交易所。',
  sourceHref: 'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm',
  sourceLabel: '查看苹果 10-K 封面',
};

export const STOCK_COURSE_APPROACH = {
  heading: '从看行情，到有依据地做判断',
  intro: '第一次打开行情页，最显眼的是股价、涨跌幅和热门新闻。把学习顺序换一下，就能知道每条信息应该用来回答什么问题。',
  earlier: {
    title: '常见的起点',
    steps: ['看到热门股票', '只看价格涨跌', '想直接下单'],
    summary: '只看涨跌，容易漏掉生意做得怎么样、价格反映了什么预期，以及交易实际花了多少钱。',
  },
  current: {
    title: '在 WiseTicks 的学习路线',
    steps: ['认识市场和公司', '厘清资金与规则', '练习下单与复盘'],
    summary: '每一步留下一项能核对的东西，例如一页公司笔记、一份费用清单，或一张读得懂的订单。',
  },
};

export const STOCK_COURSE_STAGES = [
  {
    id: 'stocks-market',
    shortTitle: '认识市场',
    title: '一股代表什么？',
    description: '美股是在美国股票市场交易的股票。买入一股，意味着你持有了这家公司的一小部分权益。',
    explanation: '股价是市场当下对这份权益的定价。公司经营的变化和投资者预期都会影响它。先认出屏幕上的数字指什么，才知道要去查公司财报、指数规则，还是基金持仓。',
    icon: 'market',
    checklist: ['能用自己的话说出买一股意味着什么', '能解释个股价格和指数点位分别表示什么', '打开一只 ETF，找到它的跟踪目标和持仓'],
    links: [
      { href: '/etf/encyclopedia', label: '站内练习：比较纳指与标普', context: '看成分筛选、权重和参考 ETF，理解两个指数为何可能涨跌不同。' },
    ],
  },
  {
    id: 'stocks-company',
    shortTitle: '读懂公司',
    title: '用公开资料认识一家公司',
    description: '从一家公司做什么、谁愿意付钱开始，再用财报核对自己的理解。',
    explanation: '先找公司介绍或年报里的业务说明，弄清它卖什么、卖给谁。接着分开看收入、利润和经营现金流。收入回答卖了多少，利润反映收入扣除相关成本费用等项目后的结果，经营现金流记录日常经营带来的现金流入与流出。',
    icon: 'company',
    checklist: ['写下一句公司如何赚钱的解释', '找到收入、利润和经营现金流对应的报告期', '从财报记录一个风险和下季度要核对的问题'],
    links: [
      { href: 'https://www.sec.gov/answers/reada10k.htm', label: 'SEC 年报入门', context: '了解美股年报 10-K 的业务、风险和财务报表各在哪一节。' },
    ],
  },
  STOCK_PURCHASE_LESSON,
  {
    id: 'stocks-start',
    shortTitle: '认识账户',
    title: '分清银行与券商账户',
    description: '认识资金在哪里收付、订单在哪里提交、成交后持仓在哪里查看。',
    explanation: '银行账户主要负责资金收付，证券账户用来下单和持有证券。券商可能提供现金账户和保证金账户。保证金账户允许借款交易，涉及额外成本和亏损风险。比较前先核对本人是否符合开户条件，再看费用、可交易产品和账户规则。',
    icon: 'account',
    checklist: ['分清银行账户和证券账户各自的用途', '在券商的官方说明里核对居住地和账户条件', '找到账户类型、收费项目及支持产品的说明'],
    links: [
      { href: `${ARTICLES}/us-stocks/accounts-and-funding`, label: '美股投资流程入门', context: '从已有账户和资金条件找到需要补学的一步。' },
      BROKER_TUTORIAL,
    ],
  },
  {
    id: 'stocks-funding',
    shortTitle: '理解入金',
    title: '看懂一笔钱从汇出到可用',
    description: '把入金拆成汇出、入账和资金可用三个状态，逐步核对。',
    explanation: '银行显示汇出成功，资金可能仍在转账途中。券商显示入账后，账面余额、可交易资金和可提款资金也可能不同。用官方入金说明核对收款资料、币种、手续费和预计处理时间，再了解各状态在账户里如何显示。',
    icon: 'funding',
    checklist: ['在官方页面辨认收款资料与支持币种', '分清汇款费用与货币换汇成本', '能分别找到汇出凭证、入账记录和可用资金'],
    links: [
      { href: `${ARTICLES}/cross-border/hk-bank-comparison`, label: '香港银行账户怎么选', context: '了解文章如何按开户方式、费用和资金用途比较。' },
      FUNDING_TUTORIAL,
    ],
  },
  {
    id: 'stocks-trading',
    shortTitle: '读懂订单',
    title: '用一张示例订单理解交易',
    description: '从报价时间、买卖方向、数量和订单类型开始，再去读成交明细。',
    explanation: '限价买单设定可接受的最高买入价，限价卖单设定可接受的最低卖出价。价格触及设定值，订单仍可能因为可成交数量或排队而没有成交。订单已提交、部分成交、全部成交是不同状态，每笔实际成交价和费用要从成交记录核对。',
    icon: 'order',
    checklist: ['指出订单上的交易代码、买卖方向、数量和价格条件', '分辨已提交、部分成交和全部成交', '从成交记录找到实际价格、数量和费用'],
    links: [
      { href: `${ARTICLES}/us-stocks/buying-power`, label: '账户余额与购买力', context: '分清账户现金、已结算资金和可用购买力。' },
      ORDER_TUTORIAL,
      { href: '/learn/options', label: '美股期权入门', context: '读懂一张期权与普通股票订单的区别，再练习看期权链和算到期盈亏。' },
    ],
  },
  {
    id: 'stocks-review',
    shortTitle: '持续复盘',
    title: '把下一次财报变成复盘机会',
    description: '留下一页有来源、有日期的观察笔记，等新财报公布后对照更新。',
    explanation: '在财报日历里找到一家企业和发布时段，分清预计日程与已确认安排。把想核对的一项经营指标和一个风险记下来。新财报发布后对照上一份报告，标出确实变了什么，以及哪些问题还缺证据。',
    icon: 'review',
    checklist: ['记下公司、财报日期、时区和确认状态', '写下自己下次会核对的一项经营指标', '把已经核实的结果记进同一份观察笔记'],
    links: [
      { href: '/stocks/earnings', label: '站内练习：使用美股财报日历', context: '核对公司、财报日期，以及盘前、盘后与待确认状态。' },
      { href: '/ipo/us', label: '美股 IPO 日历与上市历史', context: '比较新股发行、上市状态和已有历史表现，并核对数据来源。' },
    ],
  },
];
