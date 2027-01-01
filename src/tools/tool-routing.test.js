import test from 'node:test';
import assert from 'node:assert/strict';
import { fundListAction, toolEntry } from './tool-routing.js';

test('index-list quota actions preselect the same public index and preserve ETF and other actions',()=>{
  for(const index of ['nasdaq','sp500']){
    const {href,label}=fundListAction(index);
    assert.equal(href,'/today/qdii-limits?index='+index);
    assert.equal(toolEntry(href.slice(href.indexOf('?')),'limits').seed.index,index);
    assert.match(label,index==='nasdaq'?/纳指/:/标普/);
  }
  assert.equal(fundListAction('active').href,'/tools?view=query&kind=funds');
  assert.equal(fundListAction('etf').href,'/etf?sort=premium&direction=desc');
});

test('learning links select the public purchase category without restoring private inputs', () => {
  for (const category of ['stocks', 'crypto', 'indices']) {
    const parsed = toolEntry(`?view=paths&category=${category}&amount=12000&account=private`);
    assert.deepEqual(parsed, { selected: 'paths', seed: { category }, search: `?view=paths&category=${category}` });
    assert.deepEqual(toolEntry(parsed.search), parsed);
  }
  assert.deepEqual(toolEntry('?view=paths&category=unrecognized'), { selected: 'paths', seed: null, search: '?view=paths' });
  assert.equal(toolEntry('?view=stocks&category=crypto').seed, null);
  assert.equal(toolEntry('?view=stocks&category=crypto').search, '?view=stocks');
});

test('legacy public tool links open their requested workspace and query scope',()=>{
  assert.equal(toolEntry('?view=cost').selected,'entry');
  assert.equal(toolEntry('?view=compare').selected,'compare');
  assert.deepEqual(toolEntry('?view=query&kind=funds').seed,{mode:'quota',index:'all'});
  assert.deepEqual(toolEntry('?view=query&kind=etfs&index=sp500').seed,{mode:'premium',index:'sp500'});
});

test('the canonical cost tool defaults to entry costs and discards every URL input',()=>{
  const expected = { selected: 'entry', seed: null, search: '' };
  assert.deepEqual(toolEntry('', 'cost'), expected);
  assert.deepEqual(toolEntry('?view=compare&index=nasdaq&amount=90000&premium=15', 'cost'), expected);
});
test('personal parameters and unknown choices never survive tool URLs',()=>{
  const parsed=toolEntry('?view=cost&amount=98765&premium=15&years=8');
  assert.equal(parsed.search,'?view=cost');assert.equal(parsed.seed,null);
  assert.equal(toolEntry('?amount=77').search,'');
  assert.equal(toolEntry('?view=evil&kind=secret').selected,'paths');
  assert.equal(toolEntry('?view=constructor').selected,'paths');
});

test('the DCA direct link accepts the view and removes all entered amounts and assumptions', () => {
  assert.deepEqual(toolEntry('?view=dca&monthlyContribution=100&initialPrincipal=500&years=15&annualReturn=6&target=1000000'), {
    selected: 'dca',
    seed: null,
    search: '?view=dca',
  });
});

test('the independent quota landing preserves its index without extra view parameters', () => {
  const entry = toolEntry('?index=sp500&view=cost&kind=etfs&amount=10000', 'limits');
  assert.equal(entry.selected, 'availability');
  assert.equal(entry.seed.mode, 'quota');
  assert.equal(entry.seed.index, 'sp500');
  assert.equal(entry.search, '?index=sp500');
  assert.deepEqual(toolEntry(entry.search, 'limits'), entry);

  assert.equal(toolEntry('', 'limits').seed.index, 'all');
  assert.equal(toolEntry('?category=sp500&index=all', 'limits').search, '');
  assert.equal(toolEntry('?category=unknown&status=private&sort=private', 'limits').search, '');
});

test('the quota landing resolves old public category and status bookmarks', () => {
  const entry = toolEntry('?category=sp500_passive&status=limited&sort=limit&direction=desc', 'limits');
  assert.deepEqual(entry.seed, {
    mode: 'quota',
    index: 'sp500',
    status: 'limited',
    sort: { key: 'daily_limit', direction: 'desc' },
  });
  assert.equal(entry.search, '?index=sp500&status=limited&sort=daily_limit&direction=desc');
  assert.deepEqual(toolEntry(entry.search, 'limits'), entry);

  const active = toolEntry('?category=us_active&sort=status&direction=asc', 'limits');
  assert.equal(active.seed.index, 'us_active');
  assert.deepEqual(active.seed.sort, { key: 'subscription_status', direction: 'desc' });
  assert.deepEqual(toolEntry(active.search, 'limits'), active);
  assert.equal(toolEntry('?status=stale&direction=desc', 'limits').search, '?status=stale');
});

test('only an explicit limits change history can preselect resumed subscriptions', () => {
  for (const index of ['nasdaq','sp500','all']) {
    const entry = toolEntry('?change=resume&history=changes&index='+index, 'limits');
    assert.equal(entry.seed.index, index);
    assert.equal(entry.seed.status, 'all');
    assert.equal(entry.seed.change, 'resume');
    assert.equal(entry.seed.changes, true);
    assert.deepEqual(toolEntry(entry.search, 'limits'), entry);
  }
  const active = toolEntry('?category=us_active&status=limited&history=changes&change=resume', 'limits');
  assert.equal(active.seed.status, 'limited');
  assert.equal(active.seed.change, 'resume');
  assert.equal(active.seed.index, 'us_active');
  for(const search of ['', '?status=open', '?history=unknown', '?index=nasdaq']) {
    assert.deepEqual(toolEntry(search+(search?'&':'?')+'change=resume','limits'),toolEntry(search,'limits'));
  }
  for(const value of ['','unknown','open','pause','RESUME']) {
    assert.deepEqual(toolEntry('?history=changes&change='+value,'limits'),toolEntry('?history=changes','limits'));
  }
  assert.deepEqual(toolEntry('?view=query&history=changes&change=resume'),toolEntry('?view=query'));
});
