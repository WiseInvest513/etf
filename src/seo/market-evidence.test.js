import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyIpoSnapshot, verifyPublicRules } from '../../scripts/market-evidence.mjs';
import { loadDailySnapshot } from '../../scripts/load-daily-snapshot.mjs';

test('A failed section does not delete the other public daily board', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({funds:{data:[{code:'000001'}]}}));
  const result = await loadDailySnapshot();
  assert.equal(result.reason,'partial_payload');
  assert.equal(result.funds.data.length,1);
  assert.equal(result.etfs.status,'unavailable');
});

test('Only confirmed listing-day evidence counts, even with newer supplements',()=>{
  const updatedAt='2025-01-01', partialUpdatedAt='2025-01-08', html=updatedAt+' '+partialUpdatedAt;
  const row={id:'sample',market:'us',currency:'USD',status:'listed',listingDate:updatedAt,source:'source',sourceUrl:'https://example.com/'};
  const snapshot={market:'us',updatedAt,partialUpdatedAt,records:[row],status:'stale'};
  const result=verifyIpoSnapshot(snapshot,html);
  assert.equal(result.firstDaySamples,0);
  assert.equal(result.listed,1);
  assert.equal(result.undated,1);
  assert.equal(result.stale,true);
  assert.throws(()=>verifyIpoSnapshot(snapshot,partialUpdatedAt));
  for(const records of [[row,row],[{...row,sourceUrl:null}],[{...row,firstDayGain:0,firstDayAsOf:partialUpdatedAt}]])
    assert.throws(()=>verifyIpoSnapshot({...snapshot,records},html));
});

test('Public catalogue cannot be disallowed or replaced by the front page',()=>{
  const base='https://www.wise-etf.com', urls=[base+'/ipo'];
  const rules='User-agent: *\nAllow: /\nDisallow: /api/\nAllow: /api/market/macro$\nAllow: /api/market/earnings-calendar$\nAllow: /api/market/earnings-results$\nDisallow: /admin\nDisallow: /login\nDisallow: /qdii\nSitemap: '+base+'/sitemap.xml';
  verifyPublicRules(rules,{rewrites:[]},base,urls);
  assert.throws(()=>verifyPublicRules(rules+'\nDisallow: /ipo',{rewrites:[]},base,urls));
  assert.throws(()=>verifyPublicRules(rules,{rewrites:[{source:'/:path*',destination:'/index.html'}]},base,urls));
  assert.throws(()=>verifyPublicRules(rules+'\nAllow: /api/',{rewrites:[]},base,urls));
  assert.throws(()=>verifyPublicRules(rules+'\nAllow: /api/cron/macro$',{rewrites:[]},base,urls));
  assert.throws(()=>verifyPublicRules(rules.replace('earnings-calendar$','earnings-calendar'),{rewrites:[]},base,urls));
  assert.throws(()=>verifyPublicRules(rules.replace('Allow: /api/market/macro$\n',''),{rewrites:[]},base,urls));
});
