import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { historicalSeries } from './btc-history-model.js';
import { DECISION_DATE, EVIDENCE_KEYS, decisionReducer as reduce, decisionReferences, initialDecision, planJournal, prerequisiteOrder, revealedCandles } from './btc-decision-model.js';

const history=JSON.parse(readFileSync(new URL('../../../catalog/futures-btc-history.v1.json',import.meta.url)));
const series=historicalSeries(history.candles),refs=decisionReferences(series);
function locked() {
  let s=reduce(initialDecision(),{type:'judgment',value:'wait'});
  s=reduce(s,{type:'saveJudgment'});
  for(const [key,value] of Object.entries(EVIDENCE_KEYS))s=reduce(s,{type:'evidence',key,value});
  return reduce(reduce(s,{type:'saveEvidence'}),{type:'lock'});
}
function finished(state=locked()) {
  for(let i=0;i<6;i++){
    if([2,4].includes(state.step))state=reduce(state,{type:'checkpoint',value:'less'});
    state=reduce(state,{type:'advance'});
  }
  return state;
}
test('the opening indicators and every hand-picked anchor were available at the decision close',()=>{
  assert.equal(refs.initial.date,DECISION_DATE);assert.equal(refs.initial.cross,'golden');
  assert.equal(refs.initial.close,64019.9);assert.ok(refs.initial.close>refs.initial.bb.upper);
  assert.deepEqual([refs.support.low,refs.support.high],[63206.4,63456.7]);
  assert.equal(refs.swing.levels.at(-1).value,61985.274);
  assert.ok([...refs.support.samples,...refs.resistance.samples].every(row=>row.date<=DECISION_DATE));
  assert.ok(refs.swing.end<=DECISION_DATE);
  assert.deepEqual(refs,decisionReferences(series.filter(row=>row.date<=DECISION_DATE)));
});
test('future candles and future crosses are hidden before the judgment/evidence/plan sequence',()=>{
  const s=initialDecision();
  assert.deepEqual(reduce(s,{type:'advance'}),s);assert.deepEqual(reduce(s,{type:'lock'}),s);
  assert.equal(prerequisiteOrder(s,26),22);
  let ready=reduce(reduce(s,{type:'judgment',value:'range'}),{type:'saveJudgment'});
  assert.equal(prerequisiteOrder(ready,26),23);
  assert.equal(revealedCandles(series,ready).at(-1).date,DECISION_DATE);
  ready=locked();assert.equal(prerequisiteOrder(ready,26),25);
  for(const order of [22,23,24,25,26])assert.equal(revealedCandles(series,ready,order).at(-1).date,DECISION_DATE);
  assert.ok(!revealedCandles(series,ready).some(row=>row.date>DECISION_DATE));
});
test('both checkpoints require a new judgment before another candle can be revealed',()=>{
  let s=locked();
  s=reduce(reduce(s,{type:'advance'}),{type:'advance'});
  assert.equal(s.step,2);assert.strictEqual(reduce(s,{type:'advance'}),s);
  s=reduce(s,{type:'checkpoint',value:'keep'});
  assert.equal(reduce(s,{type:'checkpoint',value:'pause'}).checkpoints[2],'keep');
  s=reduce(reduce(s,{type:'advance'}),{type:'advance'});
  assert.equal(s.step,4);assert.strictEqual(reduce(s,{type:'advance'}),s);
  s=reduce(s,{type:'checkpoint',value:'pause'});
  s=reduce(reduce(s,{type:'advance'}),{type:'advance'});
  assert.equal(s.step,6);assert.strictEqual(reduce(s,{type:'advance'}),s);
  assert.equal(revealedCandles(series,s).at(-1).date,'2024-08-29');
  assert.equal(prerequisiteOrder(s,26),null);
});
test('locking freezes initial reasoning, evidence and boundaries; a new attempt clears everything',()=>{
  let s=finished();
  for(const action of [{type:'judgment',value:'continuation'},{type:'reason',value:'hindsight'},{type:'confirmation',value:'hold'},{type:'invalidation',value:'low'},{type:'evidence',key:'trend',value:'unknown'}])assert.strictEqual(reduce(s,action),s);
  s=reduce(reduce(s,{type:'review',value:'lag'}),{type:'saveReview'});
  assert.equal(s.reviewed,true);assert.strictEqual(reduce(s,{type:'review',value:'cause'}),s);
  assert.deepEqual(reduce(s,{type:'reset'}),initialDecision());
  assert.equal(revealedCandles(series,s,22).at(-1).date,DECISION_DATE);
});
test('intraday crossing is not a close confirmation; the chosen boundary is checked on its actual date',()=>{
  for(const [invalidation,date] of [['zone','2024-08-26'],['low','2024-08-27']]){
    const s=finished({...locked(),invalidation}),journal=planJournal(revealedCandles(series,s),s,refs);
    assert.ok(!journal.some(row=>row.event==='确认条件成立'));
    assert.equal(journal.find(row=>row.event==='失效条件成立').date,date);
    assert.equal(journal.at(-1).event,'原假设已失效');
    assert.ok(journal[1].high>65000&&journal[1].close<65000);
  }
});
test('two-day holding rule counts only subsequent closes and can later fail',()=>{
  const s=finished({...locked(),confirmation:'hold'}),journal=planJournal(revealedCandles(series,s),s,refs);
  assert.equal(journal[0].event,'等待确认');
  assert.equal(journal[1].event,'确认条件成立');
  assert.equal(journal[2].event,'失效条件成立');
  assert.equal(journal.at(-1).cross,'death');
});
test('each revealed prefix yields exactly the same indicator and journal records as at that point in history',()=>{
  const s=finished(),all=revealedCandles(series,s),full=planJournal(all,s,refs);
  for(let step=0;step<=6;step++){
    const view=revealedCandles(series,{...s,step});
    assert.equal(view.length,all.length-6+step);
    assert.deepEqual(planJournal(view,s,refs),full.slice(0,step));
    assert.deepEqual(view,historicalSeries(history.candles.filter(row=>row.date<=view.at(-1).date)).filter(row=>row.date>='2024-07-10'));
  }
});
