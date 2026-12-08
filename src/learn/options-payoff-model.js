export const STANDARD_STOCK_OPTION_SHARES = 100;

export function calculateLongOptionPayoff(kind, strike, premium, stock) {
  const intrinsic = Math.max(kind === 'call' ? stock - strike : strike - stock, 0);
  const value = intrinsic * STANDARD_STOCK_OPTION_SHARES;
  const paid = premium * STANDARD_STOCK_OPTION_SHARES;
  const breakEven = kind === 'call' ? strike + premium : strike - premium;
  return { value, paid, pnl: value - paid, breakEven };
}
