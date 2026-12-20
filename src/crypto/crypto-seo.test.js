import test from 'node:test';
import assert from 'node:assert/strict';
import { CRYPTO_ASSET_PAGES, cryptoAssetPageFromPath, cryptoAssetFallback, getCryptoAssetPage } from './crypto-seo.js';

test('the asset registry gives each fully supported analysis its own exact path and metadata', () => {
  for (const page of CRYPTO_ASSET_PAGES) {
    assert.equal(getCryptoAssetPage(page.symbol.toLowerCase()), page);
    assert.equal(cryptoAssetPageFromPath(page.path.toUpperCase()), page);
    assert.equal(page.path, `/crypto/${page.symbol.toLowerCase()}`);
    assert.ok(page.heading.includes(page.symbol) && page.title.includes(page.name));
    assert.ok(page.description.includes(`${page.symbol}/USDT`));
  }
  for (const key of ['symbol', 'path', 'title', 'heading', 'description', 'context']) {
    assert.equal(new Set(CRYPTO_ASSET_PAGES.map(page => page[key])).size, CRYPTO_ASSET_PAGES.length);
  }
  for (const path of ['/crypto', '/crypto/NOTAREALCOIN', '/crypto/btc/topic', '/other/btc', '/crypto/btc?view=analysis']) {
    assert.equal(cryptoAssetPageFromPath(path), undefined);
  }
  assert.equal(getCryptoAssetPage('NOTAREALCOIN'), undefined);
  assert.equal(getCryptoAssetPage(null), undefined);
});

test('independent static entries explain the live analysis sources and preserve peer navigation', () => {
  const escape = value => String(value).replaceAll('&', '&amp;');
  for (const page of CRYPTO_ASSET_PAGES) {
    const html = cryptoAssetFallback(page, '<nav>主导航</nav>', escape);
    for (const value of [page.heading, page.context, `${page.symbol}/USDT`, 'Binance Spot', 'EMA200', '关键价格区域', '资金费率', 'OKX', 'Bybit', 'EquationNews', '未平仓量', '24 小时清算', 'data', `href="/crypto?coin=${page.symbol}"`]) {
      assert.ok(html.includes(value), `Missing ${value} in ${page.path}`);
    }
    for (const peer of CRYPTO_ASSET_PAGES.filter(item => item !== page)) assert.ok(html.includes(`href="${peer.path}"`));
    assert.match(html, /具体行情和衍生品数值随公开快照加载/);
  }
});
