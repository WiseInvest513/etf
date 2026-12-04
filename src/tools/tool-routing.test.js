import test from 'node:test';
import assert from 'node:assert/strict';
import { toolEntry } from './tool-routing.js';

test('legacy public tool links open their requested workspace and query scope',()=>{
  assert.equal(toolEntry('?view=cost').selected,'entry');
  assert.equal(toolEntry('?view=compare').selected,'compare');
  assert.deepEqual(toolEntry('?view=query&kind=funds').seed,{mode:'quota',index:'all'});
  assert.deepEqual(toolEntry('?view=query&kind=etfs&index=sp500').seed,{mode:'premium',index:'sp500'});
});
test('personal parameters and unknown choices never survive tool URLs',()=>{
  const parsed=toolEntry('?view=cost&amount=98765&premium=15&years=8');
  assert.equal(parsed.search,'?view=cost');assert.equal(parsed.seed,null);
  assert.equal(toolEntry('?amount=77').search,'');
  assert.equal(toolEntry('?view=evil&kind=secret').selected,'paths');
});
