import test from 'node:test';
import assert from 'node:assert/strict';
import { cryptoCanonicalLocation, cryptoNavigationDestination, currentCryptoView, navigateCrypto, normalizeCryptoLocation, readCryptoNavigation, subscribeCryptoView } from './crypto-navigation.js';

test('legacy links and case variants preserve other query values and fragments', () => {
  assert.equal(cryptoCanonicalLocation('/crypto', '?view=analysis&asset=eth&from=home&tag=1&tag=2', '#price'), '/crypto/eth?from=home&tag=1&tag=2#price');
  assert.equal(cryptoCanonicalLocation('/crypto', '?view=analysis'), '/crypto/btc');
  assert.equal(cryptoCanonicalLocation('/crypto', '?view=analysis&asset=UNKNOWN&source=old'), '/crypto?view=market&source=old');
  assert.equal(cryptoCanonicalLocation('/CRYPTO/BTC', '?asset=ETH&view=market&q=x', '#chart'), '/crypto/btc?q=x#chart');
  assert.equal(cryptoCanonicalLocation('/crypto/eth/', '?from=market'), '/crypto/eth?from=market');
  assert.equal(cryptoCanonicalLocation('/crypto/eth', '?from=market', '#chart'), null);
  assert.equal(cryptoCanonicalLocation('/crypto/notarealcoin', '?view=analysis&asset=BTC'), null);
  assert.equal(cryptoCanonicalLocation('/crypto', '?view=market'), null);
  assert.equal(readCryptoNavigation('/crypto/eth', '?view=news').view, 'analysis');
  assert.equal(readCryptoNavigation('/crypto/eth', '?asset=BTC').symbol, 'ETH');
  assert.equal(readCryptoNavigation('/crypto/notarealcoin', '?view=analysis').view, 'news');
});

test('analysis switching and leaving the asset path keep unrelated parameters', () => {
  const query = '?from=header&channel=major';
  assert.equal(cryptoNavigationDestination('/crypto/btc', query, '#chart', { symbol: 'ETH' }), '/crypto/eth?from=header&channel=major#chart');
  assert.equal(cryptoNavigationDestination('/crypto/eth', query, '', { view: 'market' }), '/crypto?from=header&channel=major&view=market');
  assert.equal(cryptoNavigationDestination('/crypto/eth', query, '', { view: 'news', channel: 'main', coin: 'ETH', query: 'spot' }), '/crypto?from=header&coin=ETH&query=spot');
  assert.equal(cryptoNavigationDestination('/crypto/eth', query, '', { view: 'analysis', symbol: 'NOTAREALCOIN' }), '/crypto?from=header&channel=major&view=market');
  assert.equal(cryptoNavigationDestination('/crypto', '?view=market&from=header', '', { view: 'analysis', symbol: 'BTC' }), '/crypto/btc?from=header');
});

test('browser navigation normalizes, pushes asset changes and observes back/forward separately from filters', () => {
  const previousWindow = globalThis.window;
  const browser = new EventTarget();
  const history = ['https://example.org/crypto?view=analysis&asset=BTC&from=old'];
  let index = 0;
  Object.defineProperty(browser, 'location', { get: () => new URL(history[index]) });
  browser.history = {
    state: null,
    replaceState(_state, _title, path) { history[index] = new URL(path, browser.location.href).href; },
    pushState(_state, _title, path) { history.splice(index + 1); history.push(new URL(path, browser.location.href).href); index += 1; },
    back() { index -= 1; browser.dispatchEvent(new Event('popstate')); },
    forward() { index += 1; browser.dispatchEvent(new Event('popstate')); },
  };
  globalThis.window = browser;
  const views = [];
  const unsubscribe = subscribeCryptoView(() => views.push(currentCryptoView()));
  try {
    normalizeCryptoLocation();
    assert.equal(browser.location.pathname, '/crypto/btc');
    assert.equal(history.length, 1);
    navigateCrypto({ symbol: 'ETH', view: 'analysis' });
    assert.equal(browser.location.pathname, '/crypto/eth');
    navigateCrypto({ view: 'news', coin: 'ETH' });
    assert.equal(browser.location.pathname, '/crypto');
    assert.equal(currentCryptoView(), 'news');
    navigateCrypto({ query: 'test' });
    assert.equal(history.length, 3);
    browser.history.back();
    assert.equal(browser.location.pathname, '/crypto/eth');
    assert.equal(currentCryptoView(), 'analysis');
    browser.history.back();
    assert.equal(browser.location.pathname, '/crypto/btc');
    browser.history.forward();
    assert.equal(browser.location.pathname, '/crypto/eth');
    browser.history.forward();
    assert.equal(browser.location.searchParams.get('query'), 'test');
    assert.equal(currentCryptoView(), 'news');
    assert.ok(views.includes('analysis') && views.includes('news'));
  } finally {
    unsubscribe();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
