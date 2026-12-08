import test from 'node:test';
import assert from 'node:assert/strict';
import { coinLiquidation, fundingDirection, fundingText, interestText } from './derivatives-model.js';

test('funding fractions are percentages, not annualized; missing and zero differ', () => {
  assert.equal(fundingText(0.0001), '+0.0100%');
  assert.equal(fundingText(-0.00007608), '-0.0076%');
  assert.equal(fundingText(0), '0.0000%');
  assert.equal(fundingText(null), '—');
  assert.equal(fundingDirection(-0.0001), '空方付给多方');
  assert.equal(fundingDirection(0.0001), '多方付给空方');
  assert.equal(interestText(null), '—');
  assert.equal(interestText(0), '0');
});

test('coin liquidation never substitutes market totals or ambiguous symbols', () => {
  const data = { as_of: '2026-12-06T00:00:00Z', periods: { '24h': { total_usd: 999, rows: [
    { symbol: 'BTC', long_usd: 2, short_usd: 3 }, { symbol: 'ETH', long_usd: 10, short_usd: 20 },
  ] } } };
  assert.equal(coinLiquidation(data, 'BTC').total_usd, 5);
  assert.equal(coinLiquidation(data, 'SOL'), null);
  data.periods['24h'].rows.push({ symbol: 'BTC', long_usd: 1, short_usd: 1 });
  assert.equal(coinLiquidation(data, 'BTC'), null);
  data.periods['24h'].rows[1].short_usd = null;
  assert.equal(coinLiquidation(data, 'ETH'), null);
});
