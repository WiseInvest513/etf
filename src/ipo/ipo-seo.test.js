import assert from 'node:assert/strict';
import test from 'node:test';
import { getIpoDetailPages, ipoDetailPath, ipoRecordStatus, ipoStatusLabel } from './ipo-seo.js';
import { ipoFallback } from './ipo-prerender.js';
import { ipoPageLastmod } from '../../scripts/ipo-seo-data.mjs';

const hkOffer = {
  id: '09875', symbol: '09875', name: '教学测试发行人', status: 'subscription',
  applyDate: '2026-12-18', applyEndDate: '2026-12-23', expectedPricingDate: '2026-12-24',
  expectedDate: '2026-12-29', expectedDateKind: 'listing', priceLow: 25, priceHigh: 32,
  lotSize: 100, lotSizeBasis: '招股章程最低申请股数', currency: 'HKD',
  source: '测试来源', sourceUrl: 'https://example.test/prospectus.pdf', sourceKind: 'official',
};

test('a source-backed offering keeps its detail as subscription and listing expectations pass', () => {
  const onDeadline = new Date('2026-12-23T12:00:00Z');
  const afterDeadline = new Date('2026-12-24T12:00:00Z');
  const afterListing = new Date('2026-12-30T12:00:00Z');
  assert.equal(ipoRecordStatus('hk', hkOffer, onDeadline), 'subscription');
  assert.equal(ipoRecordStatus('hk', hkOffer, afterDeadline), 'upcoming');
  assert.equal(ipoStatusLabel('hk', hkOffer, afterDeadline), '申购已截止，预计上市');
  assert.equal(ipoStatusLabel('hk', { ...hkOffer, status: 'upcoming' }, afterDeadline), '申购已截止，预计上市');
  const snapshots = { hk: { market: 'hk', records: [hkOffer] } };
  assert.equal(getIpoDetailPages(snapshots, afterDeadline)[0].path, '/ipo/hk/09875');
  assert.equal(ipoRecordStatus('hk', hkOffer, afterListing), 'unconfirmed');
  assert.equal(ipoStatusLabel('hk', hkOffer, afterListing), '申购已截止，上市待确认');
  assert.equal(ipoDetailPath('hk', hkOffer, afterListing), '/ipo/hk/09875');
  const [expired] = getIpoDetailPages(snapshots, afterListing);
  assert.equal(expired.path, '/ipo/hk/09875');
  assert.equal(expired.title.match(/申购.*?截止/g)?.length, 1);
  assert.match(expired.description, /申购已截止，上市待确认/);
  assert.equal(ipoDetailPath('hk', { ...hkOffer, sourceKind: 'aggregated' }, afterListing), '/ipo/hk/09875');
  assert.equal(ipoDetailPath('hk', { ...hkOffer, applyDate: null, applyEndDate: null }, afterListing), '/ipo/hk/09875');
});

test('placeholder ticker values cannot create indexable IPO pages', () => {
  for (const symbol of ['TBD', 'N/A', 'UNKNOWN', '--', '', '待确认']) {
    const record = { ...hkOffer, id: `placeholder-${symbol.length}`, symbol, status: 'priced', pricingDate: '2026-12-16' };
    assert.equal(ipoDetailPath('us', record), null);
  }
  assert.equal(ipoDetailPath('us', { ...hkOffer, symbol: 'ABC', status: 'priced', pricingDate: '2026-12-16' }), '/ipo/us/09875');
  assert.equal(ipoDetailPath('hk', { ...hkOffer, symbol: '00000', status: 'priced', pricingDate: '2026-12-16' }), null);
});

test('legacy price category records do not imply historical listing or actual pricing dates', () => {
  const record = { id: '123', symbol: 'ABC', name: 'Example IPO', status: 'priced', source: 'Test source', sourceUrl: 'https://example.test/ipo', price: 12, currency: 'USD', expectedDate: '2026-06-20', expectedDateKind: 'pricing', legacyDateUnverified: true };
  const now = new Date('2026-12-18T12:00:00Z');
  const snapshots = { us: { market: 'us', status: 'stale', records: [record] } };
  const page = getIpoDetailPages(snapshots, now)[0];
  assert.equal(ipoStatusLabel('us', record, now), '定价分类记录（实际日期待核实）');
  assert.match(page.title, /原预计定价 2026-06-20/);
  assert.match(page.description, /原预计定价 2026-06-20/);
  const html = ipoFallback(page, snapshots, '');
  assert.match(html, /原预计定价 2026-06-20/);
  assert.doesNotMatch(html, /上市日期 2026-06-20/);
});

test('a documented minimum application quantity stays distinct from a board lot', () => {
  for (const offer of [hkOffer, { ...hkOffer, lotSize: null, lotSizeBasis: null, minApplicationShares: 100 }]) {
    const record = { ...offer, status: 'priced', pricingDate: '2026-12-16' };
    const snapshots = { hk: { market: 'hk', status: 'ok', records: [record] } };
    const page = getIpoDetailPages(snapshots)[0];
    const html = ipoFallback(page, snapshots, '');
    assert.match(html, /<dt>最低申请股数<\/dt><dd>100 股<\/dd>/);
    assert.doesNotMatch(html, /<dt>每手股数<\/dt>/);
  }
});

test('history sitemap date reflects material changes to actually listed records', () => {
  const snapshots = { us: { market: 'us', materialUpdatedAt: '2026-12-17', attemptedAt: '2026-12-18', records: [
    { status: 'listed', listingDate: '2026-05-01', updatedAt: '2026-05-02' },
    { status: 'priced', updatedAt: '2026-12-17' },
  ] } };
  assert.equal(ipoPageLastmod({ path: '/ipo/history' }, snapshots), '2026-05-02');
  assert.equal(ipoPageLastmod({ path: '/ipo/us' }, snapshots), '2026-12-17');
});

test('historical fallback uses the same inclusive flat and dated HK first-day samples as the chart', () => {
  const base = {...hkOffer,status:'listed',listingDate:'2020-12-28',firstDayAsOf:'2020-12-28',firstDaySourceUrl:'https://example.test/daily'};
  const hk = {market:'hk', records:[{...base,firstDayGain:2},{...base,firstDayGain:0},{...base,firstDayAsOf:'2020-12-29',firstDayGain:234}]};
  const html = ipoFallback({path:'/ipo/history'},{hk,cn:{market:'cn',records:[]},us:{market:'us',records:[]}},'');
  assert.match(html,/首日样本 2 只，1 只上涨、1 只平盘、0 只破发/);
  assert.match(html,/打新胜率 50.00%/);
  assert.doesNotMatch(html,/234%/);
});

test('dated IPOs remain addressable through expiry, incomplete follow-up and confirmed listing', () => {
  const future = new Date('2040-02-01T12:00:00Z');
  for (const [market, symbol] of [['cn','301698'],['cn','920316'],['hk','09875'],['us','ABC']]) {
    const id = market === 'us' ? 'deal-abc' : symbol;
    const record = { id, symbol, name:'测试发行人', status:'upcoming', source:'测试快照',
      sourceUrl:'https://example.test/issue', sourceKind:'aggregated', sharesOffered:1000,
      ...(market === 'us' ? {expectedDate:'2026-12-24',expectedDateKind:'pricing'} :
        {applyDate:'2026-12-22',applyEndDate:'2026-12-23'}) };
    const path = '/ipo/'+market+'/'+id;
    for (const item of [record, {...record, status:'unconfirmed'}, {...record, status:'listed',listingDate:'2027-01-03'}]) {
      const snapshots = { [market]:{market,status:'stale',records:[item]} };
      const [page] = getIpoDetailPages(snapshots,future);
      assert.equal(page.path,path);
      if(item.status!=='listed'){
        assert.match(page.description,/待确认/);
        assert.doesNotMatch(page.title,/已确认上市|首日上涨/);
      } else assert.match(page.description,/首个交易日 2027-01-03/);
    }
    for(const invalid of [{sourceUrl:'javascript:void(0)'},{sharesOffered:null},{applyDate:null,applyEndDate:null,expectedDate:null}]) {
      assert.equal(ipoDetailPath(market,{...record,...invalid}),null);
    }
  }
});

test('a partial import cannot remove past URLs from the published sitemap', async () => {
  const { assertIpoContinuity } = await import('../../scripts/generate_sitemap.mjs');
  const urls = ['/ipo/cn/301698','/ipo/us/a-123','/ipo/hk/09875'].map(path =>
    '<url><loc>https://www.wise-etf.com' + path + '</loc></url>');
  const old = urls.join('') + '<loc>https://www.wise-etf.com/other</loc>';
  assert.doesNotThrow(() => assertIpoContinuity(old,urls.join('')));
  for (const url of urls) {
    assert.throws(() => assertIpoContinuity(old,old.replace(url,'')), /IPO 详情页缺失 1 个/);
  }
});
