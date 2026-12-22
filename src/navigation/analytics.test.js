import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('public routes share the root Vercel tracker, including direct visits outside App', () => {
  const entry = read('../main.jsx');
  assert.equal(entry.match(/<Analytics\b/g)?.length, 1);
  assert.match(entry, /<Analytics\b[^>]*\bbeforeSend=/);
  for (const file of ['../App.jsx', '../product/ProductDetailPage.jsx', '../SiteApp.jsx']) {
    assert.doesNotMatch(read(file), /@vercel\/analytics\/react|<Analytics\b/, file);
  }
});

test('the HTML entry loads one quality-enabled privacy SDK after the A7s queue', () => {
  const html = read('../../index.html');
  const scripts = html.match(/<script\b[^>]*src="https:\/\/a7s\.ai\/js\/[^"]+"[^>]*>/g) ?? [];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0], /\/a7s-quality-privacy\.js"/);
  for (const flag of ['data-url-privacy="standard"', 'referrerpolicy="no-referrer"', 'data-scroll-depth', 'data-outbound-links']) {
    assert.ok(scripts[0].includes(flag), flag);
  }
  const queue = html.indexOf('window.a7s=');
  assert.ok(queue >= 0 && queue < html.indexOf(scripts[0]));
});
