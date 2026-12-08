const OIC_EARNINGS = 'https://www.optionseducation.org/news/the-crush-is-real';
const OIC_GREEKS = 'https://www.optionseducation.org/advancedconcepts/volatility-the-greeks';
const OIC_VEGA = 'https://www.optionseducation.org/advancedconcepts/vega';

export const OPTIONS_PRICING_LESSONS = [
  {
    id: 'options-pricing',
    title: '股价涨了，为什么 Call 反而跌了？',
    shortTitle: '财报与隐含波动率',
    description: '把权利金拆成内在价值和外在价值，再解释为什么财报前后的股价与期权报价会分开走。',
    explanation: '这组独立的 SUN 教学报价观察同一张行权价 $105 的 Call。股价从 $104 升到 $107 后，内在价值增加 $2，外在价值却减少 $3.10，所以权利金下跌 $1.10。隐含波动率（IV）是在给定股价、行权价、剩余期限、股息和利率等输入后，从期权报价反推的模型参数，描述市场价格隐含的波动幅度。财报揭晓后，一个不确定事件已经过去，IV 可能回落，剩余期限也缩短了。要单独估计这些因素的影响，需要选定模型和基准输入。',
    icon: 'market',
    table: {
      caption: '同一张 SUN $105 Call 的财报前后对照',
      headings: ['项目', '财报前', '财报后', '变化'],
      rows: [
        ['标的股价', '$104', '$107', '+$3'],
        ['每股权利金', '$4.20', '$3.10', '−$1.10'],
        ['每股内在价值', '$0', '$2.00', '+$2.00'],
        ['每股外在价值', '$4.20', '$1.10', '−$3.10'],
      ],
      note: '虚构报价。若两次都按示例价格成交，一张合约的费用前平仓损失为 $110。观察报价时要先比较同一合约，并区分中间价与实际可成交价。',
    },
    checklist: [
      '用权利金减内在价值，分别算出财报前和财报后的外在价值。',
      '把每股变化乘 100，换算为一张示例合约的账面变化。',
      '复盘真实报价时，核对到期日、行权价、报价时间和买卖价差，再看 IV 的变化。',
    ],
    practice: {
      heading: '给这张 Call 的变动做拆账',
      question: '按表中价格买入再平仓，哪组金额能解释一张合约为什么亏 $110？',
      fields: [
        { label: 'A', value: '内在价值增加 $200，外在价值减少 $310' },
        { label: 'B', value: '内在价值增加 $300，外在价值减少 $410' },
        { label: 'C', value: '内在价值增加 $200，外在价值减少 $110' },
      ],
      correctIndex: 0,
      feedback: '财报前股价低于行权价，内在价值为零。财报后每股内在价值为 $107 − $105 = $2，外在价值为 $3.10 − $2 = $1.10。外在价值原来是 $4.20，因此一张的变化为 ($2 − $3.10) × 100 = −$110，未计费用。',
      sourceHref: OIC_EARNINGS,
      sourceLabel: '阅读 OIC 的财报波动率案例',
      checklistLabel: '财报前后的报价核对清单',
    },
    links: [
      { label: 'OIC｜隐含波动率与历史波动率', href: OIC_GREEKS, context: '区分从期权价格反推的模型参数和用过去价格变化估计的历史波动率。' },
    ],
  },
  {
    id: 'options-greeks',
    title: '用 Greeks 拆出股价、时间和波动率的影响',
    shortTitle: 'Greeks 敏感度',
    description: '从一组独立的假设敏感度出发，把股价上涨、一天流逝和 IV 下跌对每股权利金的影响分别算出来。',
    explanation: 'Delta 给出股价小幅变化时权利金的初始斜率，Gamma 描述股价移动后斜率怎样改变。沿这段股价变化把斜率修正计入，二阶项就是一半 Gamma 乘股价变化的平方。这里把 Theta 记作一天过去时的权利金变化，Vega 按 IV 变化一个百分点计。固定利率、预期股息与其他输入并相加各项，样例约跌 $0.30／股，乘数 100 时约跌 $30。',
    icon: 'review',
    interaction: 'options-greeks',
    table: {
      caption: '局部近似练习，股价 +$2、IV −10 个百分点、过 1 天',
      headings: ['敏感度', '单位与假设值', '每股贡献'],
      rows: [
        ['Delta', '股价每变 $1，权利金约变 $0.45', '+$0.90'],
        ['Gamma', '股价每涨 $1，Delta 约增加 0.04', '+$0.08'],
        ['Theta', '过 1 天，权利金约变 −$0.08', '−$0.08'],
        ['Vega', 'IV 每升 1 个百分点，权利金约变 $0.12', '−$1.20'],
        ['合计', '四项加总，按初始参数近似', '−$0.30'],
      ],
      note: '这是单独的教学假设。财报后的真实报价需要重新观察。距离到期很近、股价大幅跳动或 IV 大幅变化时，敏感度会变动，固定参数相加的误差可能较大。',
    },
    checklist: [
      '把 IV 由 40% 降至 30% 记成 −10 个百分点，再算 Vega 项。',
      '把 IV 变化调到零，比较此时股价和时间两部分的净作用。',
      '先保留每股单位再乘 100，最后区分近似价变与实际成交盈亏。',
    ],
    links: [
      { label: 'OIC｜Greeks 的单位与边界', href: OIC_GREEKS, context: '核对 Delta、Gamma、Theta、Vega 的含义和读法。' },
      { label: 'OIC｜Vega 与波动率的百分点', href: OIC_VEGA, context: '用相同单位读出 IV 从 40% 降到 30% 时应该在公式中填 −10。' },
    ],
  },
];
