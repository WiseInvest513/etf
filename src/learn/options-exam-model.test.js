import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTIONS_EXAM, findExamContract, gradeOptionsExam, parseExamAmount } from './options-exam-model.js';

test('the two target contracts have independently solved quote, expiry and settlement outcomes', () => {
  const [protection, delivery] = OPTIONS_EXAM.cases;
  const cases = [
    [protection, { cost: '250', pnl: '-50', breakEven: '47.50', decision: 'close' }, 20000],
    [delivery, { cost: '310', pnl: '+90', breakEven: '57.1', decision: 'exercise' }, 40000],
  ];
  for (const [scenario, answers, expiryValue] of cases) {
    const contract = findExamContract(scenario, scenario.targetId);
    const { payoff, intrinsicPerShare, ...checked } = gradeOptionsExam(scenario, contract, answers);
    assert.equal(payoff.value, expiryValue);
    assert.equal(intrinsicPerShare, expiryValue / 100);
    assert.deepEqual(Object.values(checked), [true, true, true, true, true]);
  }
});

test('the selected quote determines the math and the exercise goal determines the decision', () => {
  const [protection] = OPTIONS_EXAM.cases;
  const wrongExpiry = findExamContract(protection, '7-put-5000');
  assert.equal(wrongExpiry.askCents, 90);
  const result = gradeOptionsExam(protection, wrongExpiry, { cost: '90', pnl: '110', breakEven: '49.10', decision: 'exercise' });
  assert.equal(result.contractCorrect, false);
  assert.equal(result.costCorrect, true);
  assert.equal(result.pnlCorrect, true);
  assert.equal(result.breakEvenCorrect, true);
  assert.equal(result.decisionCorrect, false);
});

test('exam amounts accept signs, decimals and explicit zero and reject empty or malformed inputs', () => {
  assert.equal(parseExamAmount('0'), 0);
  assert.equal(parseExamAmount(' -0.50 '), -50);
  assert.equal(parseExamAmount('.5'), 50);
  for (const input of ['', '$5', '4.001', '10e2', '-', 'NaN']) assert.equal(parseExamAmount(input), null);
});
