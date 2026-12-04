import test from 'node:test';
import assert from 'node:assert/strict';
import {selectStockQuotes,stockQuoteLabel} from './stock-quotes.js';
const now=Date.parse('2026-11-25T04:00:00Z');
const q={price:100,changePct:0,asOf:'2026-11-24T21:00:00Z',fetchedAt:'2026-11-25T03:59:00Z',session:'regular',status:'cached',currency:'USD'};
test('shared values supersede prototype and missing symbols stay explicit',()=>{
 const result=selectStockQuotes(['MU','NVDA','NONE'],{quotes:{MU:q}},{MU:{...q,price:90},NVDA:q},false,now);
 assert.equal(result.MU.price,100);assert.equal(result.MU.changePct,0);assert.equal(result.MU.origin,'shared');assert.equal(result.NVDA.status,'archive');assert.equal(result.NONE,undefined);
});
test('network failure and aging cannot refresh an old quote or turn missing into zero',()=>{
 const result=selectStockQuotes(['MU'],{quotes:{MU:{...q,changePct:null}}},{},true,now);
 assert.equal(result.MU.status,'stale');assert.equal(result.MU.asOf,q.asOf);assert.equal(result.MU.changePct,null);
 assert.equal(stockQuoteLabel(result.MU),'缓存待更新');assert.equal(selectStockQuotes(['MU'],{quotes:{MU:q}},{},false,now+900001).MU.status,'stale');
});
test('undated or extended-session values never replace regular reference prices',()=>{
 for(const change of [{price:null},{asOf:null},{session:'post'}]){
  const result=selectStockQuotes(['MU'],{quotes:{MU:{...q,...change}}},{MU:q},false,now);
  assert.equal(result.MU.status,'archive');
 }
});
