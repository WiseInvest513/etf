// Pure, temporary scenario calculations. No persistence, requests or user records.
export function readNumber(value, min = 0, max = 1e9) {
  if ((typeof value === 'string' && !value.trim()) || value === null || value === undefined || typeof value === 'boolean') throw new RangeError('请填写完整的计算参数。');
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new RangeError('请按标注范围填写有效数字。');
  return number;
}

export function entryCosts(v) {
  const amount = readNumber(v.amount, 1, 1e8);
  const subscribe = readNumber(v.subscribe, 0, 50) / 100;
  const premium = readNumber(v.premium, -90, 100) / 100;
  const commission = Math.max(amount * readNumber(v.commission, 0, 10) / 100, readNumber(v.minimum, 0, 1e5));
  if (commission >= amount) throw new RangeError('交易佣金需小于买入预算。');
  const fundExposure = amount / (1 + subscribe);
  const etfExposure = (amount - commission) / (1 + premium);
  return { amount, commission, fundExposure, etfExposure, fundCost: amount - fundExposure, etfCost: amount - etfExposure, premiumCost: amount - commission - etfExposure, difference: etfExposure - fundExposure };
}

export function feeComparison(v) {
  const amount = readNumber(v.amount, 1, 1e8), years = readNumber(v.years, 1, 30);
  if (!Number.isInteger(years)) throw new RangeError('比较年数请填 1–30 的整数。');
  const growth = readNumber(v.growth, -95, 100) / 100;
  const rates = [readNumber(v.feeA, 0, 10), readNumber(v.feeB, 0, 10)];
  const scenarios = rates.map(rate => {
    let balance = amount, paid = 0;
    const points = [balance];
    for (let year = 1; year <= years; year++) {
      const beforeFee = balance * (1 + growth), fee = beforeFee * rate / 100;
      balance = beforeFee - fee; paid += fee; points.push(balance);
    }
    return { rate, balance, paid, points };
  });
  return { amount, years, scenarios, difference: scenarios[0].balance - scenarios[1].balance };
}

export function stockCosts(v) {
  const price = readNumber(v.price, 0.01, 1e6), shares = readNumber(v.shares, 1, 1e6);
  if (!Number.isInteger(shares)) throw new RangeError('此工具按整股测算，股数请填写整数。');
  const amount = price * shares;
  const scenarios = ['A', 'B'].map(key => {
    const commission = Math.max(shares * readNumber(v[`rate${key}`], 0, 10), readNumber(v[`minimum${key}`], 0, 1000));
    const other = readNumber(v[`other${key}`], 0, 1000);
    const oneWay = commission + other, roundTrip = oneWay * 2;
    return { key, commission, other, oneWay, roundTrip, effective: roundTrip / amount * 100, breakEven: price + roundTrip / shares };
  });
  return { amount, scenarios, difference: scenarios[0].roundTrip - scenarios[1].roundTrip };
}

export function fxImpact(v) {
  const amount = readNumber(v.amount, 1, 1e8), start = readNumber(v.start, 0.01, 1000), end = readNumber(v.end, 0.01, 1000);
  const asset = readNumber(v.growth, -100, 1000) / 100, fx = end / start - 1;
  const initial = amount * start, assetContribution = initial * asset, fxContribution = initial * fx, interaction = initial * asset * fx;
  return { initial, final: amount * (1 + asset) * end, asset: asset * 100, fx: fx * 100, total: ((1 + asset) * (1 + fx) - 1) * 100, assetContribution, fxContribution, interaction, fxTotal: fxContribution + interaction };
}

export function cryptoCosts(v) {
  const amount = readNumber(v.amount, 0.01, 1e8), feeRate = readNumber(v.fee, 0, 20) / 100, slippage = readNumber(v.slippage, 0, 50) / 100;
  const transfer = readNumber(v.transfer, 0, 1e6), fee = amount * feeRate;
  const execution = (amount - fee) / (1 + slippage), slipCost = amount - fee - execution, net = execution - transfer;
  if (net <= 0) throw new RangeError('兑换与提币成本已覆盖预算，请调整金额或费率。');
  const cost = amount - net;
  return { amount, fee, transfer, slipCost, net, cost, effective: cost / amount * 100 };
}

export function yieldConversion(v) {
  const amount = readNumber(v.amount, 1, 1e8), rate = readNumber(v.rate, 0, 100) / 100, periods = readNumber(v.periods, 1, 365);
  if (![1, 12, 365].includes(periods)) throw new RangeError('请选择有效的复利频次。');
  if (!['apr', 'apy'].includes(v.mode)) throw new RangeError('请选择 APR 或 APY。');
  const apr = v.mode === 'apr' ? rate : periods * ((1 + rate) ** (1 / periods) - 1);
  const apy = v.mode === 'apr' ? (1 + rate / periods) ** periods - 1 : rate;
  return { apr: apr * 100, apy: apy * 100, simple: amount * apr, compound: amount * apy, extra: amount * (apy - apr) };
}
