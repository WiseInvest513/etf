import test from 'node:test';
import assert from 'node:assert/strict';
import {difference,explainRelease,humanPoint,monthlyChartPoints,policyExpectation,readingSummary} from './macro-insights.js';

test('policy expectation uses the matched calendar single value, never invents a band or probability',()=>{
 const release={name:'Fed Interest Rate Decision',consensus:{value:4.25,unit:'%'},previous:{value:4,unit:'%'}};
 assert.equal(policyExpectation(release).bps,25);
 assert.match(policyExpectation(release).note,/不是官方决议或概率/);
 assert.equal(policyExpectation({...release,name:'FOMC Statement'}),null);
 assert.equal(policyExpectation({...release,consensus:{value:null,unit:'%'}}),null);
 assert.equal(policyExpectation({...release,previous:{value:4,unit:''}}),null);
 assert.equal(policyExpectation({...release,consensus:{value:4,unit:'%'}}).title,'日历隐含维持不变');
});
test('surprise respects units, zero, percentage points and basis points',()=>{
 assert.equal(difference({value:0,unit:'%'},{value:0,unit:'%'},'cpi').label,'符合预期');
 assert.equal(difference({value:.3,unit:'%'},{value:.2,unit:'%'},'cpi').amount,'0.1 个百分点');
 assert.equal(difference({value:4.25,unit:'%'},{value:4,unit:'%'},'fomc').amount,'25 个基点');
 assert.equal(difference({value:1,unit:'M'},{value:1,unit:'K'},'jobs'),null);
 assert.equal(humanPoint({value:-6,unit:'K'},'jobs'),'-0.6万人');
 assert.equal(humanPoint({value:0,unit:'%'},'fomc'),'0.00%');
});
test('ambiguous basis is never interpreted as a numeric surprise',()=>{
 const r={metric:'cpi',basis_status:'ambiguous',actual:{value:.3,unit:'%'},consensus:{value:.2,unit:'%'}};
 assert.equal(explainRelease(r).headline,'暂不判断预期差');
 assert.equal(explainRelease(r).diff,undefined);
});
test('PMI expansion and surprise are independent comparisons',()=>{
 const r={metric:'pmi',actual:{value:52,unit:''},consensus:{value:54,unit:''}};
 assert.match(explainRelease(r).headline,/少 2/);
 assert.match(explainRelease(r).detail,/仍在扩张/);
 assert.match(readingSummary('pmi',{value:49}).headline,/收缩/);
});
test('monthly missing periods remain actual null gaps',()=>{
 const r={frequency:'Monthly',history:[{period:'2026-01-01',value:2},{period:'2026-03-01',value:4}]};
 assert.deepEqual(monthlyChartPoints(r),[{period:'2026-01-01',value:2},{period:'2026-02-01',value:null},{period:'2026-03-01',value:4}]);
 assert.deepEqual(monthlyChartPoints({...r,frequency:'Policy'}),r.history);
});
