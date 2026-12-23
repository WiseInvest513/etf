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
