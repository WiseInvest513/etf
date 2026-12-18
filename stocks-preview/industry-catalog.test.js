import test from 'node:test';
import assert from 'node:assert/strict';
import snapshot from './industry-catalog.json' with {type:'json'};
import {INDUSTRIES,CHAIN_RELATIONS,CHAIN_AUDIT,companyProfileSymbol,companyIndustryRoles,relationsForModule} from './industry-catalog.js';
import {INDUSTRY_RELATIONS as previous} from './industry-data.js';

test('five source industries retain all modules, company identities and product mappings',()=>{
 assert.deepEqual(INDUSTRIES.map(i=>[i.id,i.modules.length,i.companies.length]),[
  ['ai_chip',7,91],['memory',4,53],['robotics',8,45],['commercial_space',8,40],['nuclear_fuel',8,58],
 ]);
 for(const industry of INDUSTRIES){
  const ids=new Set(industry.companies.map(c=>c.id));assert.equal(ids.size,industry.companies.length);
  for(const module of industry.modules){
   assert.ok(module.detail.watchMetrics.length && module.detail.invalidations.length);
   for(const id of module.companyIds)assert.ok(ids.has(id),`${industry.id}/${module.id}/${id}`);
   for(const product of module.products||[])for(const id of product.companyIds)assert.ok(ids.has(id),product.id);
  }
  for(const c of industry.companies){
   assert.ok(c.chainRole && c.products.length);
   for(const excluded of ['mentions','xTopics','marketCap','revenue','employees','relatedIds'])assert.equal(c[excluded],undefined);
  }
 }
 assert.equal(INDUSTRIES[0].modules.flatMap(m=>m.products).length,66);
});
test('all 28 evidence records resolve; previous nine are retained without changing attribution',()=>{
 assert.equal(CHAIN_RELATIONS.length,28);assert.equal(new Set(CHAIN_RELATIONS.map(r=>r.id)).size,28);
 assert.equal(CHAIN_AUDIT.filter(r=>r.migration==='retained').length,9);
 assert.equal(CHAIN_AUDIT.filter(r=>r.migration==='added').length,19);
 const companies=INDUSTRIES[0].companies;
 for(const relation of CHAIN_RELATIONS){
  assert.ok(companies.some(c=>c.id===relation.fromCompanyId));assert.ok(companies.some(c=>c.id===relation.toCompanyId));
  assert.equal(relation.evidenceId,relation.evidence.id);assert.match(relation.evidence.url,/^https:\/\//);assert.match(relation.evidence.date,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(['verified','reported','inference'].includes(relation.evidence.level));
 }
 for(const old of previous){
  const current=CHAIN_RELATIONS.find(r=>r.id===old.id);assert.ok(current);
  for(const key of ['label','product'])assert.equal(current[key],old[key]);
  for(const key of Object.keys(old.evidence))assert.deepEqual(current.evidence[key],old.evidence[key]);
  assert.equal(companies.find(c=>c.id===current.fromCompanyId).ticker,old.from);
  assert.equal(companies.find(c=>c.id===current.toCompanyId).ticker,old.to);
 }
 assert.ok(CHAIN_AUDIT.every(r=>r.changedFields.length===0));
 assert.ok(Object.values(snapshot.sourceSha256).every(hash=>/^[a-f0-9]{64}$/.test(hash)));
});
test('unlisted/source-only entities cannot open a quote; product participation never invents relationships',()=>{
 for(const industry of INDUSTRIES)for(const company of industry.companies)if(!company.ticker||company.ticker==='N/A'||company.ticker.includes('.'))assert.equal(companyProfileSymbol(company),null);
 const memory=INDUSTRIES.find(i=>i.id==='memory');
 assert.equal(relationsForModule(memory,memory.modules.find(m=>m.id==='hbm')).length,4);
 for(const module of memory.modules.filter(m=>m.id!=='hbm'))assert.deepEqual(relationsForModule(memory,module),[]);
 for(const industry of INDUSTRIES.slice(2))for(const module of industry.modules)assert.deepEqual(relationsForModule(industry,module,true),[]);
 assert.ok(companyIndustryRoles('NVDA').some(r=>r.industry.id==='ai_chip'));
 assert.ok(companyIndustryRoles('CCJ').some(r=>r.industry.id==='nuclear_fuel'));
});
