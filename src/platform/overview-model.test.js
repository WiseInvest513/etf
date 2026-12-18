import assert from 'node:assert/strict';
import test from 'node:test';
import {fundOverview,premiumOverview,sortedWatchRows,expectedSubscriptionDate,subscribableHomeFunds} from './overview-model.js';
import {activeSection,ETF_NAV,IPO_NAV} from './platform-model.js';

test('stale and unknown subscription records never become current quotas',()=>{
  const row={code:'123456',name:'测试基金',subscription_status:'limited',daily_limit:'100元',subscription_as_of:'2026-11-23',subscription_status_status:'stale'};
  assert.equal(fundOverview(row).limit,'—');assert.equal(fundOverview(row).label,'待确认');
  assert.equal(fundOverview({...row,subscription_status:'unknown',subscription_status_status:'fresh'}).label,'待确认');
});
test('fresh agency limit keeps its channel and disclosure date',()=>{
  const model=fundOverview({code:'123456',subscription_status:'limited',daily_limit:'100元',subscription_channels:{agency:{status:'limited',snapshot_status:'fresh',as_of:'2026-11-24'}}},{referenceDate:new Date('2026-11-24T04:00:00Z')});
  assert.equal(model.limit,'100元');assert.equal(model.channel,'代销 / 平台');assert.equal(model.date,'2026-11-24');assert.equal(model.href,'/fund/123456');
});
test('an old fresh flag cannot turn an old date into todays limit',()=>{
  const model=fundOverview({code:'123456',subscription_status:'limited',daily_limit:'10元',subscription_status_status:'fresh',subscription_as_of:'2026-09-07'},{referenceDate:new Date('2026-11-24T04:00:00Z')});
  assert.equal(model.fresh,false);assert.equal(model.limit,'—');assert.equal(model.label,'待确认');
});
test('subscription cutoff and weekend match the existing Beijing scheduler contract',()=>{
  assert.equal(expectedSubscriptionDate(new Date('2026-11-23T01:34:00Z')),'2026-11-20');
  assert.equal(expectedSubscriptionDate(new Date('2026-11-23T01:35:00Z')),'2026-11-23');
  assert.equal(expectedSubscriptionDate(new Date('2026-11-22T05:00:00Z')),'2026-11-20');
});
test('misaligned ETF premium retains its historical-reference meaning',()=>{
  const model=premiumOverview({code:'513100',premium:12,premium_status:'misaligned',premium_quote_as_of:'2026-11-24',premium_nav_as_of:'2026-11-20'});
  assert.equal(model.label,'历史参考');assert.equal(model.referenceAsOf,'2026-11-20');assert.notEqual(model.status,'fresh');
});
test('an explicitly unavailable premium never supplies a homepage value',()=>{
  assert.equal(premiumOverview({code:'513100',premium:9,premium_status:'unavailable',premium_quote_as_of:'2026-12-08',premium_nav_as_of:'2026-12-07'}).premium,null);
});
test('watchlist uses real product codes and keeps ordering',()=>{
  assert.deepEqual(sortedWatchRows(['2','missing','1'],[{code:'1'},{code:'2'}]),[{code:'2'},{code:'1'}]);
});
test('homepage excludes suspended, stale, unknown and zero quotas even with an open flag',()=>{
  const options={referenceDate:new Date('2026-11-25T04:00:00Z')};
  const base={subscription_status:'limited',daily_limit:'50元',subscription_status_status:'fresh',subscription_as_of:'2026-11-25'};
  const rows=[
    {...base,code:'ok'},
    {...base,code:'suspended',subscription_status:'suspended'},
    {...base,code:'old',subscription_as_of:'2026-11-24'},
    {...base,code:'zero',subscription_status:'open',daily_limit:'0元'},
    {...base,code:'unknown',subscription_status:'unknown'},
    {...base,code:'missing',daily_limit:null},
    {...base,code:'agency-closed',subscription_channels:{agency:{status:'suspended',as_of:'2026-11-25',snapshot_status:'fresh'}}},
    {...base,code:'explicit-zero',daily_limit_cny:0},
    {...base,code:'unlimited',subscription_status:'open',daily_limit:'不限额'},
  ];
  assert.deepEqual(subscribableHomeFunds(rows,options).map(row=>row.code),['ok','unlimited']);
});
test('homepage samples each category without changing the source order or claiming direct quotas',()=>{
  const base={subscription_status:'limited',daily_limit:'10000元',daily_limit_cny:10000,subscription_status_status:'fresh',subscription_as_of:'2026-11-25'};
  const rows=['nasdaq','nasdaq','sp500','active'].map((category,i)=>({...base,code:String(i),_category:category}));
  const options={referenceDate:new Date('2026-11-25T04:00:00Z'),limit:3};
  assert.deepEqual(subscribableHomeFunds(rows,options).map(row=>row.code),['0','2','3']);
  assert.equal(subscribableHomeFunds(rows,{...options,category:'nasdaq'})[0].limit,'10,000元');
  assert.equal(subscribableHomeFunds(rows,options)[0].channel,'代销 / 平台');
});
test('ETF routes and retired screens select the primary group of their current destination',()=>{
  for(const [,path]of ETF_NAV)assert.equal(activeSection(path),'ETF');
  assert.equal(activeSection('/lazy'),'学习');assert.equal(activeSection('/chooser'),'工具');assert.equal(activeSection('/today/etf-premium'),'ETF');assert.equal(activeSection('/learn/etf'),'学习');assert.equal(activeSection('/crypto'),'Web3');
});

test('IPO routes and market-specific details select the IPO channel',()=>{
  for(const [,path] of IPO_NAV) assert.equal(activeSection(path),'IPO');
  for(const market of ['us','hk','cn']) assert.equal(activeSection(`/ipo/${market}/record-1`),'IPO');
});
