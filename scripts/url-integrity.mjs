// Local postbuild verification. All input URLs are compared as data, never fetched.
import { PUBLIC_MAIN_SITE } from '../src/navigation/main-site.js';
import { SITE_ORIGIN } from '../src/seo/seo-content.js';

export function verifyMap(entries, urls) {
  const expected = new Set(entries.map(({route}) => SITE_ORIGIN + route));
  const actual = new Set(urls);
  if (expected.size !== entries.length || actual.size !== urls.length) throw Error('Duplicate sitemap URL');
  for (const href of actual) {
    const url = new URL(href);
    if (href !== SITE_ORIGIN + url.pathname || !expected.has(href))
      throw Error('Unexpected sitemap URL: ' + url.pathname);
  }
  for (const href of expected) if (!actual.has(href)) throw Error('Missing sitemap URL: ' + href);
}

export function verifyHead(html, target) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const canonical = /<link\b[^>]*\brel=["']canonical["'][^>]*>/gi;
  const links = head.match(canonical) ?? [];
  if (links.length !== 1 || html.match(canonical)?.length !== 1 ||
      !links[0].includes('href="' + target + '"')) throw Error('Invalid canonical: ' + target);
  const og = head.match(/<meta\b[^>]*property=["']og:url["'][^>]*>/gi) ?? [];
  if (og.length > 1 || og.some(tag => !tag.includes('content="' + target + '"')))
    throw Error('Open Graph URL mismatch: ' + target);
}

export function mainDestinations(html) {
  const destinations = new Set();
  for (const [, href] of html.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["']/gi)) {
    if (!/wise-(?:invest\.org|ipo\.com|hold\.com|witness\.com)/i.test(href)) continue;
    const url = new URL(href.replaceAll('&amp;', '&'), SITE_ORIGIN);
    if (/^(?:www\.)?wise-(?:ipo|hold|witness)\.com$/.test(url.hostname)) throw Error('Retired destination: '+url.hostname);
    if (!['www.wise-invest.org','wise-invest.org'].includes(url.hostname)) continue;
    if (url.origin !== PUBLIC_MAIN_SITE || url.username || url.password) throw Error('Noncanonical main origin');
    destinations.add(url.pathname + url.search + url.hash);
  }
  return destinations;
}

export function verifyMainPath(path, mainMap) {
  const url = new URL(path, PUBLIC_MAIN_SITE);
  if (url.origin !== PUBLIC_MAIN_SITE || /^\/s\//.test(url.pathname) ||
      (/^\/articles\//.test(url.pathname) &&
       !/^\/articles\/(?:categories(?:\/[a-z0-9-]+)*|offers|[a-z0-9-]+\/[a-z0-9-]+)$/.test(url.pathname)))
    throw Error('Legacy Wise Invest path: ' + url.pathname);
  if (mainMap && !mainMap.has(url.pathname) && !mainMap.has(url.pathname + url.search))
    throw Error('Missing Wise Invest path: ' + url.pathname);
}

// Include tutorials that are only mounted when a tool tab or a lesson is opened.
export function sourceArticlePaths(source) {
  const paths = new Set();
  const pattern = /(?:www\.wise-invest\.org\/articles\/|\$\{(?:articles|ARTICLES)\}\/|\b(?:article|etfArticle)\(['"])([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)(?=[?#'"`])/g;
  for (const [, slug] of source.matchAll(pattern)) paths.add('/articles/' + slug);
  return paths;
}
