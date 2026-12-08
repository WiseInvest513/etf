const OIC_CALL_SPREAD = 'https://www.optionseducation.org/strategies/all-strategies/bull-call-spread-debit-call-spread';
const OIC_PROTECTIVE_PUT = 'https://www.optionseducation.org/strategies/all-strategies/protective-put-married-put';
const OIC_COVERED_CALL = 'https://www.optionseducation.org/strategies/all-strategies/covered-call-buy-write';
const OCC_DISCLOSURE = 'https://www.theocc.com/company-information/documents-and-archives/options-disclosure-document';

export const OPTIONS_STRATEGY_LESSONS = [
  {
    id: 'options-spread',
    title: '少付 $200，为什么要交出一部分上涨收益？',
    shortTitle: '看涨价差的代价',
    description: '继续用虚构的 SUN。把单买一张 $105 Call，与买入这张 Call 同时卖出一张同到期的 $115 Call 对照。看涨价差降低开仓成本，也给到期收益加上上限。',
    explanation: '买入 $105 Call 付 $500，卖出 $115 Call 收 $200，组合开仓净支出 $300。到期股价不高于 $105 时，两张合约的内在价值都是零，组合亏 $300。股价在 $105 和 $115 之间时，组合只从低行权价那张 Call 获得内在价值，在 $108 回本。股价达到 $115 后，两张合约的内在价值之差固定为每股 $10，扣掉净权利金后，组合到期净利最多 $700。',
    icon: 'market',
    table: {
      caption: '同样看涨，两种持仓的到期净盈亏',
      headings: ['到期股价', '单买 $105 Call', '卖出 $115 Call', '两腿合计'],
      rows: [
        ['$100', '−$500', '+$200', '−$300'],
        ['$108', '−$200', '+$200', '$0'],
        ['$110', '$0', '+$200', '+$200'],
        ['$115', '+$500', '+$200', '+$700'],
        ['$125', '+$1,500', '−$800', '+$700'],
      ],
      note: '教学示例，美元计。每腿 1 张、乘数 100，两腿持有至同一到期日并按到期内在价值核算，忽略交易费用。中间一列只拆解组合中卖出腿的贡献。',
    },
    checklist: [
      '把两腿的成交价分别落到账本上，核对净支出。$300 是示例净成本，实际净价会受买卖价差和成交情况影响。',
      '检查两腿标的、到期日、合约乘数和交割物是否一致，数量是否匹配。仅一腿成交，或者合约规格不匹配，到期结果就会变。',
      '短 Call 可能提前被指派，长 Call 不会因此自动行权。到期股价接近 $115 时，盘后变化、券商行权时限与指派结果可能留下单边股票仓位。',
    ],
    practice: {
      heading: '单买 Call 什么时候追平价差？',
      question: '两种持仓都持有到期，忽略费用。在哪个到期股价，两者净利相等，并且股价再涨时单买 Call 会领先？',
      fields: [
        { label: '看涨价差回本后', value: '$110' },
        { label: '达到卖出腿行权价', value: '$115' },
        { label: '单买 Call 的净利追平上限', value: '$117' },
      ],
      correctIndex: 2,
      feedback: '价差的净利从 $115 开始固定为 $700。单买 Call 的到期盈亏是「股价减 $105，再减每股权利金 $5」乘以 100。要赚 $700，股价需到 $117。到期在 $115 时，价差仍比单买 Call 多赚 $200。',
      checklistLabel: '价差成交与到期核对清单',
    },
    links: [
      { label: 'OIC：看涨借方价差', href: OIC_CALL_SPREAD, context: '核对净支出、最大收益、盈亏平衡和短腿提前指派的条件。' },
      { label: 'OCC：标准化期权风险披露', href: OCC_DISCLOSURE, context: '查看组合期权的履约、指派通知和到期风险。' },
    ],
  },
  {
    id: 'options-portfolio',
    title: '持有同样 100 股，Put 和备兑 Call 分别改了什么？',
    shortTitle: '保护性 Put 与备兑 Call',
    description: '假设每股 $100 买入 100 股 SUN。单独持有股票、另买一张 $95 Put 付 $300、备兑卖出一张 $110 Call 收 $300，三种持仓都按各自开仓的现金收支核算。',
    explanation: '保护性 Put 的净成本是 $10,300，在期权有效期内给持有人按 $95 卖出 100 股的权利。期权到期且保护得到实现时，组合价值至少 $9,500，最大损失 $800，盈亏平衡价 $103。备兑 Call 的净成本是 $9,700，权利金只缓冲最初每股 $3 的下跌，盈亏平衡价 $97。到期股价超过 $110 时，上涨收益封顶在 $1,300。若股票跌至零，备兑组合仍亏 $9,700。',
    icon: 'fund',
    table: {
      caption: '同样 100 股，三种持仓的到期净盈亏',
      headings: ['到期股价', '单持股票', '股票 + 保护性 Put', '股票 + 备兑 Call'],
      rows: [
        ['$80', '−$2,000', '−$800', '−$1,700'],
        ['$100', '$0', '−$300', '+$300'],
        ['$125', '+$2,500', '+$2,200', '+$1,300'],
      ],
      note: '教学示例，美元计。假设均按给定价格成交且持有至期权到期，价内期权按行权或履约计算，忽略交易费用、股息和税费。',
    },
    checklist: [
      '在 $80 和 $125 两个情景各算一次。先记股票盈亏，再加 Put 的到期价值或扣掉 Call 的到期履约差额，最后记回权利金。',
      '把 Put 的保护期限与股票实际持有期限分开核对。到期后继续持股，旧合约的卖出权已经结束。',
      '备兑的 100 股用于满足交割义务。卖出部分股票、保留空头 Call，或美式期权提前被指派，都会改变组合的持仓和风险。',
    ],
    practice: {
      heading: '把下跌情景再往下推',
      question: '若股价到期跌到 $60，持有 100 股的这两种组合，保护性 Put 和备兑 Call 分别亏多少？',
      fields: [
        { label: '把收到的权利金看成亏损上限', value: 'Put 亏 $800，备兑 Call 亏 $300' },
        { label: '分别结算持股与期权', value: 'Put 亏 $800，备兑 Call 亏 $3,700' },
        { label: '只把权利金加到股票亏损上', value: 'Put 亏 $4,300，备兑 Call 亏 $3,700' },
      ],
      correctIndex: 1,
      feedback: '股票先亏 $4,000。$95 Put 的到期价值是 ($95 − $60) × 100 = $3,500，再减已付 $300，合计亏 $800。$110 Call 到期没有内在价值，备兑一方只有先前收到的 $300 来抵股票亏损，合计亏 $3,700。',
      checklistLabel: '持股组合风险核对清单',
    },
    links: [
      { label: 'OIC：保护性 Put', href: OIC_PROTECTIVE_PUT, context: '核对保护下限、净成本与到期盈亏平衡。' },
      { label: 'OIC：备兑 Call', href: OIC_COVERED_CALL, context: '核对权利金缓冲、上涨封顶和交割义务。' },
    ],
  },
];
