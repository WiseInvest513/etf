import test from 'node:test';
import assert from 'node:assert/strict';
import { quotaTrend, verifiedNotice } from './quota-trend.js';
import { quotaSummary } from '../seo/quota-summary.js';
import { loadQuotaArchive } from '../../scripts/load-daily-snapshot.mjs';

const fund={code:'002891',product_type:'fund',name:'测试',categories:['us_active']};
const ids=new Map([[fund.code,fund]]);
const day='2026-12-28';
const a={date:'2026-12-25',status:'suspended',channel:'agency',source:'eastmoney_basic'};
const b={...a,date:day,status:'limited',daily_limit_cny:100};
const c={...b,date:'2026-12-29'};
const payload=data=>({as_of:c.date,status:'available',data:{[fund.code]:{data}},events:[]});
const trend=(data,more={})=>quotaTrend(payload(data),ids,{today:c.date,period:7,...more}).slice(-2);

test('a zero requires comparable observations, missing data and mixed sources create gaps',()=>{
  assert.deepEqual(trend([a,b,c]),[{date:day,compared:1,count:1},{date:c.date,compared:1,count:0}]);
  for(const invalid of [{channel:'direct'},{daily_limit_cny:0},{source:'other'},{date:'2026-12-26'},{daily_limit_cny:null}]) {
    assert.deepEqual(trend([a,{...b,...invalid},c]).map(x=>x.count),[null,null]);
  }
  assert.deepEqual(trend([a,b,b,c]).map(x=>x.count),[null,null]);
  assert.deepEqual(trend([a,c]).map(x=>x.count),[null,null]);
  assert.deepEqual(trend([a,b,c],{search:'005698'}).map(x=>x.count),[null,null]);
  assert.deepEqual(trend([a,b,c],{filter:'pause'}).map(x=>x.count),[0,0]);
  assert.deepEqual(trend([a,b,{...c,daily_limit_cny:150}],{filter:'raise'}).map(x=>x.count),[0,1]);
});
test('an issuer announcement is specific to the product, date and event',()=>{
  assert.equal(verifiedNotice('002891',day,'pause'),null);
  assert.equal(verifiedNotice('002891',a.date,'resume'),null);
  assert.equal(verifiedNotice('005699',day,'resume'),null);
  const notice=verifiedNotice('002891',day,'resume');
  assert.notEqual(notice.href,verifiedNotice('005698',day,'resume').href);
  assert.match(notice.href,/^https:\/\/www\.chinaamc\.com\/.*\.pdf$/);
  assert.equal(notice.published,'2026-01-14');
});
test('static archive calls one public route and avoids inventing current changes',async()=>{
  let calls=0;
  const archive=await loadQuotaArchive({fetchSnapshot: async url=>{
    calls++;
    assert.ok(url.endsWith('/api/subscription_history'));
    return {ok:true,json:async()=>({...payload([a,b,c]),events:[
      {code:fund.code,date:day,kind:'resume',label:'恢复',from_status:'suspended',status:'limited',daily_limit:'100元',channel:'agency'},
    ]})};
  }});
  assert.equal(calls,1);
  const html=quotaSummary(archive,[fund],c.date,String);
  assert.match(html,/1 只可与上一工作日同源存档比较，0 只发生变化/);
  assert.match(html,/2026-12-28.*暂停申购 → 限额 100元.*2026-01-14.*首个开放日恢复/);
  assert.equal(quotaSummary(archive,[fund],a.date,String),'');
  assert.equal(await loadQuotaArchive({fetchSnapshot:async()=>({ok:false})}),null);
  assert.equal(quotaSummary(null,[fund],c.date,String),'');
});
test('the selected period is shared by the graph and the history list',()=>{
  const history=payload([{...a,date:'2026-11-11'},a,b,c]);
  for(const [period,start] of [[0,'2026-11-11'],[30,'2026-11-30'],[7,'2026-12-23']]) {
    const points=quotaTrend(history,ids,{period,today:c.date});
    assert.equal(points[0].date,start);
    assert.equal(points.at(-1).date,c.date);
  }
});
