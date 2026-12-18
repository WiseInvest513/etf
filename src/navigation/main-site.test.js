import test from 'node:test';
import assert from 'node:assert/strict';
import { mainSiteOrigin, PUBLIC_MAIN_SITE } from './main-site.js';
import { IPO_GUIDES, IPO_SERVICE_URL } from '../ipo/ipo-guides.js';
import { anthologyHref } from '../hold/hold-utils.js';

test('only the paired local previews route public content to the local main site', () => {
  for (const url of ['http://127.0.0.1:5555','http://localhost:5556','http://[::1]:5556']) {
    assert.equal(mainSiteOrigin(new URL(url)), 'http://127.0.0.1:3002');
  }
  for (const url of ['https://www.wiseticks.com','https://example.org:5555','http://localhost:3002']) {
    assert.equal(mainSiteOrigin(new URL(url)), PUBLIC_MAIN_SITE);
  }
  assert.equal(mainSiteOrigin(), PUBLIC_MAIN_SITE);
  assert.equal(anthologyHref('duan'), PUBLIC_MAIN_SITE + '/anthology?person=duan');
  assert.equal(IPO_SERVICE_URL, PUBLIC_MAIN_SITE + '/ipo');
  assert.ok(IPO_GUIDES.every(guide => guide.href.startsWith(PUBLIC_MAIN_SITE + '/articles/')));
});
