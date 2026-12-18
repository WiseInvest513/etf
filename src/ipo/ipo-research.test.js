import test from 'node:test';
import assert from 'node:assert/strict';
import { comparableIssues, comparisonUrl, researchReturn, scheduleGroups, withSupplements } from './ipo-research.js';
import { fixedPeriod, readFilters } from './ipo-view.js';
import { getIpoDetailPages } from './ipo-seo.js';
import { ipoFallback, ipoStructuredData } from './ipo-prerender.js';
import { firstDayReturn, selectRecords } from './ipo-model.js';
import { buildIssuanceSample } from './ipo-treemap-model.js';

const now = new Date('2024-12-18T12:00:00Z');
const sourceUrl = 'https://example.org/filing';
const listingDate = '2024-12-15';
const base = {name:'Example issuer', id:'1', symbol:'TST', market:'us', currency:'USD', status:'priced',
  source:'Filed', sourceUrl, filingDate:'2024-12-16', price:5, sharesOffered:1000 };
const quote = {...base, listingDate, listingSourceUrl:sourceUrl,
  milestones:{1:{close:6,gain:20,date:listingDate,sourceUrl},5:{close:5,gain:0,date:'2024-12-22',sourceUrl}}};
const join = q => withSupplements({market:'us',records:[base]},null,
  {version:1,markets:{us:{records:{1:q}}}},now).records[0];

test('verified US first session keeps filing dates, prices and immutable raw snapshots',()=>{
  const record = join(quote);
  assert.equal(record.status,'listed');
  assert.equal(record.filingDate,base.filingDate);
  assert.equal(record.pricingDate,undefined);
  assert.equal(base.status,'priced');
  assert.equal(firstDayReturn(record,now),20);
  assert.ok(!record.milestones[5]);
  assert.equal(buildIssuanceSample([base,record],'us','listed-day',now).rows[0].gain,20);
  assert.equal(buildIssuanceSample([base],'us','listed-day',now).rows.length,0);
});

test('symbol reuse, different offering, inconsistent return and missing attribution never confirm a listing',()=>{
  for(const changes of [{currency:'CNY'},{price:5.5},{id:'wrong'},{name:'Different'},{symbol:'OLD'},
    {listingSourceUrl:null},{milestones:{}},{milestones:{1:{...quote.milestones[1],gain:22}}},
    {milestones:{1:{...quote.milestones[1],date:'2024-12-16'}}}]) {
    assert.equal(join({...quote,...changes}).status,'priced');
  }
});

test('HK names join on issue and date, alias lookup supports original, simplified and exchange forms',()=>{
  const row = {...base,market:'hk',currency:'HKD',symbol:'01234',id:'01234',status:'listed',listingDate,
    firstDayAsOf:listingDate,firstDaySourceUrl:sourceUrl,firstDayGain:0};
  const profile = {symbol:'01234',listingDate,nameZh:'示例证券',nameHant:'示例證券',aliases:['Example Co.'],identitySourceUrl:sourceUrl};
  const merged = p=>withSupplements({market:'hk',records:[row]}, {version:1,records:{hk:{'01234':p}}},null,now);
  const data = merged(profile);
  for(const search of ['01234.HK','1234','hk:1234','示例证券','示例證券','exampleco','Example issuer']){
    assert.equal(selectRecords(data.records,{search},now).length,1,search);
  }
  assert.equal(firstDayReturn(data.records[0],now),0);
  assert.equal(merged({...profile,listingDate:'2025-12-15'}).records[0].name,row.name);
});

test('fixed periods reopen inclusive calendar days, market, point-in-time cutoff and filters',()=>{
  const params = new URLSearchParams('days=30&to=2024-12-18&market=hk&group=主板&performance=positive&size=50&page=2');
  const filters = readFilters(params,true);
  assert.equal(filters.filterMarket,'hk');
  assert.equal(filters.pageSize,50);
  assert.equal(filters.performance,'positive');
  assert.equal(fixedPeriod(filters.days,'hk',filters.to).from,'2024-11-19');
  const rows = ['2024-11-18','2024-11-19','2024-12-18','2024-12-19'].map(date=>({...join(quote),listingDate:date}));
  assert.deepEqual(selectRecords(rows,{...filters,history:true},new Date('2025-01-01')).map(r=>r.listingDate),['2024-12-18','2024-11-19']);
});

test('navigation shows only open applications, remaining deadlines this week and expected listings',()=>{
  const offer = {...base,status:'subscription',applyDate:'2024-12-17',applyEndDate:'2024-12-19',expectedDate:'2024-12-22',expectedDateKind:'listing'};
  const next = {...offer,applyDate:'2024-12-23',applyEndDate:'2024-12-23',expectedDateKind:'pricing'};
  const groups=scheduleGroups([offer,next,join(quote)],now);
  assert.deepEqual(groups.map(group=>group.items.map(e=>e.date)),[['2024-12-18'],['2024-12-19'],['2024-12-22']]);
});

test('peers, comparison URL and search fallback use the same issuer identities and monthly data',()=>{
  const rows = [1,2,3,4,5,6].map(i=>({...join(quote),id:String(i),name:'Example '+i,sharesOffered:1000*i}));
  const snapshots={us:{market:'us',records:rows}};
  const {peers}=comparableIssues(rows[0],rows);
  assert.deepEqual(peers.map(r=>r.id),['2','3','4']);
  assert.equal(comparisonUrl([rows[0],...rows]),'/ipo?compare=us:1,us:2,us:3,us:4,us:5#ipo-compare');
  const page=getIpoDetailPages(snapshots,now)[0];
  assert.match(page.description,/首日上涨20.00%/);
  assert.match(ipoFallback(page,snapshots,''),/href="\/ipo\/us\/2"/);
  assert.equal(ipoStructuredData(page,'https://example.org').about.name,rows[0].name);
  assert.match(ipoFallback({heading:'历史',path:'/ipo/history',description:''},snapshots,''),/月度胜率/);
});

test('detail links restore the selected IPOs and calendar, rejecting mismatched or external targets', () => {
  const row = { market:'hk', id:'09875' };
  const keys = 'hk:09875,hk:03917,us:sec-123,cn:301661,us:377538-118108';
  assert.equal(researchReturn('#from-compare=all/' + keys,row).href, '/ipo?compare=' + keys + '#ipo-compare');
  assert.equal(researchReturn('#from-compare=hk/hk:09875,hk:03917',row).href, '/ipo/hk?compare=hk:09875,hk:03917#ipo-compare');
  assert.equal(researchReturn('#from-calendar=hk/2026-12-21',row).href, '/ipo/hk?week=2026-12-21#ipo-calendar');
  for (const invalid of ['compare=all/' + keys + ',cn:1','compare=hk/' + keys,'compare=all/hk:03917','compare=all/hk:09875,us:a&x=b',
    'calendar=all/2026-02-31','calendar=cn/2026-12-21','calendar=all/2026-12-21?redirect=foo','compare=//example.org']) {
    assert.equal(researchReturn('#from-' + invalid, row), null);
  }
});
