import releases from '../src/changelog/releases.json' with { type: 'json' };
import { holdSitemapEntries } from './hold/seo.mjs';
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { LEARNING_PAGES } from "../src/learn/learning-seo.js";
import { LEARN_INDEX_PAGES } from "../src/learn/learning-index-model.js";
import { formatLastmod } from "../src/seo/daily-snapshot.js";
import { SITE_ORIGIN, TODAY_PAGE_META } from "../src/seo/seo-content.js";
import { PLATFORM_PAGE_META } from "../src/platform/platform-model.js";
import { IPO_PAGE_META, getIpoDetailPages } from "../src/ipo/ipo-seo.js";
import { ipoPageLastmod, loadIpoSnapshots } from "./ipo-seo-data.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origin = SITE_ORIGIN;
const corePaths = ["/", "/guide", "/nasdaq", "/sp500", "/etf", "/active", "/onchain", TODAY_PAGE_META.limits.path];
const escapeXml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");

export function buildSitemapXml({ catalog, ipoSnapshots = {}, holdEntries = [], contentLastmods = {} }) {
  // Report explicit editorial or data-content revisions. HOLD and IPO keep
  // their own independent date sources.
  const pageEntry = (page) => ({ route: page.path, lastmod: formatLastmod(page.updatedAt) });
  const contentEntry = (route, editorialDate = null) => ({
    route,
    lastmod: [formatLastmod(editorialDate), formatLastmod(contentLastmods[route])]
      .filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null,
  });
  const entries = [
    ...holdEntries,
    ...corePaths.map((route) => contentEntry(route)),
    ...PLATFORM_PAGE_META.filter(page=>!page.robots?.includes('noindex')).map((page) => contentEntry(page.path, page.path === '/changelog' ? releases[0].date : page.updatedAt)),
    ...LEARN_INDEX_PAGES.map(pageEntry),
    ...LEARNING_PAGES.filter((page) => !page.canonical).map(pageEntry),
    ...[...IPO_PAGE_META, ...getIpoDetailPages(ipoSnapshots)].map(page => ({ route: page.path, lastmod: formatLastmod(ipoPageLastmod(page, ipoSnapshots)) })),
    ...catalog.products.map((product) => contentEntry(`/${product.product_type === "etf" ? "etf" : "fund"}/${product.code}`)),
  ];
  const paths = new Set();
  for (const { route, lastmod } of entries) {
    if (!/^\/(?!\/)[^?#]*$/.test(route) || paths.has(route))
      throw Error('Duplicate or noncanonical sitemap route: ' + route);
    if (lastmod && (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(lastmod)
        || !Number.isFinite(Date.parse(lastmod)))) throw Error('Invalid lastmod: ' + route);
    paths.add(route);
  }
  const urls = entries.map(({ route, lastmod }) => [
    "  <url>",
    `    <loc>${escapeXml(`${origin}${route}`)}</loc>`,
    lastmod ? `    <lastmod>${escapeXml(lastmod)}</lastmod>` : null,
    "  </url>",
  ].filter(Boolean).join("\n")).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return { xml, entries };
}

// Check all destinations before overwriting any of them. An incomplete import must not
// silently unpublish historical IPO links on either the prebuild or postbuild pass.
export function assertIpoContinuity(previous, next) {
  const routes = xml => new Set(Array.from(xml.matchAll(
    /<loc>https?:\/\/[^/]+(\/ipo\/(?:cn|hk|us)\/[a-zA-Z0-9._-]+)\/?<\/loc>/g
  ), match => match[1]));
  const current = routes(next);
  const missing = [...routes(previous)].filter(route => !current.has(route));
  if (missing.length) throw Error('IPO 详情页缺失 ' + missing.length + ' 个，请检查发行快照：' + missing.slice(0,5).join(', '));
}

export async function writeSitemap(xml, destinations) {
  for (const destination of destinations) {
    const previous = await readFile(destination, 'utf8').catch(error => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
    assertIpoContinuity(previous, xml);
  }
  for (const destination of destinations) {
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, xml, "utf8");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const catalog = JSON.parse(await readFile(path.join(root, "catalog/products.v1.json"), "utf8"));
  const ipoSnapshots = await loadIpoSnapshots(path.join(root, "public"));
  const { xml, entries } = buildSitemapXml({ catalog, ipoSnapshots, holdEntries: await holdSitemapEntries() });
  const destinations = [path.join(root, "public/sitemap.xml")];
  if ((await readFile(path.join(root, "dist/sitemap.xml"), "utf8").catch(() => null))) {
    destinations.push(path.join(root, "dist/sitemap.xml"));
  }
  await writeSitemap(xml, destinations);
  console.log(`Generated sitemap with ${entries.length} URLs.`);
}
