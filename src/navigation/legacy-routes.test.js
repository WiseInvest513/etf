import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LEGACY_ROUTES,legacyDestination} from './legacy-routes.js';

test('each retired screen has one permanent deployed redirect and no competing rewrite',()=>{
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  for(const route of LEGACY_ROUTES){
    assert.ok(config.redirects.some(value=>value.source===route.source&&value.destination===route.destination&&value.permanent));
    assert.equal(config.rewrites.some(value=>value.source===route.source),false);
  }
  assert.equal(config.crons.length,14);
});
test('old calculator links discard financial assumptions instead of retaining them in the new URL',()=>{
  assert.equal(legacyDestination('/chooser','?amount=8888&years=20&return=30&premium=8'),'/tools?view=cost');
  assert.equal(legacyDestination('/export'),'/tools?view=query&kind=funds');
  assert.equal(legacyDestination('/lazy/'),'/learn/etf');
});
test('public quota filters and premium index context survive old bookmarks',()=>{
  const destination=new URL(legacyDestination('/today/qdii-limits','?category=nasdaq_passive&status=limited&amount=999'), 'https://www.wise-etf.com');
  assert.equal(destination.searchParams.get('category'),'nasdaq_passive');assert.equal(destination.searchParams.get('status'),'limited');assert.equal(destination.searchParams.has('amount'),false);
  const premium=new URL(legacyDestination('/today/etf-premium','?category=sp500&direction=asc'),'https://www.wise-etf.com');
  assert.equal(premium.pathname,'/etf');assert.equal(premium.searchParams.get('q'),'标普');assert.equal(premium.searchParams.get('direction'),'asc');
  assert.equal(legacyDestination('/fund/019172'),null);
});
test('stock preview bookmarks open the integrated workspace with company and view state',()=>{
  for(const path of ['/stocks-preview','/stocks-preview/','/stocks/preview']){
    assert.equal(legacyDestination(path),'/stocks');
    assert.equal(legacyDestination(path,'?view=companies&symbol=MU&tab=earnings'),'/stocks?view=companies&symbol=MU&tab=earnings');
    assert.equal(legacyDestination(path,'?view=events&date=2026-12-09'),'/stocks?view=events&date=2026-12-09');
  }
});
