import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalStockHref,stockRoute,stockViewHref} from './stock-routing.js';

test('the earnings pathname fixes the view and legacy bookmarks retain their query context',()=>{
  assert.equal(stockRoute('/stocks','?view=earnings').view,'earnings');
  assert.equal(stockRoute('/stocks/earnings','?view=earnings').view,'earnings');
  assert.equal(stockRoute('/stocks/earnings','?view=companies').view,'earnings');
  assert.equal(canonicalStockHref('/stocks','?view=earnings&symbol=avgo&date=2026-12-09','#calendar'),'/stocks/earnings?symbol=avgo&date=2026-12-09#calendar');
  assert.equal(canonicalStockHref('/stocks/earnings','?view=earnings&symbol=avgo'),'/stocks/earnings?symbol=avgo');
  assert.equal(canonicalStockHref('/stocks/earnings','?symbol=avgo'),null);
  assert.equal(canonicalStockHref('/stocks','?view=companies&symbol=avgo'),'/stocks/companies/AVGO');
});

test('stock navigation preserves public URLs for companies and legacy recap',()=>{
  assert.equal(stockViewHref('earnings'),'/stocks/earnings');
  assert.equal(stockViewHref('earnings',{symbol:'MU',date:'2026-12-16'}),'/stocks/earnings?symbol=MU&date=2026-12-16');
  assert.equal(stockViewHref('companies',{symbol:'AVGO',tab:'earnings'}),'/stocks/companies/AVGO?tab=earnings');
  assert.equal(stockViewHref('sectors',{sector:'memory'}),'/stocks?view=sectors&sector=memory');
  assert.equal(stockViewHref('recap'),'/stocks?view=observations');
  assert.equal(stockRoute('/stocks','?view=companies&symbol=avgo').symbol,'AVGO');
  assert.equal(stockRoute('/stocks','?view=recap').view,'observations');
});

test('US macro has one indexable route and keeps existing bookmarks', () => {
  assert.equal(stockRoute('/stocks/macro','?view=news').view,'macro');
  assert.equal(stockRoute('/stocks','?view=macro').view,'macro');
  assert.equal(stockViewHref('macro'),'/stocks/macro');
  assert.equal(canonicalStockHref('/stocks','?view=macro&utm_source=guide','#calendar'),'/stocks/macro?utm_source=guide#calendar');
});


test('company deep links canonicalize the symbol and keep tabs, marketing parameters and fragments', () => {
  assert.equal(stockRoute('/stocks/companies/NVDA','?view=macro&symbol=MU&tab=earnings').view,'companies');
  assert.equal(stockRoute('/stocks/companies/nvda/','?symbol=MU&tab=earnings').symbol,'NVDA');
  assert.equal(stockRoute('/stocks/companies/NVDA','?tab=earnings').tab,'earnings');
  assert.equal(stockRoute('/stocks/companies/ARM').symbol,'ARM');
  assert.equal(stockViewHref('companies',{symbol:'nvda',tab:'news'}),'/stocks/companies/NVDA?tab=news');
  assert.equal(canonicalStockHref('/stocks','?view=companies&symbol=nvda&tab=news&utm_source=guide','#company'),'/stocks/companies/NVDA?tab=news&utm_source=guide#company');
  assert.equal(canonicalStockHref('/stocks/companies/nvda/','?symbol=MU&view=macro&tab=news','#detail'),'/stocks/companies/NVDA?tab=news#detail');
  assert.equal(canonicalStockHref('/stocks/companies/NVDA','?tab=earnings','#company'),null);
  assert.equal(stockViewHref('companies'),'/stocks?view=companies');
  assert.equal(stockViewHref('companies',{symbol:'UNKNOWN'}),'/stocks?view=companies&symbol=UNKNOWN');
  assert.equal(canonicalStockHref('/stocks','?view=companies&symbol=UNKNOWN'),null);
});
