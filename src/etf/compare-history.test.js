import test from 'node:test';
import assert from 'node:assert/strict';
import { compareInstruments, commonCloses } from './compare-history.js';
import { closeArchive } from '../product/close-archive.js';

const selected=(...codes)=>compareInstruments(codes.map(code=>({code,_cat:'场内ETF',premium:999})));
const historyOf=code=>closeArchive(code,'2026-12-29').rows;

test('ETF comparison requires unique ETF selections and allows mixed indices for table only',()=>{
  assert.equal(selected('513300'),null);
  assert.equal(selected('513300','513300'),null);
  assert.equal(selected('513300','002891'),null);
  assert.equal(selected('513300','000000'),null);
  assert.equal(compareInstruments([{code:'513300'},{code:'159660',product_type:'fund'}]),null);
  const mixed=selected('513300','513500');
  assert.equal(mixed.length,2);
  assert.deepEqual(commonCloses(mixed,()=>assert.fail('mixed indices must not load charts')),[]);
});

test('dates are shared across series, latest quotes and unmatched tails stay out',()=>{
  const aligned=commonCloses(selected('513300','159660'),historyOf);
  assert.equal(aligned.length,90);
  assert.deepEqual(aligned.at(-1),{date:'2026-12-28',p513300:17.33,p159660:15.62});
  const lagged=commonCloses(selected('513300','513100'),historyOf);
  assert.equal(lagged.length,89);
  assert.deepEqual(lagged.at(-1),{date:'2026-12-25',p513300:18.8,p513100:20.39});
  const triple=commonCloses(selected('513300','513100','159660'),historyOf);
  assert.equal(triple.length,89);
  assert.ok(triple.every(row=>Object.keys(row).length===4));
});

test('exclude each non-comparable day for every series and suppress single-point plots',()=>{
  const instruments=selected('513300','159660');
  for(const bad of [{premium:null},{basis:'estimate'},{source:'different'},{code:'513100'}]){
    const points=commonCloses(instruments,code=>{
      const rows=historyOf(code).slice(-3);
      if(code==='513300') rows[2]={...rows[2],...bad};
      return rows;
    });
    assert.equal(points.length,2);
    assert.equal(points.at(-1).date,'2026-12-25');
  }
  assert.deepEqual(commonCloses(instruments,code=>historyOf(code).slice(-1)),[]);
});
