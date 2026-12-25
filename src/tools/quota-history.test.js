import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quotaHistory, announcementFor } from './quota-history.js';

const fund = { code:'001668', name:'测试基金', product_type:'fund', categories:['us_active'] };
const second = { ...fund, code:'002222', categories:['nasdaq_passive'] };
const products = new Map([fund, second].map(row=>[row.code,row]));
const event = { code:fund.code, date:'2026-12-18', label:'代销', channel:'agency',
  from_status:'suspended', status:'limited', daily_limit:'30元', kind:'resume' };

test('quota changes compare the same agency channel and do not infer missing days or reopenings', () => {
  const events = [event, {...event,kind:'recorded'}, {...event,date:'2026-02-30'},
    {...event,channel:'direct'}, {...event,from_status:'open'}, {...event,code:'100000'},
    {...event,from_status:'limited',from_daily_limit:'10元',kind:'limit_change',code:second.code,date:'2026-12-22'}];
  assert.deepEqual(quotaHistory({events},products,'all','').map(r=>[r.date,r.kind,r.from,r.to]),[
    ['2026-12-22','limit_change','限额 10元','限额 30元'],['2026-12-18','resume','暂停申购','限额 30元'],
  ]);
  assert.equal(quotaHistory({events},products,'nasdaq','').length,1);
  assert.equal(quotaHistory({events},products,'us_active','001668').length,1);
  assert.equal(quotaHistory({events},products,'nasdaq','001668').length,0);
  assert.deepEqual(quotaHistory(null,products,'all',''),[]);
});

test('disclosures use the matching product, avoiding unrelated dated reports and malformed codes', () => {
  assert.match(announcementFor('001668').href,/99fund\.com.*001668/);
  assert.match(announcementFor('000834').href,/jjgg_000834\.html$/);
  assert.equal(announcementFor('../bad'),null);
});

test('directions use comparable units and retain ambiguous transitions separately', () => {
  const events = [['1000元','1万元'],['10元','5元'],['未公布','10元'],['1万元','10000元']].map(([from_daily_limit,daily_limit],i)=>({
    ...event,from_status:'limited',kind:'limit_change',date:'2026-12-'+(14+i),from_daily_limit,daily_limit,
  }));
  events.push({...event,from_status:'open',status:'suspended',kind:'pause'});
  assert.deepEqual(quotaHistory({events},products,'all','').map(c=>c.direction),['pause','limit_change','limit_change','lower','raise']);
});

import { quotaRows, retryOldQuotas, pendingQuotaChanges } from './quota-history.js';
const today='2026-12-25';
const point={channel:'agency',date:'2026-12-24',source:'eastmoney_basic',status:'suspended'};
const sample={code:'001668',subscription_status_status:'fresh',subscription_status:'limited',subscription_as_of:today,
  subscription_snapshot_status:'fresh',subscription_caliber:'eastmoney_agency',
  subscription_channels:{agency:{...point,status:'limited',as_of:today,daily_limit_cny:100,snapshot_status:'fresh'}}};
const board={funds:{data:[sample]},expected:{fund_subscription_date:today}};
const compare=(points,row=sample)=>pendingQuotaChanges({data:{[row.code]:{data:points}}},[row],today);
test('temporary comparisons require two matching agency weekdays with a verified current observation',()=>{
  assert.equal(compare([point]).changes[0].direction,'resume');
  for(const change of [{channel:'direct'},{date:'2026-12-23'},{source:'other'},{status:'unknown'},{status:'limited',daily_limit_cny:null}]){
    assert.equal(compare([{...point,...change}]).compared,0);
  }
  assert.equal(compare([]).compared,0);
  assert.equal(compare([point],{...sample,subscription_snapshot_status:'stale'}).compared,0);
  const complete=compare([point,{...point,date:today}]);
  assert.equal(complete.recorded,1);
  assert.equal(complete.changes.length,0);
  for(const [prior,direction] of [[10,'raise'],[1000,'lower'],[100,undefined]]){
    const current=compare([{...point,status:'limited',daily_limit_cny:prior}]);
    assert.equal(current.compared,1);
    assert.equal(current.changes[0]?.direction,direction);
  }
});
test('a previous-day response, fallback or failed read cannot be used as fresh even when the row has a fresh label',()=>{
  assert.equal(retryOldQuotas(board,today),false);
  const older={...board,expected:{fund_subscription_date:'2026-12-24'}};
  assert.equal(retryOldQuotas(older,today),true);
  assert.equal(retryOldQuotas(older,'2026-12-26'),false);
  for(const rows of [quotaRows(older,today),quotaRows(board,today,true),quotaRows({...board,funds:{data:[{...sample,subscription_snapshot_source:'lkg'}]}},today)]){
    assert.equal(rows[0].subscription_snapshot_status,'stale');
    assert.equal(compare([point],rows[0]).compared,0);
  }
  assert.equal(sample.subscription_snapshot_status,'fresh');
});
