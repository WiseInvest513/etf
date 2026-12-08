import { readNumber } from './tool-models.js';

const MONTHS_PER_YEAR = 12;
const MAX_YEARS = 60;

function reachesTarget(balance, target) {
  // Allow for floating-point error around an exact match, well below one cent.
  return balance >= target * (1 - 8 * Number.EPSILON);
}

// Constant effective annual return, with fixed deposits at each month end.
export function calculateDca(values) {
  const initialPrincipal = readNumber(values.initialPrincipal, 0, 1e9);
  const monthlyContribution = readNumber(values.monthlyContribution, 0, 1e8);
  const years = readNumber(values.years, 1, MAX_YEARS);
  if (!Number.isInteger(years)) throw new RangeError('定投年数请填 1–60 的整数。');
  const annualReturn = readNumber(values.annualReturn, -99, 100) / 100;
  const target = readNumber(values.target, 0.01, 1e10);
  const months = years * MONTHS_PER_YEAR;
  const monthlyLogGrowth = Math.log1p(annualReturn) / MONTHS_PER_YEAR;
  const monthlyReturn = Math.expm1(monthlyLogGrowth);
  const initialGrowth = month => initialPrincipal * Math.exp(monthlyLogGrowth * month);
  const depositGrowth = month => monthlyReturn
    ? Math.expm1(monthlyLogGrowth * month) / monthlyReturn
    : month;
  const balanceAt = month => initialGrowth(month) + monthlyContribution * depositGrowth(month);
  const investedAt = month => initialPrincipal + monthlyContribution * month;

  const points = Array.from({ length: years + 1 }, (_, year) => {
    const month = year * MONTHS_PER_YEAR;
    return { year, balance: balanceAt(month), invested: investedAt(month) };
  });
  const { balance: endBalance, invested } = points[years];

  const principalAtEnd = initialGrowth(months);
  const depositFactor = depositGrowth(months);
  const lowerCents = Math.max(0, Math.floor((target - principalAtEnd) / depositFactor * 100));
  const meetsGoal = reachesTarget(principalAtEnd + lowerCents / 100 * depositFactor, target);
  const targetContribution = (lowerCents + (meetsGoal ? 0 : 1)) / 100;

  let targetMonths = null;
  for (let month = 0; month <= MAX_YEARS * MONTHS_PER_YEAR; month++) {
    if (reachesTarget(balanceAt(month), target)) {
      targetMonths = month;
      break;
    }
  }

  return {
    months,
    endBalance,
    invested,
    gain: endBalance - invested,
    targetContribution,
    targetPlanInvested: initialPrincipal + targetContribution * months,
    targetMonths,
    investedAtGoal: targetMonths === null ? null : investedAt(targetMonths),
    points,
  };
}
