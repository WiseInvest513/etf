import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScenario} from './scenario-model.js';

const routes=['otc','exchange','onchain'].map(key=>({key,buyFee:0,annualFee:0}));
const base={monthly:1000,years:1,annualReturn:0,otcCap:1000,premium:0,routes};
test('identical assumptions produce identical outcomes across routes',()=>{
  const result=buildScenario({...base,annualReturn:8,routes:routes.map(row=>({...row,buyFee:.1,annualFee:.6}))});
  assert.equal(result.results[0].total,result.results[1].total);
  assert.equal(result.results[1].total,result.results[2].total);
});
test('uninvested contributions remain cash and are not marked as losses',()=>{
  const result=buildScenario({...base,otcCap:200});
  assert.equal(result.results[0].invested,2400);
  assert.equal(result.results[0].cash,9600);
  assert.equal(result.results[0].total,12000);
  assert.equal(result.planned,12000);
});
test('premium divides the budget by price-to-NAV rather than subtracting a percentage',()=>{
  const result=buildScenario({...base,premium:25});
  assert.equal(result.results[1].invested,9600);
  assert.equal(result.results[2].invested,12000);
});
test('annual fee compounds consistently and supports negative return assumptions',()=>{
  const result=buildScenario({...base,annualReturn:-10,routes:routes.map(row=>({...row,annualFee:1}))});
  assert.ok(result.results.every(row=>row.total<12000&&row.total>0));
  assert.equal(result.results[0].total,result.results[2].total);
});
test('invalid periods and costs cannot create misleading scenario results',()=>{
  for(const update of [{years:0},{premium:-100},{annualReturn:-100},{otcCap:-1},{routes:[{key:'otc',buyFee:100,annualFee:0}]}])assert.throws(()=>buildScenario({...base,...update}),RangeError);
});
