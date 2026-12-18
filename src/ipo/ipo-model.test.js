import test from 'node:test';
import assert from 'node:assert/strict';
import { isCurrentIssuance, marketStats, minimumApplicationPrincipal, selectRecords } from './ipo-model.js';

test('historical pricing is distinct from current issuance and unconfirmed status', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const records = [
    { market: 'us', status: 'priced', pricingDate: '2025-05-01', name: 'Historical pricing' },
    { market: 'us', status: 'priced', expectedDate: '2026-12-20', expectedDateKind: 'listing', name: 'Pending listing' },
    { market: 'us', status: 'upcoming', expectedDate: '2025-05-01', name: 'Expired schedule' },
    { market: 'us', status: 'listed', listingDate: '2026-12-15', name: 'Confirmed listing' },
  ];
  assert.deepEqual(records.map(record => isCurrentIssuance(record, now)), [false, true, false, false]);
  assert.deepEqual(marketStats(records, now), { records: 4, upcoming: 1, listed: 1, priced: 1, unconfirmed: 1, recent: 1, firstDaySamples: 0, positiveDay: 0 });
  assert.deepEqual(selectRecords([records[0]], { status: 'pipeline' }), []);
  assert.deepEqual(selectRecords([records[0]], { status: 'priced' }), [records[0]]);
});

test('minimum application principal uses documented shares and offer prices only', () => {
  assert.deepEqual(minimumApplicationPrincipal({market:'hk',minApplicationShares:100,priceLow:25,priceHigh:32}), {shares:100,low:2500,high:3200,isRange:true});
  assert.deepEqual(minimumApplicationPrincipal({market:'hk',minApplicationShares:500,priceLow:9.03,priceHigh:9.03}), {shares:500,low:4515,high:4515,isRange:false});
  assert.equal(minimumApplicationPrincipal({market:'hk',lotSize:100,priceHigh:32}),null);
  assert.equal(minimumApplicationPrincipal({market:'cn',minApplicationShares:100,price:5}),null);
});

test('first-day performance filter respects confirmed listing and missing returns', () => {
  const rows = [
    {market:'hk',name:'Gain',status:'listed',listingDate:'2020-01-01',firstDayAsOf:'2020-01-01',firstDaySourceUrl:'https://www.hkex.com.hk/',firstDayGain:2},
    {market:'hk',name:'Loss',status:'listed',listingDate:'2020-01-02',firstDayAsOf:'2020-01-02',firstDaySourceUrl:'https://www.hkex.com.hk/',firstDayGain:-2},
    {market:'hk',name:'Flat',status:'listed',listingDate:'2020-01-03',firstDayAsOf:'2020-01-03',firstDaySourceUrl:'https://www.hkex.com.hk/',firstDayGain:0},
    {market:'hk',name:'Missing',status:'listed',listingDate:'2020-01-04',firstDayGain:90,firstDayAsOf:'2020-01-05',firstDaySourceUrl:'https://www.hkex.com.hk/'},
    {market:'hk',name:'Not listed',status:'priced',firstDayGain:100},
  ];
  for (const [performance,name] of [['positive','Gain'],['negative','Loss'],['flat','Flat'],['missing','Missing']]) {
    assert.deepEqual(selectRecords(rows,{performance}).map(row=>row.name),[name]);
  }
});

test('history calendar window uses local inclusive dates and missing data sorts last', () => {
  const now = new Date('2026-12-02T16:30:00Z');
  const rows = ['2026-11-03','2026-11-04','2026-12-02','2026-12-03'].map((listingDate,i)=>({
    market:'cn', status:'listed', listingDate, firstDayGain:[300,null,0,-4][i],
  }));
  const selection = {history:true,days:30,order:'gain-desc'};
  assert.deepEqual(selectRecords(rows,selection,now),[rows[2],rows[3],rows[1]]);
  assert.deepEqual(selectRecords(rows,{...selection,month:'2026-12',order:'gain-asc'},now),[rows[3],rows[2]]);
  assert.deepEqual(selectRecords(rows,{...selection,performance:'missing'},now),[rows[1]]);
});

test('history headers sort all results before pagination and support company or sponsor search',()=>{
  const rows = [{market:'hk',name:'B company',underwriter:'Sponsor'}, {market:'cn',name:'A company'}]
    .map(row=>({...row,listingDate:'2020-01-02',status:'listed'}));
  assert.deepEqual(selectRecords(rows,{history:true,order:'market-asc'}),[rows[1],rows[0]]);
  assert.deepEqual(selectRecords(rows,{history:true,order:'name-desc'}),rows);
  assert.deepEqual(selectRecords(rows,{history:true,search:'sponsor'}),[rows[0]]);
});
