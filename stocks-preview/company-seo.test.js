import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from './taxonomy.json' with {type:'json'};
import {COMPANY_DIRECTORY,STOCK_COMPANIES} from './company-catalog.js';
import {STOCK_COMPANY_PAGES,getStockCompanyPage,stockCompanyPageFromPath,companyFallback} from './company-seo.js';

const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

test('SEO companies come from the actual primary and candidate taxonomy, without enlarging the visible primary directory', () => {
  const primarySymbols = new Set(catalog.sectors.flatMap(sector=>sector.primary_symbols));
  assert.deepEqual(COMPANY_DIRECTORY.map(company=>company.symbol),catalog.companies.filter(company=>primarySymbols.has(company.symbol)).map(company=>company.symbol));
  assert.equal(STOCK_COMPANIES.length,catalog.companies.length);
  assert.equal(STOCK_COMPANY_PAGES.length,catalog.companies.length);
  assert.equal(new Set(STOCK_COMPANY_PAGES.map(page=>page.path)).size,catalog.companies.length);
  assert.deepEqual(STOCK_COMPANY_PAGES.map(page=>page.symbol),catalog.companies.map(company=>company.symbol));
  assert.ok(STOCK_COMPANY_PAGES.every(page=>page.sector.sources.length && page.products.length));
  assert.equal(getStockCompanyPage('nvda').path,'/stocks/companies/NVDA');
  assert.equal(getStockCompanyPage('arm').primary,false);
  assert.equal(getStockCompanyPage('arm').observationStatus,'候选');
  assert.equal(getStockCompanyPage('UNKNOWN'),undefined);
  assert.equal(stockCompanyPageFromPath('/stocks/companies/nvda/').symbol,'NVDA');
  assert.equal(stockCompanyPageFromPath('/stocks/companies/NVDA/unknown'),undefined);
  assert.equal(stockCompanyPageFromPath('/stocks/companies/UNKNOWN'),undefined);
  assert.equal(stockCompanyPageFromPath('/stocks/companies'),undefined);
});

test('each company has source-backed useful fallback content, with candidate status and relevant primary research', () => {
  for (const page of STOCK_COMPANY_PAGES) {
    const html = companyFallback(page,'<nav>WiseTicks</nav>',escape);
    assert.ok(html.includes(escape(page.heading)));
    assert.ok(html.includes(escape(page.products[0].label)));
    assert.ok(html.includes(escape(page.sector.sources[0].url)));
    assert.ok(html.includes('/stocks/earnings'));
    assert.ok(html.includes(`${page.path}?tab=earnings`));
    if (!page.primary) assert.match(html,/候选观察/);
  }
  const micron = companyFallback(getStockCompanyPage('MU'),'',escape);
  assert.match(micron,/DRAM、NAND 和 NOR/);
  assert.match(micron,/micron-memory-business/);
  assert.match(micron,/https:\/\/www\.micron\.com\/products\/memory\/hbm/);
  const nvidia = companyFallback(getStockCompanyPage('NVDA'),'',escape);
  assert.match(nvidia,/nvidia-earnings-analysis/);
  assert.match(nvidia,/\/stocks\/companies\/AMD/);
});
