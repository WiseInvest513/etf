import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIssuanceSample, issuePerformance, layoutIssuanceTiles } from './ipo-treemap-model.js';

const now = new Date('2026-12-18T06:00:00Z');
const sourceUrl = 'https://example.com/ipo';
function hkRecord(symbol, fields = {}) {
  return { id:symbol, symbol, name:`Example ${symbol}`, market:'hk', status:'listed', listingDate:'2026-12-15', offerAmount:1_000_000, price:2, source:'Example', sourceUrl, latestPriceSourceUrl:sourceUrl, ...fields };
}

test('Hong Kong comparisons use the same latest valid quote date and preserve no-data records', () => {
  const rows = [hkRecord('00001',{ latestPrice:3, latestPriceAsOf:'2026-12-17' }),
    hkRecord('00002',{ latestPrice:1, latestPriceAsOf:'2026-12-16' }),
    hkRecord('00003',{ latestPrice:2, latestPriceAsOf:'2026-12-17' }),
    hkRecord('00004',{ latestPrice:3, latestPriceAsOf:'2026-12-14' }),
    hkRecord('00005',{ latestPrice:3, latestPriceAsOf:'2026-12-18', latestPriceSourceUrl:null }),
    hkRecord('00006',{ latestPrice:3, latestPriceAsOf:'2026-12-19' }),
    hkRecord('00007',{ listingDate:'2026-12-19' }), hkRecord('00008',{ status:'upcoming' })];
  const sample = buildIssuanceSample(rows,'hk','since-issue',now);
  assert.equal(sample.quoteDate,'2026-12-17');
  assert.equal(sample.rows.length,6);
  assert.deepEqual(sample.rows.map(({ gain }) => gain), [50,null,0,null,null,null]);
  assert.deepEqual(sample.rows.map(({ tone }) => tone), ['up','missing','flat','missing','missing','missing']);
});

test('China issuance size uses shares times price with no opening gain substituted for a missing first-day close', () => {
  const rows = [{ id:'123001', symbol:'123001', name:'Sample', market:'cn', status:'listed', listingDate:'2026-12-17', price:20, sharesOffered:10000, firstDayOpenPremium:4.2, offerAmount:123, source:'Example', sourceUrl },
    { id:'123002', symbol:'123002', name:'Invalid size', market:'cn', status:'listed', listingDate:'2026-12-16', price:-20, sharesOffered:-10000, firstDayGain:0, source:'Example', sourceUrl }];
  const sample = buildIssuanceSample(rows,'cn','first-day',now);
  assert.equal(sample.rows[0].size,200000);
  assert.equal(sample.rows[0].gain,null);
  assert.equal(sample.rows[1].size,null);
  assert.equal(sample.rows[1].tone,'flat');
});

test('treemap area remains proportional in desktop and phone viewports', () => {
  for (const [width,height] of [[900,400],[240,352]]) {
    const rows = [{ size:60 },{ size:30 },{ size:10 },{ size:null }];
    const tiles = layoutIssuanceTiles(rows,width,height);
    assert.equal(tiles.length,3);
    for (const tile of tiles) {
      assert.ok(tile.x >= 0 && tile.y >= 0);
      assert.ok(tile.x + tile.w <= width + 1e-8);
      assert.ok(tile.y + tile.h <= height + 1e-8);
      assert.ok(Math.abs(tile.w * tile.h / (width * height) - tile.size / 100) < 1e-8);
    }
  }
});

test('detail distinguishes a dated close from the first day even for a flat return', () => {
  const stock = hkRecord('00001', { latestPrice:1.75, latestPriceAsOf:'2026-12-17', firstDayGain:0 });
  assert.deepEqual(issuePerformance(stock, now), { first:null, close:1.75, asOf:'2026-12-17', gain:-12.5 });
  const withDay = {...stock, firstDayAsOf:stock.listingDate, firstDaySourceUrl:sourceUrl};
  assert.equal(issuePerformance(withDay, now).first, 0);
  for (const invalid of [{status:'priced'}, {latestPriceSourceUrl:null}, {price:0},
    {latestPriceAsOf:'2026-12-19'}, {latestPriceAsOf:'2026-12-12'}]) {
    assert.equal(issuePerformance({...stock, ...invalid}, now).gain, null);
  }
});

test('US size compares dated pricing on each exchange without inventing a first day', () => {
  const priced = { id:'doc', market:'us', name:'Example', symbol:'TEST', status:'priced', currency:'USD', price:6,
    sharesOffered:3100000, filingDate:'2026-12-15', exchange:'Nasdaq Capital Market', source:'Example', sourceUrl };
  const legacy = {...priced,id:'old',exchange:'NYSE',filingDate:null,legacyDateUnverified:true,expectedDate:'2026-07-01'};
  const {rows,total} = buildIssuanceSample([legacy,priced,priced,{...priced,id:'eur',currency:'EUR'},
    {...priced,id:'late',status:'unconfirmed'}, {...priced,id:'range',price:null,priceLow:4,priceHigh:8}],'us','first-day',now);
  assert.equal(total,37200000);
  assert.deepEqual(rows.map(row=>[row.label,row.tone,row.gain]),[['文件','nasdaq',null],['原预计','nyse',null]]);
});
