import test from 'node:test';
import assert from 'node:assert/strict';
import {riskBudget,riskReward,leverageScenario} from './risk-models.js';
import {toolEntry} from './tool-routing.js';
test('risk budgets match losses at the specified stop for long and short scenarios',()=>{
 for(const direction of ['long','short']){const r=riskBudget({direction,entry:100,stop:direction==='long'?95:105,budget:100});assert.equal(r.quantity,20);assert.equal(r.quantity*r.distance,100);assert.equal(r.notional,2000);}
 assert.throws(()=>riskBudget({direction:'long',entry:100,stop:100,budget:100}));
 assert.throws(()=>riskBudget({direction:'short',entry:100,stop:95,budget:100}));
 assert.throws(()=>riskBudget({direction:'long',entry:100,stop:95,budget:''}));
});
test('risk reward validates the target direction and distinguishes break-even from probability',()=>{
 const r=riskReward({direction:'short',entry:100,stop:105,target:90});assert.equal(r.ratio,2);assert.ok(Math.abs(r.breakeven-100/3)<1e-8);
 assert.throws(()=>riskReward({direction:'long',entry:100,stop:95,target:90}));
});
test('fixed notional P&L is invariant to leverage while margin changes',()=>{
 const values={direction:'long',entry:100,exit:95,notional:1000};const a=leverageScenario({...values,leverage:5}),b=leverageScenario({...values,leverage:10});assert.equal(a.pnl,-50);assert.equal(b.pnl,a.pnl);assert.equal(a.margin,b.margin*2);assert.equal(a.roe,-25);
});
test('risk tool URLs discard entered values and only accept public tool choice',()=>{
 for(const view of ['risk','reward','leverage']){const result=toolEntry(`?view=${view}&budget=12345&entry=45000&stop=42000&target=50000`);assert.equal(result.selected,view);assert.equal(result.search,`?view=${view}`);assert.equal(result.seed,null);}
});
