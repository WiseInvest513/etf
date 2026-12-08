import test from 'node:test';
import assert from 'node:assert/strict';
import {earningsFollowup,earningsChecklist} from './earnings-followup-model.js';
import {companyBusinessTerms,matchEarningsResources,businessTermUrl,officialBusinessResource} from './earnings-resource-model.js';

test('resources require published public access and an explicit company or business match',()=>{
  const base={kind:'company',status:'published',access:'public',url:'https://www.wise-invest.org/articles/example'};
  const items=[
    {...base,id:'other',symbols:['MSFT']},
    {...base,id:'draft',symbols:['MU'],status:'draft'},
    {...base,id:'private',symbols:['MU'],access:'vip'},
    {...base,id:'sector',kind:'industry',productIds:['memory_1']},
    {...base,id:'company',symbols:['MU']},
    {...base,id:'outside',symbols:['MU'],url:'https://www.wise-invest.org.example.org/'},
  ];
  assert.deepEqual(matchEarningsResources('mu',['memory_1'],items).map(item=>[item.id,item.match]),[['company','company'],['sector','industry']]);
  assert.deepEqual(matchEarningsResources('UNKNOWN',[],items),[]);
});
test('product methods respond to the research question and are never tagged company analysis',()=>{
  const defaultRows=matchEarningsResources('WDC');
  const overlap=matchEarningsResources('WDC',[],undefined,['overlap','fund-exposure','price-nav']);
  assert.equal(defaultRows[0].id,'fund-selection');
  assert.equal(overlap[0].id,'overlapping-holdings');
  assert.ok(overlap.every(item=>item.match==='method'));
  assert.equal(officialBusinessResource('UNKNOWN'),null);
});
test('each linked profile prioritizes its own public historical case',()=>{
  for(const [symbol,slug] of Object.entries({NVDA:'nvidia-earnings-analysis',MU:'micron-memory-business',AVGO:'broadcom-business-model',MSFT:'microsoft-ai-capex'})){
    const [entry]=matchEarningsResources(symbol);
    assert.equal(entry.match,'company');
    assert.deepEqual(entry.symbols,[symbol]);
    assert.equal(entry.url,`https://www.wise-invest.org/articles/us-stocks/${slug}`);
    assert.ok(entry.casePeriod);
  }
});
test('business terms match explicit symbols across sectors and retain a precise route',()=>{
  const sectors=[{id:'memory',label:'存储',products:[{id:'memory_1',company_symbols:['MU']},{id:'memory_2',company_symbols:['WDC']}]},
    {id:'other',label:'其他',products:[{id:'other_1',company_symbols:['MU']}]}];
  const rows=companyBusinessTerms('mu',sectors);
  assert.deepEqual(rows.map(item=>item.id),['memory_1','other_1']);
  assert.equal(businessTermUrl(rows[0]),'/stocks?view=sectors&sector=memory&product=memory_1');
  assert.deepEqual(companyBusinessTerms('UNKNOWN',sectors),[]);
});
test('unknown companies use the supplied sector or general questions without inventing a company match',()=>{
  assert.match(earningsFollowup('MU')[0].next,/HBM/);
  assert.match(earningsFollowup('AVGO')[0].next,/定制加速器/);
  assert.match(earningsFollowup('UNKNOWN','memory')[0].next,/下一季继续核对/);
  assert.doesNotMatch(earningsFollowup('UNKNOWN')[0].next,/HBM|Azure/);
  assert.equal(earningsFollowup('constructor').length,3);
});
test('copied checklist preserves disclosure dates and separates actuals, guidance and consensus',()=>{
  const text=earningsChecklist({symbol:'MU',related:[{name:'测试基金',code:'000001',weight:0,reportDate:'2025-09-30'}],fundScope:'仅检索可见范围。'});
  assert.match(text,/本季实际：____/);
  assert.match(text,/公司下一季指引/);
  assert.match(text,/市场一致预期/);
  assert.match(text,/0\.00%；持仓报告期 2025-09-30/);
  assert.match(text,/不是你的个人持仓/);
  assert.match(text,/官方公布日程后填写日期：____/);
});
