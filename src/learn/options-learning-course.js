import { OPTIONS_LEARNING_META } from './learning-route-meta.js';
import { OPTIONS_PRICING_LESSONS } from './options-pricing-lessons.js';
import { OPTIONS_STRATEGY_LESSONS } from './options-strategy-lessons.js';
import { OPTIONS_EXAM } from './options-exam-model.js';

const INVESTOR_BULLETIN = 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins-63';
const OCC_DISCLOSURE = 'https://www.theocc.com/company-information/documents-and-archives/options-disclosure-document';
const OIC_PRICING = 'https://www.optionseducation.org/optionsoverview/options-pricing';
const OIC_EXERCISE = 'https://www.optionseducation.org/referencelibrary/faq/options-exercise';
const OIC_ASSIGNMENT = 'https://www.optionseducation.org/referencelibrary/faq/options-assignment';
const FIDELITY_CHAIN = 'https://www.fidelity.com/products/atbt/help/ActiveTraderTools_Option_Chain_Help.html';
const OIC_LIFE_CYCLE = 'https://www.optionseducation.org/news/understanding-the-life-cycle-of-an-option-trade';
const CBOE_COMPARISON = 'https://www.cboe.com/tradable-products/product-comparison';
const STOCK_ORDER_BASICS = 'https://www.wise-invest.org/articles/us-stocks/first-order';
const OPTIONS_36 = 'https://www.tup.tsinghua.edu.cn/bookscenter/book_07853101.html';
const VOLATILITY_BOOK = 'https://www.mheducation.com/highered/mhp/product/option-volatility-pricing-advanced-trading-strategies-techniques-2nd-edition.html';

export const OPTIONS_LEARNING_COURSE = {
  ...OPTIONS_LEARNING_META,
  seriesHref: OCC_DISCLOSURE,
  stages: [
    {
      id: 'options-start',
      title: '美股期权是什么？先分清 Call 和 Put',
      shortTitle: '合约的五个字段',
      description: '买股票会立刻持有股份。买入期权是先付一笔权利金，获得有期限的权利。买入 Call（看涨期权）有权按行权价买入标的，买入 Put（看跌期权）有权按行权价卖出标的。',
      explanation: '用虚构股票 SUN 做例子。当前股价 $100，这张 Call 的行权价是 $105，还有 30 天到期。若按每股 $5 买入一张，先付 $500 权利金，获得以每股 $105 买入 100 股 SUN 的权利。若行权，另付 $10,500 股票款。美股标准股票期权通常一张对应 100 股，拆股、并购等公司行动后要重新核对乘数和交割品。',
      icon: 'stock',
      checklist: [
        '找出 SUN 合约的标的、类型、到期日、行权价和交割数量。',
        '改动到期日或行权价时，确认它已经是另一份合约。',
        '分别写出买入合约的权利金，以及日后行权所需的股票款。',
      ],
      links: [
        { label: 'SEC 投资者公告：期权入门', href: INVESTOR_BULLETIN, context: '看一行完整期权报价，理解到期日、行权价与每股权利金。' },
      ],
    },
    {
      id: 'options-follow-along',
      title: '期权链怎么看？跟做一笔模拟交易',
      shortTitle: '怎么看期权链',
      description: '期权链列出同一个标的可选的 Call 和 Put。先核对标的和到期日，再找行权价和合约类型，最后看同一行的买价（Bid）、卖价（Ask）和最近成交（Last）。',
      explanation: '在虚构的 SUN 期权链上，选 30 天后到期的一栏，找到行权价 $105 的 Call。买价 $4.70、卖价 $5.00，两者相差每股 $0.30。假设一张合约按卖价买入，又立即按买价卖出，支出 $500、收回 $470，未计费用就亏 $30。',
      icon: 'order',
      table: {
        caption: '模拟期权链上的一行报价，SUN $105 Call，30 天后到期',
        headings: ['看到的字段', '每股报价', '这个数字怎么读'],
        rows: [
          ['买价（Bid）', '$4.70', '市场买方当前的最高报价，卖出时用来判断可能成交的价格'],
          ['卖价（Ask）', '$5.00', '市场卖方当前的最低报价，买入时用来估算可能的成本'],
          ['最近成交（Last）', '$4.85', '上一笔实际成交价，可能早于当前买卖报价'],
        ],
        note: '教学报价假设一张对应 100 股，买卖时均按显示价格成交。真实报价和可成交数量会变化，实际成交以券商回报为准。',
      },
      checklist: [
        '按标的、到期日、行权价和类型定位到同一张合约。',
        '分别用买价、卖价换算整张合约金额，算出假设的买卖价差成本。',
        '下单前看当前买卖报价。成交后核对实际成交价和张数。',
      ],
      links: [
        { label: '打开模拟期权链选合约', href: '#options-exam', context: '在模拟报价里切换到期日，选出符合情景的合约。' },
        { label: 'Fidelity：券商期权链字段与报价', href: FIDELITY_CHAIN, context: '对照实际券商界面认识到期日、行权价、报价与订单。' },
        { label: 'OIC：从开仓到期权结算', href: OIC_LIFE_CYCLE, context: '理解平仓、到期、行权和指派属于期权交易的哪些环节。' },
        { label: 'Cboe：SPY ETF 与 SPX 指数期权规格', href: CBOE_COMPARISON, context: '用实际产品区分 ETF 份额交割与现金结算。' },
      ],
    },
    {
      id: 'options-payoff',
      title: '期权盈亏怎么算？先算到期价值',
      shortTitle: '期权盈亏与回本价',
      description: '按每股 $5 买入上一课的 SUN $105 Call。到期股价 $104 是价外（OTM），$105 是平值（ATM），这两个价位的到期价值都为零，净亏 $500。涨到 $108 已是价内（ITM），每张到期值 $300，扣掉权利金仍亏 $200。涨到 $110 时仍是价内，此时才刚好回本。',
      explanation: '买入一张期权的到期净盈亏 =（每股到期价值 − 每股权利金）× 合约乘数。Call 的价内是股价高于行权价，Put 刚好相反，股价低于行权价才价内。若换成同样行权价和权利金的 Put，到期股价 $95 时，每张到期值 $1,000，净赚 $500，回本价 $100。以上每张按 100 股计算，忽略费用。',
      icon: 'market',
      interaction: 'options-payoff',
      table: {
        caption: '买入期权的到期盈亏公式',
        headings: ['买入方向', '每股到期价值', '到期回本股价'],
        rows: [
          ['Call（看涨期权）', '到期股价 − 行权价，最低为零', '行权价 + 每股权利金'],
          ['Put（看跌期权）', '行权价 − 到期股价，最低为零', '行权价 − 每股权利金'],
        ],
        note: '期权到期前卖出平仓时，把实际卖出价减去实际买入价，再乘合约乘数并扣除费用。剩余时间和隐含波动率也会影响平仓报价。',
      },
      checklist: [
        '把到期股价依次改成 $104、$105、$108、$110，核对价内外状态、到期价值与净盈亏。',
        '保留 $105 行权价，把到期股价改为 $95，比较 Call 和 Put 每张的内在价值。',
        '练习 WAVE 的虚构合约。行权价 $85、到期股价 $92，分别算出 Call 和 Put 的内在价值，再在演示里核对。此题只比较内在价值。',
      ],
      links: [
        { label: 'OIC：买入看涨期权的到期盈亏', href: 'https://www.optionseducation.org/strategies/all-strategies/long-call', context: '核对 Call 买方到期收益图、最大损失和盈亏平衡价。' },
        { label: 'OIC：买入看跌期权的到期盈亏', href: 'https://www.optionseducation.org/strategies/all-strategies/long-put', context: '核对 Put 买方的到期盈亏平衡价与标的下跌时的收益。' },
        { label: 'OIC：报价为什么会变', href: OIC_PRICING, context: '了解持有期间权利金还受到时间、波动率、股息和利率等因素影响。' },
      ],
    },
    {
      id: 'options-orders',
      title: '权利金报价 $5，为什么要付 $500？',
      shortTitle: '权利金与平仓',
      description: '每股报价乘以乘数和张数，才是权利金总额。买入、卖出平仓与行权各有现金流。',
      explanation: '以每股 $5 买入一张 SUN Call 要付 $500，若以每股 $7 卖出平仓，收回 $700，忽略费用时盈利 $200。若选择行权接收 100 股，则另外按 $105 的行权价支付 $10,500，原来的 $500 仍计入总成本。平仓要找到相同系列的合约，再核对实际成交。委托未成交时，原头寸仍在。',
      icon: 'order',
      checklist: [
        '用 PINE 的两张 Call 算出开仓支出和平仓收入。',
        '设想两张都行权，单独计算按 $90 买入 200 股的股票款。',
        '用成交单核对合约系列、实际成交张数、价格和手续费。',
      ],
      practice: {
        heading: '给 PINE 的一笔期权交易做账',
        question: '假设以每股 $3.60 买入两张行权价 $90 的 PINE Call，再以每股 $5.10 全部卖出平仓。乘数 100，未计费时净利润是多少？',
        fields: [
          { label: '买入成本', value: '$720' },
          { label: '净利润', value: '$300' },
          { label: '平仓收入', value: '$1,020' },
        ],
        correctIndex: 1,
        feedback: '开仓付 $3.60 × 100 × 2 = $720，平仓收 $5.10 × 100 × 2 = $1,020，两者相差 $300。若另设两张均行权的情景，股票款为 $90 × 200 = $18,000，需另行支付。',
        checklistLabel: '平仓账本核对清单',
      },
      links: [
        { label: '复习 Wise Invest 的股票报价与订单状态', href: STOCK_ORDER_BASICS, context: '先用普通股票案例补齐市价、限价、撤单与成交状态，再回到这一课读期权订单。' },
      ],
    },
    {
      id: 'options-settlement',
      title: '期权到期怎么办？平仓、行权与指派',
      shortTitle: '权利、义务与指派',
      description: '买方有行权权利，卖方被指派时有履约义务。合约规格决定账户交付证券还是现金。',
      explanation: 'SUN 到期股价若为 $108，$105 Call 虽然净亏 $200，但仍价内。若该仓位未平，合约可能按适用规则自动行权。行权后要再付 $10,500 并接收 100 股，股票持仓会继续随股价变动。行权条件看合约规格，具体处理、指令截止和资金要求需向券商核对。',
      icon: 'fund',
      table: {
        caption: '到期前按顺序核对三件事',
        headings: ['先核对什么', '回到账户确认什么'],
        rows: [
          ['1. 平仓成交了吗？', '平仓单提交后查看成交回报和剩余张数。未成交的部分仍有到期风险。'],
          ['2. 到期会如何处理？', '核对自动行权规则、券商受理行权或放弃行权的截止时间，以及资金不足时的处理。'],
          ['3. 交割后持有什么？', '实物交割中，Call 买方行权后按行权价买入股票；Put 买方行权后按行权价卖出股票。卖方被指派就履行对应义务。'],
        ],
        note: '股票与 ETF 期权通常交割股票或份额，SPX 等指数期权按规格现金结算。美式期权也可能提前行权或指派。无保护卖出 Call 的亏损理论上无上限，卖出 Put 的损失可能远超过收到的权利金。',
      },
      checklist: [
        '说清卖出开仓和卖出平仓分别怎样改变持仓数量。',
        '用 STAR 情景分别核对需要交割的股数、交割现金与经济损失。',
        '查清合约的行权规则、交割类型，以及券商的指令截止时间和资金要求。',
      ],
      practice: {
        heading: '两张 STAR Put 的指派成本',
        question: '假设卖出开仓两张 STAR Put，行权价 $45、每股收 $1.80、乘数 100。到期股价 $30，两张均被指派。需要支付多少交割价款？',
        fields: [
          { label: '已收权利金', value: '$360' },
          { label: '当时的标的市值', value: '$6,000' },
          { label: '交割价款', value: '$9,000' },
        ],
        correctIndex: 2,
        feedback: '按 $45 买入 200 股要付 $9,000。此时股票值 $6,000，先前还收到 $360 权利金，未计费用的经济损失为 $9,000 − $6,000 − $360 = $2,640。',
        checklistLabel: '行权与交割核对清单',
      },
      links: [
        { label: 'OIC：行权规则与账户要求', href: OIC_EXERCISE, context: '阅读行权与卖出平仓的区别，以及应向券商确认的时限。' },
        { label: 'OIC：卖方指派与交割', href: OIC_ASSIGNMENT, context: '核对卖方义务、提前指派和到期处理。' },
        { label: 'Cboe：比较 SPY 与 SPX 的结算方式', href: CBOE_COMPARISON, context: '从实际产品规格区分 ETF 份额交割与指数期权的现金交割。' },
      ],
    },
    ...OPTIONS_PRICING_LESSONS,
    ...OPTIONS_STRATEGY_LESSONS,
  ],
  course: {
    theme: 'options',
    heroArt: 'book',
    routeHeading: '认识一张期权',
    publication: { publisher: 'WiseTicks 学习中心' },
    exam: { ...OPTIONS_EXAM, afterStageId: 'options-settlement' },
    advanced: { fromStageId: 'options-pricing', heading: '进阶选学' },
    quickLinks: [
      { href: '#options-follow-along', label: '怎么看期权链' },
      { href: '#options-payoff', label: '试算期权盈亏' },
      { href: '#options-exam', label: '基础结课练习' },
      { href: '#options-pricing', label: '拆解财报后报价' },
      { href: '#options-spread', label: '比较价差与组合' },
    ],
    intro: {
      heading: '一行期权报价要读出三件事',
      description: '先确认买方拥有什么权利，再找行权条件，最后把报价换算成整张合约金额。',
      terms: [
        { icon: 'stock', label: 'Call 与 Put', detail: 'Call 买方拥有买入权利，Put 买方拥有卖出权利。卖方收到指派时按合约履约。' },
        { icon: 'market', label: '行权价与到期日', detail: '行权价是执行合约时使用的价格，到期日决定权利何时终止。' },
        { icon: 'funding', label: '权利金与乘数', detail: '以每股 $5 成交、乘数为 100 的一张合约为例，权利金共 $500。' },
      ],
    },
    approach: {
      heading: '用同一张示例合约练两遍',
      intro: '先把合约和到期现金流算对，再回到到期前，读懂报价变化与交割风险。',
      earlier: {
        title: '第一遍：读条款、算到期盈亏',
        steps: ['读标的和到期日', '算一张的权利金', '算到期回本价'],
        summary: '用 SUN 的 $105 行权价、每股 $5 权利金和每张 100 股的乘数，算清到期股价 $108 时为什么亏 $200（忽略费用）。',
      },
      current: {
        title: '第二遍：核对未到期头寸',
        steps: ['看剩余时间和 IV', '核对行权与交割', '确认平仓成交'],
        summary: '财报后即使股价小幅上涨，隐含波动率回落也可能让 Call 报价下跌。到期前按可成交的权利金估算平仓结果，再核对账户是否还有头寸。',
      },
    },
    practice: {
      heading: '读出 MOON 合约的两笔现金',
      question: '假设买入两张 45 天后到期、行权价 $65 的 MOON Call，每股权利金 $2.40，乘数 100。未计费用，买入合约先付多少？',
      fields: [
        { label: '一张合约权利金', value: '$240' },
        { label: '两张合约权利金', value: '$480' },
        { label: '行权所需股票款', value: '$13,000' },
      ],
      correctIndex: 1,
      feedback: '两张合计对应 200 股，先付 $2.40 × 200 = $480。若日后两张都行权，再按 $65 买入 200 股，支付 $13,000 股票款。',
      sourceHref: INVESTOR_BULLETIN,
      sourceLabel: '查看 SEC 的期权报价示例',
      checklistLabel: '期权链核对清单',
    },
    followUp: {
      id: 'options-practice',
      heading: '继续读定价与风险',
      description: '先用书里的定价框架复盘本页案例，再用 OCC 风险披露核对行权、保证金和交割条件。课程里的公司、价格和期限均为教学假设。',
      action: '查看 OCC 期权风险披露',
      tutorials: [
        { icon: 'stock', topic: '《期权36课》', href: OPTIONS_36, context: '从内在价值和时间价值读到 Greeks、隐含波动率与财报事件。' },
        { icon: 'market', topic: '《期权波动率与定价》', href: VOLATILITY_BOOK, context: '深入读波动率、动态对冲和头寸管理。' },
        { icon: 'order', topic: '补读股票报价与订单基础', href: STOCK_ORDER_BASICS, context: '到 Wise Invest 用普通股票模拟订单复习限价、成交和撤单。' },
      ],
    },
  },
};
