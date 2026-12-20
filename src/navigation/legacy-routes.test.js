import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LEGACY_ROUTES,legacyDestination} from './legacy-routes.js';
import {CRYPTO_VIEWS,activeSection} from '../platform/platform-model.js';
import {LEARNING_DIRECTIONS} from '../learn/learning-route-meta.js';

test('contracts live in Learning while old Web3 bookmarks redirect without changing other crypto views',()=>{
  assert.equal(legacyDestination('/crypto','?view=learn'),'/learn/futures');
  assert.equal(legacyDestination('/crypto','?view=analysis&asset=BTC'),null);
  assert.equal(activeSection('/learn/futures'),'学习');
  assert.deepEqual(CRYPTO_VIEWS.map(([key])=>key),['news','market','analysis']);
  assert.ok(LEARNING_DIRECTIONS.some(item=>item.path==='/learn/futures'));
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  assert.ok(config.redirects.some(item=>item.source==='/crypto'&&item.destination==='/learn/futures'&&item.has?.some(rule=>rule.key==='view'&&rule.value==='learn')));
  assert.ok(config.rewrites.some(item=>item.source==='/learn/futures'&&item.destination==='/learn/futures/index.html'));
});

test('retired screens without translated parameters use permanent deployed redirects',()=>{
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  for(const route of LEGACY_ROUTES.filter(item=>item.source!=='/today/etf-premium')){
    assert.ok(config.redirects.some(value=>value.source===route.source&&value.destination===route.destination&&value.permanent));
    assert.equal(config.rewrites.some(value=>value.source===route.source),false);
  }
});
test('index.html permanently redirects to the www home URL',()=>{
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  assert.ok(config.redirects.some(value=>value.source==='/index.html'&&value.destination==='https://www.wise-etf.com/'&&value.permanent));
});
test('old calculator links discard financial assumptions instead of retaining them in the new URL',()=>{
  assert.equal(legacyDestination('/export'),'/tools?view=query&kind=funds');
  assert.equal(legacyDestination('/chooser','?amount=5000&premium=15'),'/tools/cost');
  assert.equal(legacyDestination('/tools/','?view=cost&amount=5000'),'/tools/cost');
  assert.equal(legacyDestination('/tools','?view=entry'),'/tools/cost');
  assert.equal(legacyDestination('/tools','?view=query&index=nasdaq'),null);
  assert.equal(legacyDestination('/tools','?view=stocks'),null);
  assert.equal(legacyDestination('/tools/cost'),null);
  assert.equal(activeSection('/tools/cost'),'工具');
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  assert.ok(config.rewrites.some(item=>item.source==='/tools/cost'&&item.destination==='/tools/cost/index.html'));
  for(const view of ['cost','entry']){
    assert.ok(config.redirects.some(item=>item.source==='/tools'&&item.destination==='/tools/cost'&&item.permanent&&
      item.has?.some(rule=>rule.type==='query'&&rule.key==='view'&&rule.value===view)));
  }
  assert.equal(legacyDestination('/today/qdii-limits'),null);
  assert.equal(legacyDestination('/lazy'),'/learn/etf');
});
test('old earnings links redirect while other stock views retain their route',()=>{
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  const redirect=config.redirects.find(value=>value.source==='/stocks');
  assert.equal(redirect.destination,'/stocks/earnings');
  assert.equal(redirect.permanent,true);
  assert.deepEqual(redirect.has,[{type:'query',key:'view',value:'earnings'}]);
  assert.ok(config.rewrites.some(value=>value.source==='/stocks/earnings'&&value.destination==='/stocks/earnings/index.html'));
  assert.ok(config.rewrites.some(value=>value.source==='/stocks'&&value.destination==='/stocks/index.html'));
});
test('bare premium links permanently redirect and bookmarks with filters keep their state',()=>{
  const config=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
  const source='/today/etf-premium';
  const redirects=config.redirects.filter(item=>item.source===source);
  assert.deepEqual(redirects,[{
    source,
    missing:['q','category','direction','sort'].map(key=>({type:'query',key})),
    destination:legacyDestination(source),
    permanent:true,
  }]);
  assert.ok(config.rewrites.some(item=>item.source===source&&item.destination==='/today/etf-premium/index.html'));
  const premium=new URL(legacyDestination(source,'?category=sp500&direction=asc'),'https://www.wise-etf.com');
  assert.equal(premium.pathname,'/etf');
  assert.equal(premium.searchParams.get('sort'),'premium');
  assert.equal(premium.searchParams.get('q'),'标普');
  assert.equal(premium.searchParams.get('direction'),'asc');
  const custom=new URL(legacyDestination(source,'?q=159659&category=sp500&direction=desc&sort=name'),'https://www.wise-etf.com');
  assert.equal(custom.searchParams.get('q'),'159659');
  assert.equal(custom.searchParams.get('direction'),'desc');
  assert.equal(custom.searchParams.get('sort'),'premium');
  assert.equal(legacyDestination('/fund/019172'),null);
});
test('stock preview bookmarks open the integrated workspace with company and view state',()=>{
  for(const path of ['/stocks-preview','/stocks-preview/','/stocks/preview']){
    assert.equal(legacyDestination(path),'/stocks');
    assert.equal(legacyDestination(path,'?view=companies&symbol=MU&tab=earnings'),'/stocks?view=companies&symbol=MU&tab=earnings');
    assert.equal(legacyDestination(path,'?view=events&date=2026-12-09'),'/stocks?view=events&date=2026-12-09');
  }
});
