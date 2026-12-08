import { LEARNING_ARTICLES, MAIN_LEARNING_URL } from './learning-content.js';
import { ETF_LEARNING_META } from './learning-route-meta.js';

function mainArticle(slug) {
  const { mainUrl, title, summary } = LEARNING_ARTICLES.find(article => article.slug === slug);
  return { href: mainUrl, label: title, context: summary };
}

const COMPARE_TUTORIAL = {
  ...mainArticle('compare-index-funds'),
  icon: 'fund',
  topic: '比较跟踪同一指数的产品',
  context: '把费率、跟踪表现、份额和交易条件放到同一张表里，再比较有哪些实际差别。',
};

const BUY_TUTORIAL = {
  ...mainArticle('purchase-routes'),
  icon: 'account',
  topic: '看懂场内、场外与境外购买路径',
  context: '逐条核对账户资格、交易币种、申购或成交方式，以及退出时的处理规则。',
};

const PLAN_TUTORIAL = {
  ...mainArticle('long-term-plan'),
  icon: 'review',
  topic: '写下一份长期持有计划',
  context: '认识投入频率、暂停条件、回撤应对和持有复核，在做决定之前把边界写下来。',
};

const STAGES = [
  {
    id: 'etf-basics',
    shortTitle: '认识 ETF',
    title: '买一份 ETF，买到的是什么？',
    description: 'ETF 是交易所交易基金。买入的是基金份额，份额价值会随基金实际持有的资产变动。',
    explanation: '指数负责度量一组证券的表现。跟踪指数的 ETF 按基金文件载明的目标投资，管理费、复制方式及交易成本都可能让结果偏离指数。交易所上的成交价也会随供需变化，和单位净值各有自己的用途。',
    icon: 'fund',
    checklist: ['说出 ETF 份额、指数点位和基金净值分别表示什么', '打开一则基金资料，找到投资目标与基金代码', '核对基金是跟踪指数还是主动管理'],
    links: [mainArticle('what-is-etf')],
  },
  {
    id: 'etf-index',
    shortTitle: '理解指数',
    title: '用成分和权重看懂纳指与标普',
    description: '指数规则决定纳入哪些公司，以及每家公司对指数涨跌有多大影响。',
    explanation: '纳斯达克 100 覆盖符合规则的纳斯达克上市大型非金融企业。标普 500 采用另一套美国大型公司选样规则。两者可能同时持有部分大公司，比较时要连同权重和行业分布一起看。持有两只追踪不同指数的基金，分散程度仍取决于最终资产暴露。',
    icon: 'market',
    checklist: ['找到两种指数所采用的成分筛选规则', '比较行业和头部成分权重', '核对共同持仓及持仓所对应的报告日期'],
    links: [
      { href: '/etf/encyclopedia', label: '在 ETF 百科比较纳指与标普', context: '查看编制方法、历史回撤和参考 ETF 持仓。' },
      mainArticle('nasdaq-vs-sp500'),
    ],
  },
  {
    id: 'etf-compare',
    shortTitle: '比较产品',
    title: '同一个指数，基金也会不一样',
    description: '先用基金代码和份额核对产品身份，再把可比较的字段排在一起。',
    explanation: '跟踪相同指数的基金，可能有不同的币种、费用、成立日期和跟踪表现。看费率要区分持续费用和交易时发生的成本。比较收益要用同一期间、同一币种并对齐分红口径，不能把一只产品的净值回报与另一只的市场成交价涨幅直接比较。',
    icon: 'stock',
    checklist: ['核对基金代码、份额类别和跟踪标的', '记录持续费用及自己所用渠道的交易成本', '只在时间、币种和分红口径一致时比较回报'],
    links: [
      { href: '/tools?view=compare', label: '用 WiseTicks 比较基金与 ETF', context: '把候选产品放到同一张表里看费用、数据日期和其他字段。' },
      COMPARE_TUTORIAL,
    ],
  },
  {
    id: 'etf-cost',
    shortTitle: '看净值与溢价',
    title: '区分成交价、净值和估值',
    description: '场内溢价是成交价格相对参考净值的偏离。比较前先确认两者的单位、币种和时间。',
    explanation: '单位净值是基金公布的每份资产净值，场内价格由交易形成。跨境 ETF 的最新官方净值可能对应更早的海外交易日，持仓估值又会受到披露覆盖率、行情与汇率的影响。分开核对数据时点，才能理解溢价显示的是哪一种偏离。',
    icon: 'funding',
    checklist: ['核对交易报价时间和净值所属日期', '分清官方净值、参考净值和持仓估值', '把交易费与折溢价变动分别记入成本记录'],
    links: [
      { href: '/qdii', label: '查看 QDII 估值口径', context: '找出估算时点、持仓披露日期和覆盖情况。' },
      mainArticle('limits-premium-nav'),
    ],
  },
  {
    id: 'etf-buy',
    shortTitle: '核对购买路径',
    title: '场内成交与场外申购怎么看',
    description: '先确认自己能用的账户和渠道，再核对产品代码、价格规则与最新业务状态。',
    explanation: '境内场内 ETF 通过证券账户在交易所成交，成交条件取决于报价和订单。场外指数基金或 ETF 联接基金按产品和渠道规则办理申购赎回，确认净值、限额和到账时间各有约定。境外 ETF 涉及账户资格、资金路径和币种，核对实际条件后再判断是否适用。',
    icon: 'account',
    checklist: ['明确路径对应的账户、币种和份额代码', '区分场内报价成交和场外净值确认', '在公告及实际销售渠道核对当期业务状态和费用'],
    links: [
      { href: '/guide', label: '比较 WiseTicks 的三类购买路径', context: '逐项对照场外 QDII、场内 ETF 和境外直购的操作条件。' },
      { href: '/today/qdii-limits', label: '查看场外 QDII 申购额度', context: '按产品和份额核对采集时点与额度状态。' },
      BUY_TUTORIAL,
    ],
  },
  {
    id: 'etf-review',
    shortTitle: '复核持有计划',
    title: '写下目标、回撤边界与复核条件',
    description: '把指数选择、资金安排和能接受的波动写进自己的复核记录。',
    explanation: '当产品持仓变化或几只基金出现较多重叠时，重新检查持有目标是否仍然成立。历史回撤和恢复时间能说明过去经历过什么，未来表现仍有不确定性。定期核对产品的跟踪目标、费用和自己的资金需求，记录维持或调整的理由。',
    icon: 'review',
    checklist: ['写下一句基金在组合里承担的作用', '看一次历史回撤的跌幅和持续时间', '约定下次复核的日期、数据来源和判断条件'],
    links: [
      { href: '/etf/encyclopedia', label: '用 ETF 百科查看历史回撤', context: '了解历史压力、修复用时和数据口径。' },
      PLAN_TUTORIAL,
    ],
  },
];

export const ETF_LEARNING_PAGE = {
  ...ETF_LEARNING_META,
  seriesHref: MAIN_LEARNING_URL,
  stages: STAGES,
  course: {
    theme: 'etf',
    heroSrc: '/wiseticks/learning/etf-course-hero.webp',
    routeHeading: '你的 ETF 学习路线',
    intro: {
      heading: '基金、指数与净值',
      description: '这三个词可能同时出现在产品页上，先看清它们各自描述的是什么。',
      terms: [
        { icon: 'fund', label: 'ETF', detail: '在交易所挂牌买卖的基金，所持资产以基金文件和披露为准。' },
        { icon: 'market', label: '指数', detail: '按规则衡量一组证券表现的指标，例如纳斯达克 100 或标普 500。' },
        { icon: 'stock', label: '单位净值', detail: '基金扣除负债后的净资产，按基金份额折算得到的每份价值。' },
      ],
    },
    approach: {
      heading: '从看收益榜，到看明白产品',
      intro: '买到的是具体产品。先弄清它投资于什么，再看报价、费用和持有期间可能遇到的变化。',
      earlier: {
        title: '常见的起点',
        steps: ['看近期收益', '按名称找基金', '忽略成本和日期'],
        summary: '短期涨幅容易看见，指数覆盖、持仓重叠和购买时的真实条件需要额外核对。',
      },
      current: {
        title: '在 WiseTicks 的学习路线',
        steps: ['认识指数与资产', '比较产品和成本', '选择路径并复核'],
        summary: '从一个熟悉的指数一路找到具体的基金份额，留下能复核的产品与成本记录。',
      },
    },
    practice: {
      heading: '分清指数与 ETF',
      question: '通过券商买入一份指数 ETF，实际买到了什么？',
      fields: [
        { label: '选项一', value: '基金跟踪的指数点位' },
        { label: '选项二', value: '这只基金的一份份额' },
        { label: '选项三', value: '基金持仓中每家公司的股票各一股' },
      ],
      correctIndex: 1,
      feedback: '通过券商成交的是 ETF 份额。指数是一种度量指标，基金以自身的持仓提供相关资产暴露。',
      sourceHref: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/mutual-funds-and-exchange-traded-2',
      sourceLabel: '查看 Investor.gov 的 ETF 基础说明',
      checklistLabel: '第一课核对清单',
    },
    followUp: {
      id: 'etf-practice',
      heading: '从看懂指数到比较、购买和持有',
      description: '学完站内基础课，可以到 Wise Invest 看纳指与标普的完整系列。三篇实操教程分别讲如何比较产品、核对购买路径和写下长期持有计划。',
      action: '前往 Wise Invest 查看完整系列',
      coverSrc: '/wiseticks/learning/nasdaq-investing.webp',
      tutorials: [COMPARE_TUTORIAL, BUY_TUTORIAL, PLAN_TUTORIAL],
    },
  },
};
