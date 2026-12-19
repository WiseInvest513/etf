import test from 'node:test';
import assert from 'node:assert/strict';
import { mainDestinations, sourceArticlePaths, verifyHead, verifyMainPath, verifyMap } from '../../scripts/url-integrity.mjs';

test('sitemap exactly matches public routes, including no extra aliases or filters', () => {
  const entries = [{route:'/hold'}], href = 'https://www.wise-etf.com/hold';
  verifyMap(entries, [href]);
  for (const list of [[], [href, href], [href, href+'?symbol=MU'], [href,'https://example.org/']])
    assert.throws(() => verifyMap(entries, list));
});

test('one canonical in head and matching share address', () => {
  const target = 'https://www.wise-etf.com/ipo';
  const tag = '<link rel="canonical" href="'+target+'">';
  const page = '<head>'+tag+'</head>';
  verifyHead(page, target);
  for (const html of [tag, page+tag, page.replace('</head>','<meta property="og:url" content="/"></head>')])
    assert.throws(() => verifyHead(html, target));
});

test('cross-site links keep reading context but must point at a current landing', () => {
  const paths = mainDestinations('<a href="https://www.wise-invest.org/articles/etf/qdii-premiums?series=a&amp;route=b#part">');
  assert.deepEqual([...paths], ['/articles/etf/qdii-premiums?series=a&route=b#part']);
  verifyMainPath([...paths][0], new Set(['/articles/etf/qdii-premiums']));
  for (const path of ['/articles/index/OOy6MP9A','/articles/old-article','/s/12345678'])
    assert.throws(() => verifyMainPath(path));
  assert.throws(() => verifyMainPath('/articles/etf/missing', new Set()));
  assert.throws(() => mainDestinations('<a href="https://www.wise-hold.com/">'));
});

test('recognizes tool and course routes without interpreting third party help URLs', () => {
  const source = "article('cross-border/ibkr-account') etfArticle('etf/index-portfolio-review') " +
    '`${ARTICLES}/crypto/binance-register?series=a` https://example.org/articles/123';
  assert.deepEqual([...sourceArticlePaths(source)], [
    '/articles/cross-border/ibkr-account','/articles/etf/index-portfolio-review','/articles/crypto/binance-register',
  ]);
});

test('generation rejects duplicate and filtered URLs before writing the sitemap', async () => {
  const { buildSitemapXml } = await import('../../scripts/generate_sitemap.mjs');
  for (const entry of [{route:'/hold?symbol=MU'},{route:'/ipo'},{route:'/detail',lastmod:'unknown'}])
    assert.throws(() => buildSitemapXml({ catalog:{products:[]}, holdEntries:[entry] }));
});
