import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {money,compare,quarter} from './holdings-model.js';
import {num} from './hold-utils.js';

test('Buffett cases cite original reports and track the entire stock filing even outside the top ten',async t=>{
  // Transform the real JSX without opening a listener or starting the API.
  const vite=await createServer({configFile:false,logLevel:'silent',appType:'custom',
    server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
  t.after(()=>vite.close());
  const {BuffettRecords}=await vite.ssrLoadModule('/src/hold/BuffettRecords.jsx');
  const fund=JSON.parse(await readFile(new URL('../../public/hold/data/buffett.json',import.meta.url),'utf8'));
  const render=f=>renderToStaticMarkup(createElement(BuffettRecords,{fund:f}));
  const html=render(fund);
  assert.equal((html.match(/<article /g)||[]).length,4);
  assert.equal((html.match(/berkshirehathaway\.com\/letters\/2022ltr\.pdf/g)||[]).length,2);
  assert.ok(html.includes('/000108131625000010/bhe-20250331.htm'));
  assert.ok(html.includes('截至 2025-03-31'));
  assert.ok(!html.includes('/hold/companies/1211.HK'));
  assert.equal(render({...fund,id:'duan'}),'');
  assert.ok(render({...fund,current:null}).includes('暂无本季报告'));
  assert.ok(!render({...fund,current:null}).includes('连续两季持有'));
  if(fund.current){
    assert.ok(html.includes(quarter(fund.currentReportDate)));
    assert.ok(html.includes(fund.current.sources[0].url));
    const rows=compare(fund.current,fund.previous,'STOCK');
    for(const row of rows.filter(r=>['AAPL','AXP','KO'].includes(r.ticker))){
      assert.ok(html.includes('/hold/companies/'+row.ticker));
      if(row.state!=='omitted')assert.ok(html.includes(money(row.value)));
    }
    const apple=rows.find(r=>r.ticker==='AAPL');
    if(apple?.state==='unchanged')assert.ok(html.includes(num(apple.shares)+' 股苹果'));
    if(apple?.value){
      const holdings=fund.current.holdings.map(row=>row.key===apple.key?{...row,value:1}:row);
      const reduced=render({...fund,current:{...fund.current,holdings}});
      assert.ok(reduced.includes('<strong>$1</strong>'));
      assert.ok(!reduced.includes('<strong>'+money(apple.value)+'</strong>'));
    }
  }
});
