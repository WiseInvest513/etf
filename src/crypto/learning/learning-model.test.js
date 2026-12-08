import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleExposure,exampleCosts,lessonProgress,completedLessons } from './learning-model.js';

test('leverage changes PnL only when the position size changes',()=>{
  assert.equal(exampleExposure(5,-2).pnl,-20);
  assert.equal(exampleExposure(10,-2).pnl,-20);
  assert.equal(exampleExposure(10,-2).margin,100);
  assert.equal(exampleExposure(10,-2,'margin').pnl,-40);
  assert.equal(exampleExposure(10,-2,'margin').margin,200);
  assert.equal(exampleExposure(10,2,'margin').pnl,40);
});
test('ledger includes both trade sides, funding direction and settlement count',()=>{
  const long=exampleCosts({settlements:3});
  assert.equal(long.entryFee,0.5);
  assert.equal(long.exitFee,0.503);
  assert.ok(Math.abs(long.net-2.697)<1e-9);
  assert.equal(exampleCosts({short:true}).funding,-0.1);
  assert.equal(exampleCosts({short:true,rate:-0.01}).funding,0.1);
  assert.equal(exampleCosts({settlements:0}).funding,0);
});
test('completion requires every check; navigation or an unsure answer cannot complete it',()=>{
  const lesson={id:'one',quizzes:[{id:'concept',correctOptionId:'a'},{id:'scenario',correctOptionId:'b'},{id:'boundary',correctOptionId:'a'}]};
  assert.equal(completedLessons([lesson]),0);
  assert.deepEqual(lessonProgress(lesson,{concept:'a',scenario:'b',boundary:'unsure'}),{passed:2,total:3,complete:false});
  assert.equal(completedLessons([lesson],{one:{concept:'a',scenario:'b',boundary:'a'}}),1);
  assert.equal(completedLessons([lesson],{one:{concept:'b',scenario:'b',boundary:'a'}}),0);
});
