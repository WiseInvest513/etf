import test from 'node:test';
import assert from 'node:assert/strict';
import { historyModel, HALVINGS, dayTime, lineSegments } from './btc-history-model.js';
const day = 86400000;
function rows(end = '2026-11-24') {
  const start = dayTime('2012-01-01'), genesis = dayTime('2009-01-03');
  return Array.from({ length: Math.round((dayTime(end) - start) / day) + 1 }, (_, i) => {
    const t = start + i * day;
    return [new Date(t).toISOString().slice(0, 10), 10 ** (-5 + 3 * Math.log10((t - genesis) / day))];
  });
}
test('known power-law observations recover the regression; incomplete history is rejected', () => {
  const model = historyModel(rows());
  assert.ok(Math.abs(model.slope - 3) < 1e-9);
  assert.ok(Math.abs(model.intercept + 5) < 1e-9);
  assert.ok(model.sigma < 1e-9);
  assert.equal(historyModel([]), null);
  assert.equal(historyModel([...rows().slice(0, 1100)].reverse()), null);
});
test('cycle normalization uses each actual halving day, ends before the next and never projects', () => {
  const model = historyModel(rows());
  assert.equal(model.cycles.length, 4);
  for (const [i, c] of model.cycles.entries()) {
    assert.equal(c.points[0].date, HALVINGS[i].date);
    assert.equal(c.points[0].multiple, 1); assert.equal(c.points[0].day, 0);
    if (i < 3) assert.ok(c.points.at(-1).date < HALVINGS[i + 1].date);
  }
  assert.equal(model.cycles.at(-1).points.at(-1).date, '2026-11-24');
  assert.equal(model.daysSinceHalving, model.cycles.at(-1).points.at(-1).day);
});
test('gaps do not create a 200-day average or fabricate halving base prices', () => {
  const data = rows().filter(([d]) => !['2024-04-20', '2026-11-20'].includes(d));
  const model = historyModel(data);
  assert.equal(model.ma200, null); assert.equal(model.maDistance, null);
  assert.equal(model.cycles.length, 3);
  const points = [{ time: 0, price: 1 }, { time: day, price: 2 }, { time: day * 3, price: 3 }];
  assert.equal(lineSegments(points, p => p.time / day, p => p.price), 'M0.00,1.00L1.00,2.00M3.00,3.00');
});
test('drawdown and moving average use observed prices, not the fitted rainbow center', () => {
  const data = rows(); data.at(-1)[1] /= 2;
  const model = historyModel(data);
  assert.ok(model.drawdown < -49);
  const expected = data.slice(-200).reduce((sum, row) => sum + row[1], 0) / 200;
  assert.equal(model.ma200, expected);
});
