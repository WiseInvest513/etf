import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {commonPositions,csvTable} from './hold-utils.js';
import {holdPages,holdSitemapEntries} from '../../scripts/hold/seo.mjs';
import {getStockCompanyPage} from '../../stocks-preview/company-seo.js';

test('common holdings require same period, positive ordinary positions and every selected fund',()=>{
  const companies=[{symbol:'A',holders:[{fundId:'one',reportDate:'2026-09-30',shares:5},{fundId:'two',reportDate:'2026-06-30',shares:5}]},{symbol:'B',holders:[{fundId:'one',reportDate:'2026-09-30',shares:5},{fundId:'two',reportDate:'2026-09-30',shares:3},{fundId:'three',reportDate:'2026-09-30',shares:0}]}];
  assert.deepEqual(commonPositions(companies,['one','two'],'2026-09-30').map(c=>c.symbol),['B']);
  assert.equal(commonPositions(companies,['one','two','three'],'2026-09-30').length,0);
});
test('CSV preserves unknown fields and amount ranges, neutralizing formula cells',()=>{
  const csv=csvTable(['金额','价格','文本'],[['$1,001–$15,000',null,'=SUM(A1)'],[0,0,'"quote"']]);
  assert.ok(csv.includes('"$1,001–$15,000","","\'=SUM(A1)"'));
  assert.ok(csv.includes('"0","0","""quote"""'));
});
test('actual company reverse index keeps missing quarters and independent evidence',async()=>{
  const index=JSON.parse(await readFile(new URL('../../public/hold/data/index.json',import.meta.url),'utf8'));
  const company=index.companies.find(c=>c.symbol==='NVDA');
  assert.ok(company.holders.length>5);
  for(const row of company.holders){assert.equal(row.kind,'STOCK');assert.ok(row.source||row.previousSource);if(!row.filingDate)assert.equal(row.shares,null);}
  assert.equal(index.funds.length,23);
  assert.ok(index.funds.some(f=>!f.comparable&&f.value===null));
  const chubb=index.companies.find(c=>c.symbol==='CB');
  assert.ok(chubb.holders.some(h=>h.fundId==='buffett'));
  assert.ok(chubb.holders.every(h=>h.cusip==='H1467J104'&&/CHUBB/.test(h.name)));
  const bad=new Set(['G0176J109','G65163100','57667L107','G6683N103']);
  assert.ok(index.companies.every(c=>c.holders.every(h=>!bad.has(h.cusip))));
  assert.equal(index.companies.find(c=>c.symbol==='NVDA').profileHref,getStockCompanyPage('NVDA').path);
  assert.equal(index.companies.find(c=>c.symbol==='CB').profileHref,null);
  for(const company of index.companies)assert.equal(company.profileHref,getStockCompanyPage(company.symbol)?.path || null,company.symbol);
});
test('public HOLD pages have unique canonical paths, source-rich HTML and matching sitemap',async()=>{
  const pages=await holdPages(),entries=await holdSitemapEntries();
  assert.equal(pages.length,new Set(pages.map(p=>p.path)).size);
  assert.deepEqual(pages.map(p=>p.path).sort(),entries.map(p=>p.route).sort());
  const home=pages.find(p=>p.path==='/hold');
  assert.match(home.heading,/名人持仓/);
  const directory=pages.find(p=>p.path==='/hold/institutions');
  assert.match(directory.heading,/机构持仓/);
  for(const id of ['buffett','duan','lilu']){
    const investor=pages.find(p=>p.path==='/hold/celebrities/'+id);
    const issuer=pages.find(p=>p.path==='/hold/institutions/'+id);
    assert.ok(home.body.includes(investor.path));
    assert.ok(directory.body.includes(issuer.path));
    assert.ok(issuer.body.includes(investor.path)&&investor.body.includes(issuer.path));
    assert.match(investor.body,/上季数量/);
    assert.equal(investor.structured.about['@type'],'Person');
    assert.equal(issuer.structured.about['@type'],'Organization');
    assert.notEqual(investor.description,issuer.description);
    assert.ok(investor.body.includes('anthology?person='+id));
  }
  const amzn=pages.find(p=>p.path==='/hold/companies/AMZN');
  assert.match(amzn.body,/AWS/);
  assert.match(amzn.description,/AMZN/);
  const nvda=pages.find(p=>p.path==='/hold/companies/NVDA');
  assert.match(nvda.body,/sec\.gov/);
  assert.ok(nvda.body.includes(`href="${getStockCompanyPage('NVDA').path}"`));
  assert.ok(pages.every(p=>p.body.includes('/anthology')));
  for(const id of ['buffett','duan','lilu'])assert.ok(pages.find(p=>p.path===`/hold/institutions/${id}`).body.includes(`https://www.wise-invest.org/anthology?person=${id}`));
  assert.ok(pages.find(p=>p.path==='/hold/institutions/citadel').body.includes('href="https://www.wise-invest.org/anthology"'));
  assert.ok(pages.every(p=>!p.body.includes('wise-hold.com')));
  const mag7=pages.find(p=>p.path==='/hold/mag7');
  assert.ok(!mag7.body.includes('href="/institutions/'));
  assert.ok(!mag7.body.includes('href="/hold/companies/9984.T"'));
  assert.match(mag7.body,/\/hold\/institutions\/buffett/);
});
test('HOLD rewrites leave data and avatar paths untouched',async()=>{
  const config=JSON.parse(await readFile(new URL('../../vercel.json',import.meta.url),'utf8'));
  const rules=config.rewrites.filter(r=>r.source.startsWith('/hold'));
  assert.equal(rules.length,3);
  assert.ok(rules.some(r=>r.source.includes(':view(')&&r.source.includes('institutions')));
  assert.ok(rules.some(r=>r.source.includes(':section(')&&r.source.includes('celebrities')));
  assert.ok(rules.some(r=>r.source==='/hold'&&r.destination==='/hold/index.html'));
  assert.ok(rules.every(r=>!r.source.includes(':path')&&!r.source.includes('data|')&&!r.source.includes('avatars|')));
});
