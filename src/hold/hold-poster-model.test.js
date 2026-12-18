import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stats,select} from './holdings-model.js';
import {filteredShareUrl,posterReport} from './hold-poster-model.js';

async function readFund(id){
  return JSON.parse(await readFile(new URL('../../public/hold/data/'+id+'.json',import.meta.url),'utf8'));
}
function makeReport(fund,kind='STOCK'){
  const summary=stats(fund.current,fund.previous,kind);
  return posterReport({fund,kind,rows:summary.rows,summary});
}
test('poster groups use all positions, exclude the top ten and rank both quarters before truncation',async()=>{
  const fund=await readFund('duquesne');
  const {top,stats:summary,outsideTopActivity:groups,highlights}=makeReport(fund);
  assert.deepEqual(top,summary.rows.filter(row=>row.value>0).slice(0,10));
  assert.ok(highlights.length<=3);
  const keys=new Set(top.map(r=>r.key));
  for(const [state,group] of Object.entries(groups)){
    const outside=summary.rows.filter(r=>r.state===state&&!keys.has(r.key));
    const peak=r=>Math.max(r.value,r.priorValue);
    assert.equal(group.count,outside.length);
    assert.deepEqual(group.rows,outside.sort((a,b)=>peak(b)-peak(a)).slice(0,6));
  }
  if(fund.currentReportDate==='2026-09-30'){
    assert.deepEqual(highlights.map(r=>r.cusip),['632307104','G7997R103','874039100']);
    assert.deepEqual([groups.new.count,groups.increase.count,groups.decrease.count,groups.exit.count],[17,9,12,43]);
  }
});
test('person highlights respect the selected kind and do not borrow stock totals for options',async()=>{
  const fund=await readFund('duan');
  const report=makeReport(fund);
  if(fund.currentReportDate==='2026-09-30')assert.deepEqual(report.highlights.map(r=>r.ticker),['NVDA','AAPL','TSLA']);
  for(const kind of ['CALL','PUT','PRN','WARRANT']){
    const {highlights,stats:summary,top}=makeReport(fund,kind);
    assert.ok([...highlights,...top].every(r=>r.kind===kind));
    assert.equal(summary.count,select(fund.current,kind).length);
  }
});
test('missing quarters cannot become new or exited holdings in a shared image',async()=>{
  const fund=await readFund('duan');
  for(const missing of ['previous','current']){
    const report=makeReport({...fund,[missing]:null});
    assert.equal(report.highlights.length,0);
    for(const group of Object.values(report.outsideTopActivity)){
      assert.equal(group.count,null);
      assert.deepEqual(group.rows,[]);
    }
    assert.equal(report.stats[missing==='current'?'value':'priorValue'],null);
  }
});
test('confidential filing differences are not counted as purchases or sales',async()=>{
  const fund=await readFund('buffett');
  const report=makeReport({...fund,current:{...fund.current,confidential:true},previous:{...fund.previous,confidential:true}});
  const {outsideTopActivity:groups,stats:summary,top}=report;
  assert.equal(groups.new.count,0);
  assert.equal(groups.exit.count,0);
  for(const state of ['omitted','disclosed']){
    assert.equal(groups[state].count+top.filter(r=>r.state===state).length,summary.counts[state]);
  }
});

test('page shares preserve comparison selections and repeated funds without copying unrelated parameters',()=>{
  const base='https://www.wise-etf.com/hold/';
  const search='?fund=buffett&fund=duan&security=NVDA&scope=all&sort=weight&utm_source=abc&return=%2Fsecret';
  assert.equal(filteredShareUrl(base+'common',search),base+'common?fund=buffett&fund=duan&scope=all&security=NVDA&sort=weight');
  assert.equal(filteredShareUrl(base+'companies','?focus=AMZN&fund=duan'),base+'companies?focus=AMZN');
  const filters='?company=AMZN&mode=weight&sort=GOOGL&fund=duan';
  assert.equal(filteredShareUrl(base+'mag7',filters+'&focus=unrelated'),base+'mag7'+filters);
  assert.equal(filteredShareUrl(base+'celebrities/duan?kind=PUT',search),base+'celebrities/duan?kind=PUT');
  assert.equal(filteredShareUrl(base+'companies/AMZN',search),base+'companies/AMZN');
});
