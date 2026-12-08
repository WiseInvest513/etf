import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDca } from './dca-calculator.js';

const example = {
  initialPrincipal: '40000',
  monthlyContribution: '4000',
  years: '20',
  annualReturn: '0',
  target: '1000000',
};

test('zero return gives the contributed amount and the exact goal month', () => {
  const result = calculateDca(example);
  assert.equal(result.months, 240);
  assert.equal(result.endBalance, 1_000_000);
  assert.equal(result.invested, 1_000_000);
  assert.equal(result.gain, 0);
  assert.equal(result.targetContribution, 4000);
  assert.equal(result.targetPlanInvested, 1_000_000);
  assert.equal(result.targetMonths, 240);
  assert.equal(result.investedAtGoal, 1_000_000);
  assert.equal(result.points.length, 21);
  assert.deepEqual(result.points[0], { year: 0, balance: 40_000, invested: 40_000 });
  assert.deepEqual(result.points[20], { year: 20, balance: 1_000_000, invested: 1_000_000 });
});

test('uses effective annual return and compounds month-end deposits', () => {
  const initialPrincipal = 5000;
  const monthlyContribution = 700;
  const monthlyMultiplier = 1.08 ** (1 / 12);
  let expected = initialPrincipal;
  for (let month = 0; month < 24; month++) expected = expected * monthlyMultiplier + monthlyContribution;
  const result = calculateDca({ ...example, initialPrincipal, monthlyContribution, years: '2', annualReturn: '8' });
  assert.ok(Math.abs(result.endBalance - expected) < 1e-9);
  assert.equal(result.invested, 21_800);
  assert.ok(result.gain > 0);
});

test('rounds the required monthly deposit up to the smallest sufficient cent', () => {
  const values = { ...example, initialPrincipal: '0', years: '1', annualReturn: '7', target: '1000' };
  const { targetContribution } = calculateDca(values);
  assert.equal(targetContribution, 80.78);
  assert.ok(calculateDca({ ...values, monthlyContribution: targetContribution }).endBalance >= 1000);
  assert.ok(calculateDca({ ...values, monthlyContribution: targetContribution - 0.01 }).endBalance < 1000);
});

test('supports negative return and goals not reachable within 60 years', () => {
  const result = calculateDca({ ...example, annualReturn: '-20', monthlyContribution: '0' });
  assert.ok(Math.abs(result.endBalance - 40_000 * 0.8 ** 20) < 1e-9);
  assert.ok(result.gain < 0);
  assert.equal(result.targetMonths, null);
  assert.equal(result.investedAtGoal, null);
});

test('distinguishes a goal reached now from a required deposit after a loss', () => {
  const result = calculateDca({ ...example, target: '40000', annualReturn: '-20', monthlyContribution: '0' });
  assert.equal(result.targetMonths, 0);
  assert.equal(result.investedAtGoal, 40_000);
  assert.ok(result.targetContribution > 0);
  assert.equal(calculateDca({ ...example, target: '40000', annualReturn: '8' }).targetContribution, 0);
});

test('validates blank, negative, non-finite and out-of-range inputs', () => {
  for (const invalid of [
    { initialPrincipal: '' },
    { monthlyContribution: '-1' },
    { years: '2.5' },
    { years: '61' },
    { annualReturn: 'Infinity' },
    { annualReturn: '-100' },
    { target: '0' },
    { target: '0.001' },
  ]) {
    assert.throws(() => calculateDca({ ...example, ...invalid }), RangeError);
  }
});
