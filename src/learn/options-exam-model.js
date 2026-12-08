import { calculateLongOptionPayoff, STANDARD_STOCK_OPTION_SHARES } from './options-payoff-model.js';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatOptionDollars = cents => dollars.format(cents / 100);

function expiration(days, quotes) {
  return {
    id: String(days),
    label: `${days} 天后到期`,
    contracts: quotes.map(([kind, strikeCents, bidCents, askCents, lastCents]) => ({
      id: `${days}-${kind}-${strikeCents}`, kind, strikeCents, bidCents, askCents, lastCents,
    })),
  };
}

export const OPTIONS_EXAM = {
  id: 'options-exam',
  heading: '模拟期权链与结课练习',
  shortTitle: '结课练习',
  description: '从一张模拟期权链选合约，算开仓成本与到期盈亏，再判断行权或平仓会怎样改变账户。每个情景答完后统一查看解析。',
  cases: [
    {
      id: 'protect',
      label: '财报前保护持仓',
      heading: '下周有财报，给手里的 100 股加一层保护',
      situation: '你持有 100 股示例 A，财报将在 10 天后公布。你想买一张合约，保留以每股 $50 卖出这 100 股的权利，并选能够覆盖财报的最近到期日。',
      symbol: '示例 A',
      stockCents: 5200,
      expiryStockCents: 4800,
      expirations: [
        expiration(7, [
          ['call', 4800, 425, 455, 440], ['put', 4800, 30, 50, 45],
          ['call', 5000, 260, 285, 275], ['put', 5000, 65, 90, 75],
          ['call', 5200, 125, 145, 130], ['put', 5200, 115, 140, 125],
        ]),
        expiration(21, [
          ['call', 4800, 530, 560, 545], ['put', 4800, 125, 160, 145],
          ['call', 5000, 425, 460, 440], ['put', 5000, 220, 250, 240],
          ['call', 5200, 260, 290, 275], ['put', 5200, 260, 295, 280],
        ]),
      ],
      targetId: '21-put-5000',
      contractReason: 'Put 给你按行权价卖出股票的权利。7 天期在财报公布前已到期，21 天期才覆盖这次财报。',
      decision: '到期日收盘前，股价在 $48 附近。你仍想保留这 100 股，同时想把期权价值换成现金。期权还可以提交平仓委托，此时该怎么处理？',
      choices: [
        { id: 'exercise', label: '申请行权，行权后仍可保留原有 100 股。' },
        { id: 'close', label: '尝试卖出平仓，确认成交。若未成交，及时核对券商的到期指令。' },
        { id: 'wait', label: '等期权到期，价内合约会自动变现金，持股数量不受影响。' },
      ],
      correctDecision: 'close',
      decisionReason: '卖出平仓成交后，账户收取实际成交所得，原持有的 100 股仍在。行使这张实物交割 Put 会按 $50 卖出 100 股。未成交时头寸还在，需在券商截止前确认价内期权的行权或放弃行权安排。',
    },
    {
      id: 'receive',
      label: '到期接收股票',
      heading: '想保留买入权利，到期如何把合约换成股票？',
      situation: '你目前没有持有示例 B，想等 12 天后的产品发布会再决定是否买股。你想先买一张能以每股 $54 买入 100 股的合约，并选能够覆盖发布会的最近到期日。',
      symbol: '示例 B',
      stockCents: 5400,
      expiryStockCents: 5800,
      expirations: [
        expiration(7, [
          ['call', 5200, 260, 290, 280], ['put', 5200, 65, 90, 80],
          ['call', 5400, 125, 155, 140], ['put', 5400, 130, 155, 145],
          ['call', 5600, 55, 75, 60], ['put', 5600, 255, 280, 270],
        ]),
        expiration(21, [
          ['call', 5200, 405, 440, 425], ['put', 5200, 200, 235, 215],
          ['call', 5400, 280, 310, 300], ['put', 5400, 275, 310, 295],
          ['call', 5600, 190, 220, 205], ['put', 5600, 385, 420, 400],
        ]),
      ],
      targetId: '21-call-5400',
      contractReason: 'Call 给你按行权价买入股票的权利。7 天期在发布会前已到期，21 天期才覆盖这次发布会。',
      decision: '到期日股价在 $58 附近，你已决定通过这张合约接收 100 股。券商确认这是实物交割的美式期权，你的购买力也足够，仍在行权指令截止前。该怎么处理？',
      choices: [
        { id: 'close', label: '卖出期权平仓，股票会自动转入账户。' },
        { id: 'wait', label: '无需核对券商安排，已付权利金就等于买股款。' },
        { id: 'exercise', label: '按券商流程提交并确认行权指令，另备行权所需股票款。' },
      ],
      correctDecision: 'exercise',
      decisionReason: '按 $54 行权接收 100 股，另付 $5,400 股票款。原权利金仍计入这笔交易的成本。行权后账户持有股票，随后股价变动会继续影响持仓。',
    },
  ],
};

export function parseExamAmount(input) {
  if (!/^[+-]?(?:\d{1,7}(?:\.\d{0,2})?|\.\d{1,2})$/.test(input.trim())) return null;
  return Math.round(Number(input) * 100);
}

export function findExamContract(scenario, contractId) {
  for (const { label, contracts } of scenario.expirations) {
    const contract = contracts.find(option => option.id === contractId);
    if (contract) return { ...contract, expirationLabel: label };
  }
  return null;
}

export function gradeOptionsExam(scenario, contract, answers) {
  const multiplier = STANDARD_STOCK_OPTION_SHARES;
  const payoff = calculateLongOptionPayoff(contract.kind, contract.strikeCents, contract.askCents, scenario.expiryStockCents);
  return {
    contractCorrect: contract.id === scenario.targetId,
    costCorrect: parseExamAmount(answers.cost) === payoff.paid,
    pnlCorrect: parseExamAmount(answers.pnl) === payoff.pnl,
    breakEvenCorrect: parseExamAmount(answers.breakEven) === payoff.breakEven,
    decisionCorrect: answers.decision === scenario.correctDecision,
    payoff,
    intrinsicPerShare: payoff.value / multiplier,
  };
}
