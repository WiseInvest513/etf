import test from 'node:test';
import assert from 'node:assert/strict';
import {benchmarkFor,contribution,datedStatus,estimateForProduct,holdingsForProduct} from './monitoring-model.js';

const passive={code:'019172',name:'摩根纳斯达克100指数(QDII)A',categories:['nasdaq_passive']};
const now=new Date('2026-11-25T01:00:00Z');
test('stock contributions use percentage-point units and missing observations stay missing',()=>{
  assert.equal(contribution(10,2),.2);assert.ok(Math.abs(contribution(7.97,.22)-.017534)<1e-12);
  for(const value of [null,undefined,NaN,'2',Infinity])assert.equal(contribution(10,value),null);
  assert.equal(contribution(10,0),0);assert.equal(contribution(0,2),null);assert.equal(contribution(101,2),null);
});
test('equal-weight and sector funds cannot inherit generic index positions',()=>{
  const equal=benchmarkFor({name:'大成标普500等权重指数(QDII)A'});
  assert.equal(equal.key,'RSP');assert.equal(equal.holdings,undefined);
  assert.equal(benchmarkFor({name:'易方达标普信息科技ETF'}),null);
  assert.equal(benchmarkFor({name:'景顺长城纳斯达克科技ETF'}),null);
  assert.equal(benchmarkFor({...passive,categories:['us_active']}),null);
  assert.equal(benchmarkFor(passive).ticker,'QQQ');
});
test('date-only benchmark returns remain index references, not fund NAV estimates',()=>{
  const estimate=estimateForProduct(passive,{now,market:{ndx_price:{change_pct:-2.6,as_of:'2026-11-24',source:'Yahoo'}}});
  assert.equal(estimate.value,-2.6);assert.equal(estimate.kind,'index');assert.equal(estimate.status,'reference');assert.equal(estimate.label,'指数参考');
  assert.equal(estimateForProduct({name:'大成标普500等权重指数(QDII)A'},{now,market:{spx_price:{change_pct:5,as_of:'2026-11-24'}}}).value,null);
});
test('old or future fund observations never receive current labels',()=>{
  const old={status:'fresh',updated_at:'2026-08-24T17:23:26Z',funds:[{code:'019172',valuation:1.2}]};
  const estimate=estimateForProduct(passive,{valuations:old,now});assert.equal(estimate.label,'历史估算');assert.equal(estimate.status,'stale');
  assert.equal(datedStatus('2026-11-25T03:00:00Z','fresh',now),'stale');
  assert.equal(datedStatus(null,'fresh',now),'undated');
});
test('missing prices and returns do not rescale disclosed holdings to the whole fund',()=>{
  const valuations={status:'fresh',market_as_of:'2026-11-25T00:55:00Z',funds:[{code:'000043',holdings_date:'2026-06-30',holdings:[
    {symbol:'AAPL',weight:10,asset_return_pct:2,quote_status:'fresh',asset_price:230},
    {symbol:'NVDA',weight:8,asset_return_pct:null,quote_status:'missing'},
  ]}]};
  const model=holdingsForProduct({code:'000043'},valuations,{now});assert.equal(model.actual,true);assert.equal(model.weight,18);assert.equal(model.pricedWeight,10);assert.equal(model.total,.2);assert.equal(model.partial,true);assert.equal(model.rows[1].contribution,null);assert.equal(model.rows[1].price,null);
});
test('passive reference holdings share available security observations but retain reference identity and dates',()=>{
  const valuations={status:'stale',updated_at:'2026-08-24T17:23:26Z',funds:[{code:'000043',holdings:[{symbol:'NVDA',weight:9,asset_return_pct:2,quote_status:'fresh'}]}]};
  const portfolios={NDX:{ticker:'QQQ',asOf:'2026-11-23',source:'Invesco',holdings:[['NVDA','英伟达',6.856213,'#5455ef'],['AAPL','苹果',8.781251,'#3c7cf6']]}};
  const model=holdingsForProduct(passive,valuations,{now,portfolios});assert.equal(model.actual,false);assert.equal(model.benchmark.ticker,'QQQ');assert.equal(model.asOf,'2026-11-23');assert.equal(model.rows[0].weight,6.856213);assert.equal(model.rows[0].contribution,6.856213*2/100);assert.equal(model.rows[0].status,'stale');assert.equal(model.pricedWeight,6.856213);assert.equal(model.partial,true);
  assert.equal(holdingsForProduct(passive,valuations,{now}).rows.length,0);
});
test('a disallowed or unavailable active fund never acquires another funds portfolio',()=>{
  const model=holdingsForProduct({code:'VIP_ONLY',categories:['us_active']},{funds:[{code:'FREE',holdings:[{symbol:'AAPL',weight:10,asset_return_pct:2}]}]},{now});assert.equal(model.rows.length,0);assert.equal(model.actual,false);assert.equal(model.total,null);
});
test('the documented compatibility price retains its currency and observation date',()=>{
  const model=holdingsForProduct({code:'000043'},{funds:[{code:'000043',holdings:[{symbol:'285A.T',weight:8.81,price:6300,price_currency:'JPY',price_as_of:'2026-11-25T00:55:00Z',change:1.5}]}]},{now});
  assert.equal(model.rows[0].price,6300);assert.equal(model.rows[0].currency,'JPY');assert.equal(model.rows[0].asOf,'2026-11-25T00:55:00Z');
});
