import { verifyPublicRules, verifyIpoSnapshot, verifyReports } from './market-evidence.mjs';
import { mainDestinations, sourceArticlePaths, verifyHead, verifyMainPath, verifyMap } from './url-integrity.mjs';
import { buildSitemapXml } from './generate_sitemap.mjs';
import { holdPages, holdSitemapEntries } from './hold/seo.mjs';
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { productRoute } from "../src/product/product-detail-model.js";
import { productResearchFor } from "../src/product/product-research.js";
import { CATEGORY_PAGE_META, COST_TOOL_SEO, EARNINGS_SEO, GUIDE_SEO, HOME_SEO, MACRO_SEO, MAIN_SITE_TUTORIALS, ONCHAIN_SEO, PRIVATE_SEO_PAGES, SITE_ORIGIN, TODAY_FAQS, TODAY_PAGE_META } from "../src/seo/seo-content.js";
import { LEARNING_PAGES } from "../src/learn/learning-seo.js";
import { LEARNING_ARTICLES, articlePath } from "../src/learn/learning-content.js";
import { FUTURES_LEARNING_META, OPTIONS_LEARNING_META, STOCKS_LEARNING_META } from "../src/learn/learning-route-meta.js";
import { MACRO_PAGES, macroPageFromPath } from '../stocks-preview/macro-pages.js';
import { PLATFORM_PAGE_META, PLATFORM_ROUTE_META } from "../src/platform/platform-model.js";
import { LEARN_INDEX_PAGES } from "../src/learn/learning-index-model.js";
import { LEGACY_ROUTES } from "../src/navigation/legacy-routes.js";
import { productCategoryPath } from "../src/seo/product-breadcrumb.js";
import { formatLastmod } from "../src/seo/daily-snapshot.js";
import { wiseLoginUrl } from "../src/auth/auth-client.js";
import { IPO_PAGE_META, getIpoDetailPages, ipoSourceUrl } from "../src/ipo/ipo-seo.js";
import { IPO_GUIDES, IPO_SERVICE_URL } from "../src/ipo/ipo-guides.js";
import { ipoPageLastmod, loadIpoSnapshots } from "./ipo-seo-data.mjs";
import { EARNINGS_CALENDAR_API_PATH } from "../stocks-preview/earnings-calendar-model.js";
import { STOCK_SNAPSHOT_SEED_ID } from "../src/data/stock-snapshot-seed.js";
import { STOCK_COMPANY_PAGES } from "../stocks-preview/company-seo.js";
import { CRYPTO_ASSET_PAGES } from "../src/crypto/crypto-seo.js";
import { assetStructuredData } from "../src/seo/asset-structured.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const origin = SITE_ORIGIN;
const catalog = JSON.parse(await readFile(path.join(root, "catalog/products.v1.json"), "utf8"));
const ipoSnapshots = await loadIpoSnapshots(dist);
const ipoDetails = getIpoDetailPages(ipoSnapshots);
const holdingPages = await holdPages();
const corePages = [HOME_SEO, GUIDE_SEO, ONCHAIN_SEO];
const mainLinks = new Set();
const routes = [
  ...holdingPages.map(page=>page.path),
  ...corePages.map((page) => page.path),
  ...catalog.products.map(productRoute),
  ...Object.values(CATEGORY_PAGE_META).map((page) => page.path),
  ...LEARNING_PAGES.map((page) => page.path),
  ...PLATFORM_ROUTE_META.map((page) => page.path),
  ...ipoDetails.map(page => page.path),
];
const htmlFile = (route) => route === "/" ? path.join(dist, "index.html") : path.join(dist, route.slice(1), "index.html");
const productRoutes = new Set(catalog.products.map(productRoute));
const htmlEntities = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const decodeHtml = (value) => value.replace(/&(amp|lt|gt|quot|#39);/g, (_, entity) => htmlEntities[entity]);
const metricValue = (html, label) => html.match(new RegExp(`<small>${label}</small><b>([^<]+)</b>`))?.[1] || "";

if (new Set(routes).size !== routes.length) throw new Error("SEO routes contain duplicates");

for (const route of routes) {
  const file = htmlFile(route);
  await access(file);
  const html = await readFile(file, "utf8");
  const target = LEARNING_PAGES.find(page => page.path === route)?.canonical || `${origin}${route}`;
  verifyHead(html, target);
  for (const href of mainDestinations(html)) mainLinks.add(href);
  if (!PRIVATE_SEO_PAGES.some(page => page.path === route) && !html.includes('type="application/ld+json"')) {
    throw new Error(`Missing structured data: ${route}`);
  }
  if (!html.includes('<div id="root">') || !html.includes("seo-fallback")) throw new Error(`Missing static fallback: ${route}`);
  const earningsPreload = `<link rel="preload" href="${EARNINGS_CALENDAR_API_PATH}" as="fetch" crossorigin="anonymous" />`;
  if (html.includes(earningsPreload) !== (route === EARNINGS_SEO.path)) {
    throw new Error(`Unexpected earnings calendar preload: ${route}`);
  }
  const snapshotScript = html.match(new RegExp(`<script type="application/json" id="${STOCK_SNAPSHOT_SEED_ID}">([^<]+)</script>`));
  if (snapshotScript) {
    const expectedPath = route === EARNINGS_SEO.path ? EARNINGS_CALENDAR_API_PATH
      : route === MACRO_SEO.path || macroPageFromPath(route) ? '/api/market/macro' : null;
    const seeds = JSON.parse(snapshotScript[1]);
    if (!expectedPath || Object.keys(seeds).join() !== expectedPath || snapshotScript.index > html.indexOf('<div id="root">')) {
      throw new Error(`Unexpected or inaccessible stock snapshot seed: ${route}`);
    }
    const seed = seeds[expectedPath];
    if (route === EARNINGS_SEO.path && (!formatLastmod(seed.data?.updatedAt) || !Array.isArray(seed.data?.coverage))) {
      throw new Error("Earnings seed must contain dated calendar coverage");
    }
    if (expectedPath === "/api/market/macro" && (seed.schema_version !== 2 || !seed.data?.releases?.length)) {
      throw new Error("Macro seed must contain published release entries");
    }
  }
}

const pageTitles = [];
for (const route of routes) {
  const html = await readFile(htmlFile(route), "utf8");
  const title = html.match(/<title>([^<]+)<\/title>/i)?.[1] || "";
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || "";
  if (!(route === "/" && title === HOME_SEO.title) && !title.endsWith("WiseTicks")) throw new Error(`SEO title must end with site name: ${route}`);
  if (description.length < 35) throw new Error(`SEO description is too short: ${route}`);
  pageTitles.push(title);
}
if (new Set(pageTitles).size !== pageTitles.length) throw new Error("SEO page titles contain duplicates");

for (const [key, page] of Object.entries(CATEGORY_PAGE_META)) {
  const html = await readFile(path.join(dist, page.path.slice(1), "index.html"), "utf8");
  if (!html.includes(`data-wise-category="${key}"`)) throw new Error(`Missing category marker: ${page.path}`);
}

for (const product of catalog.products) {
  const route = productRoute(product);
  const html = await readFile(htmlFile(route), "utf8");
  const productData = html.match(new RegExp(`<script type="application/ld\\+json" data-wise-product="${product.code}">([^<]+)</script>`))?.[1];
  if (!productData) throw new Error(`Missing product structured data: ${product.code}`);
  const data = JSON.parse(productData);
  if (data.url !== origin + route || data.about?.["@type"] !== "InvestmentFund" ||
      data.about.identifier !== product.code || data.about.name !== product.name ||
      !decodeHtml(html).includes(`<h1>${product.name}</h1>`)) {
    throw new Error("Invalid product identity: " + product.code);
  }
  const isEtf = product.product_type === "etf";
  const fact = metricValue(html, isEtf ? "最近收录溢价" : "最近收录代销额度");
  const feed = data.isBasedOn;
  if (fact === "待确认" ? feed !== undefined :
      !/（\d{4}-\d{2}-\d{2}）/.test(fact) || (isEtf && !/净值 \d{4}-\d{2}-\d{2}/.test(fact)) ||
      feed?.["@type"] !== "DataFeed" || feed.url !== origin + "/api/daily-board") {
    throw new Error("Daily evidence disagrees with visible observation: " + product.code);
  }
  const breadcrumbs = data.breadcrumb?.itemListElement;
  if (breadcrumbs?.length !== 3 || breadcrumbs[0].item !== `${origin}/` || breadcrumbs[1].item !== `${origin}${productCategoryPath(product)}` || breadcrumbs[2].item !== `${origin}${route}`) {
    throw new Error(`Invalid product breadcrumb links: ${product.code}`);
  }
  if (!product.categories?.includes("us_active") && html.includes("<small>跟踪指数</small><b>主动管理</b>")) {
    throw new Error(`Non-active product labeled as actively managed: ${product.code}`);
  }
  // Catalog migration fields can be stale. They must never leak into static SEO as current daily data.
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || "";
  if (/申购上限\s*[-+]?\d|溢价率\s*[-+]?\d/.test(description)) {
    throw new Error(`Legacy daily value leaked into SEO: ${product.code}`);
  }
  const research = productResearchFor(product, catalog.products);
  const researchBody = html.match(/<section id="product-research"[^>]*>([\s\S]*?)<\/section>/)?.[1] || "";
  if (!research || !researchBody || decodeHtml(description) !== research.description) {
    throw new Error(`Missing static product research or description: ${product.code}`);
  }
  const decodedBody = decodeHtml(researchBody);
  if (!decodedBody.includes(`<h2 id="product-research-heading">${research.title}</h2>`)) {
    throw new Error(`Missing static research heading: ${product.code}`);
  }
  const documents = new Map();
  for (const { title, text, links } of research.topics) {
    if (!decodedBody.includes(`<h3>${title}</h3><p>${text}</p>`)) {
      throw new Error(`Missing static research topic: ${product.code} (${title})`);
    }
    for (const { label, href, productCode } of links) {
      if (productCode === product.code) documents.set(href, label);
      if (!decodedBody.includes(`<a href="${href}">${label}</a>`)) {
        throw new Error(`Missing static research link: ${product.code} (${href})`);
      }
      if (/^\/(etf|fund)\/\d{6}$/.test(href) && !productRoutes.has(href)) {
        throw new Error(`Research links to unknown product: ${product.code} (${href})`);
      }
    }
  }
  const citations = data.citation;
  if (!documents.size || !Array.isArray(citations) || citations.length !== documents.size ||
      citations.some(({ "@type": type, url, name }) => type !== "CreativeWork" || !name ||
        !url.startsWith("https://") || new URL(url).origin === origin || documents.get(url) !== name) ||
      new Set(citations.map(({ url }) => url)).size !== documents.size) {
    throw new Error("Product citations disagree with visible product sources: " + product.code);
  }
  const price = metricValue(html, "场内价格");
  if (isEtf ? !/^(待确认|\d+\.\d{4} 元（\d{4}-\d{2}-\d{2}）)$/.test(price) : Boolean(price)) {
    throw new Error(`Incorrect dated market price: ${product.code}`);
  }
  if (!/^(待确认|\d+\.\d{4}（\d{4}-\d{2}-\d{2}）)$/.test(metricValue(html, "基金净值"))) {
    throw new Error(`Incorrect dated NAV: ${product.code}`);
  }
  if (!/^(待确认|\d+\.\d{2} 亿元（\d{4}-\d{2}-\d{2}）)$/.test(metricValue(html, "基金规模"))) {
    throw new Error(`Incorrect dated fund scale: ${product.code}`);
  }
}

const sitemap = await readFile(path.join(dist, "sitemap.xml"), "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const { entries } = buildSitemapXml({ catalog, ipoSnapshots, holdEntries: await holdSitemapEntries() });
verifyMap(entries, sitemapUrls);
const hosting = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'));
verifyPublicRules(await readFile(path.join(dist, 'robots.txt'), 'utf8'), hosting, origin, sitemapUrls);

// Cross-check the business catalog and public analysis registry, not just the
// sitemap generator's own inputs, and require direct crawlable discovery links.
const stockCatalog = JSON.parse(await readFile(path.join(root, 'stocks-preview/taxonomy.json'), 'utf8'));
const cryptoCatalog = JSON.parse(await readFile(path.join(root, 'catalog/crypto-research.v1.json'), 'utf8'));
for (const [source, pages, hub, pathPattern, rewrite] of [
  [stockCatalog.companies, STOCK_COMPANY_PAGES, '/stocks', /^\/stocks\/companies\/[A-Z0-9._-]+$/, '/stocks/companies/:symbol/index.html'],
  [cryptoCatalog.assets, CRYPTO_ASSET_PAGES, '/crypto', /^\/crypto\/[a-z0-9-]+$/, '/crypto/:asset/index.html'],
]) {
  const symbols = new Set(source.map(entry => entry.symbol));
  const hubHtml = await readFile(htmlFile(hub), 'utf8');
  if (symbols.size !== source.length || pages.length !== symbols.size ||
      new Set(pages.map(page=>page.symbol)).size !== pages.length ||
      !hosting.rewrites.some(route=>route.destination===rewrite)) {
    throw Error(`Asset catalogue or hosting rule mismatch: ${hub}`);
  }
  for (const page of pages) {
    const url = origin + page.path;
    const html = await readFile(htmlFile(page.path), 'utf8');
    const schema = html.match(/<script type="application\/ld\+json" data-wise-asset-detail="true">([^<]+)<\/script>/)?.[1];
    const data = schema && JSON.parse(schema);
    if (!symbols.has(page.symbol) || !pathPattern.test(page.path) || !sitemapUrls.includes(url) ||
        !hubHtml.includes(`href="${page.path}"`) || !decodeHtml(html).includes(`<h1>${page.heading}</h1>`) ||
        JSON.stringify(data) !== JSON.stringify(assetStructuredData(page)) ||
        (html.match(/<h2>/g) || []).length < 2) {
      throw Error(`Incomplete indexable asset detail: ${page.path}`);
    }
  }
  console.log(`${hub}: verified ${pages.length} canonical, linked asset pages.`);
}
console.log('13F evidence', await verifyReports(dist));
const renderedCount = mainLinks.size;
const src = path.join(root, 'src');
for (const file of await readdir(src, {recursive:true})) {
  if (!/\.jsx?$/.test(file) || file.endsWith('.test.js')) continue;
  const source = await readFile(path.join(src, file), 'utf8');
  for (const href of sourceArticlePaths(source)) mainLinks.add(href);
}
const mainXml = process.env.WISE_INVEST_SITEMAP && await readFile(process.env.WISE_INVEST_SITEMAP, 'utf8');
const mainMap = mainXml && new Set([...mainXml.matchAll(/<loc>https:\/\/www\.wise-invest\.org([^<]*)<\/loc>/g)]
  .map(([, path]) => path.replaceAll('&amp;', '&') || '/'));
// A standalone WiseTicks checkout does not depend on another repository.
// In the shared workspace also check literal article paths against the authoring registry.
const registryFile = path.resolve(root, '../MyBlog/lib/article-url-registry.json');
const registryText = await readFile(registryFile, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
const registry = registryText && JSON.parse(registryText);
if (registry) {
  const articles = new Set(Object.values(registry).map(row => '/articles/' + row.routeCategory + '/' + row.slug));
  for (const href of mainLinks) {
    const { pathname } = new URL(href, 'https://www.wise-invest.org');
    if (/^\/articles\/(?!series\/|categories\/)[^/]+\/[^/]+$/.test(pathname) && !articles.has(pathname))
      throw Error('Article not in main registry: ' + pathname);
  }
  for (const {mainUrl, mainArticleId} of LEARNING_ARTICLES) {
    const entry = registry[mainArticleId];
    if (!entry || new URL(mainUrl).pathname !== '/articles/' + entry.routeCategory + '/' + entry.slug)
      throw Error('ETF tutorial identity mismatch: ' + mainArticleId);
  }
}
for (const href of mainLinks) verifyMainPath(href, mainMap);
console.log(`Checked ${mainLinks.size} Wise Invest destinations, including ${renderedCount} rendered links (${mainMap ? 'main sitemap' : 'route format'}).`);
for (const route of routes.filter(route => !LEARNING_PAGES.some(page => page.path === route && page.canonical))) {
  if (PLATFORM_ROUTE_META.some(page=>page.path===route&&page.robots?.includes('noindex'))) continue;
  if (!sitemap.includes(`<loc>${origin}${route}</loc>`)) throw new Error(`Route missing from sitemap: ${route}`);
  const html = await readFile(htmlFile(route), "utf8");
  if (/<meta\s+name="robots"\s+content="[^"]*\bnoindex\b/i.test(html)) throw new Error(`Indexable route has noindex: ${route}`);
}
if (sitemap.includes("<changefreq>") || sitemap.includes("<priority>")) throw new Error("Sitemap contains ignored priority hints");
for (const hidden of ["/qdii", "/lazy", "/login", "/tools", "/watchlist"]) {
  if (sitemap.includes(`<loc>${origin}${hidden}</loc>`)) throw new Error(`Private or shell route remains in sitemap: ${hidden}`);
}
if (origin !== "https://www.wise-etf.com") throw new Error("SEO origin must use www.wise-etf.com");

for (const page of LEARNING_PAGES) {
  const html = await readFile(path.join(dist, page.path.slice(1), "index.html"), "utf8");
  if (!html.includes('data-wise-learning="true"')) throw new Error(`Missing learning marker: ${page.path}`);
  if (page.article) {
    if (!html.includes(`href="${page.canonical}"`)) throw new Error(`Missing main article link: ${page.path}`);
    if (!html.includes("前往主站阅读全文")) throw new Error(`Missing migration notice: ${page.path}`);
    if (html.includes("learn-prose-section") || html.includes("articleBody")) throw new Error(`Duplicated body: ${page.path}`);
    if (sitemap.includes(`<loc>${origin}${page.path}</loc>`)) throw new Error(`Legacy page remains in sitemap: ${page.path}`);
  }
}

const homeHtml = await readFile(path.join(dist, "index.html"), "utf8");
if (!homeHtml.includes('data-wise-home="true"')) throw new Error("Missing home prerender marker");
if (!homeHtml.includes(`<h1>${HOME_SEO.heading}</h1>`)) throw new Error("Missing home H1");
const homeSite = JSON.parse(homeHtml.match(/<script type="application\/ld\+json" data-wise-home="true">([^<]+)<\/script>/)?.[1] || "null");
if (homeSite?.["@type"] !== "WebSite" || homeSite.name !== "WiseTicks" || homeSite.url !== `${origin}/`) {
  throw new Error("Missing homepage site name structured data");
}

const guideHtml = await readFile(path.join(dist, "guide/index.html"), "utf8");
if (!guideHtml.includes('data-wise-guide="true"')) throw new Error("Missing guide prerender marker");
if (!guideHtml.includes(GUIDE_SEO.heading)) throw new Error("Missing guide H1");
const guideFallback = guideHtml.match(/<main class="seo-fallback">[\s\S]*<\/main>/)?.[0] || "";
if (!guideFallback) throw new Error("Missing guide fallback body");
if (guideFallback.includes("ETF 是什么")) throw new Error("Guide page should not be an ETF 101 essay");

const onchainHtml = await readFile(path.join(dist, "onchain/index.html"), "utf8");
if (!onchainHtml.includes('data-wise-onchain="true"')) throw new Error("Missing onchain prerender marker");
if (!onchainHtml.includes(ONCHAIN_SEO.heading)) throw new Error("Missing onchain H1");

for (const html of [guideHtml, onchainHtml, ...await Promise.all(Object.values(TODAY_PAGE_META).map((page) => readFile(htmlFile(page.path), "utf8")))]) {
  for (const tutorial of MAIN_SITE_TUTORIALS) {
    if (!html.includes(`href="${tutorial.href}"`)) throw new Error(`Missing main-site tutorial link: ${tutorial.href}`);
  }
}

for (const page of PRIVATE_SEO_PAGES) {
  const html = await readFile(htmlFile(page.path), "utf8");
  if (!html.includes('content="noindex,follow"')) throw new Error(`Missing noindex: ${page.path}`);
  if (sitemap.includes(`<loc>${origin}${page.path}</loc>`)) throw new Error(`Private route remains in sitemap: ${page.path}`);
}

const futuresHtml = await readFile(htmlFile(FUTURES_LEARNING_META.path), "utf8");
const futuresShell = PRIVATE_SEO_PAGES.find(page => page.path === FUTURES_LEARNING_META.path);
if (!futuresShell || !futuresHtml.includes(`<title>${FUTURES_LEARNING_META.title}</title>`) ||
    !futuresHtml.includes(`<h1>${futuresShell.heading}</h1>`) ||
    !futuresHtml.includes(`href="${wiseLoginUrl(FUTURES_LEARNING_META.path)}"`) ||
    futuresHtml.includes('type="application/ld+json"')) {
  throw new Error(`Invalid protected learning shell: ${FUTURES_LEARNING_META.path}`);
}

const notFound = await readFile(path.join(dist, "404.html"), "utf8");
for(const {source,destination} of LEGACY_ROUTES){
  const html=await readFile(htmlFile(source),'utf8');
  if(!html.includes('content="noindex,follow"'))throw new Error(`Retired route must be noindex: ${source}`);
  if(!html.includes(`href="${origin}${destination.split('?')[0]}"`))throw new Error(`Retired route canonical: ${source}`);
  if(sitemap.includes(`<loc>${origin}${source}</loc>`))throw new Error(`Retired route remains in sitemap: ${source}`);
}
if (!notFound.includes('content="noindex,follow"')) throw new Error("Missing 404 noindex");
if (!notFound.includes("<h1>页面不存在</h1>")) throw new Error("Missing 404 heading");


const homeFallback = homeHtml.match(/<main class="seo-fallback seo-home">[\s\S]*?<\/main>/)?.[0] || "";
if (!homeHtml.includes(`<title>${HOME_SEO.title}</title>`) ||
    !homeHtml.includes(`<meta name="description" content="${HOME_SEO.description}"`)) {
  throw new Error("Homepage metadata diverges from SPA metadata");
}
if (!homeFallback.includes("最近收录的申购额度") || !homeFallback.includes("最近收录的场内溢价")) {
  throw new Error("Missing dated snapshot labels on homepage");
}
if (!homeFallback.includes("<h2>最近更新</h2>") || !homeFallback.includes("<h2>猜你想要学习</h2>")) {
  throw new Error("Missing homepage reading sections");
}
for (const href of [
  "/crypto", "/stocks", "/indices", "/today/qdii-limits", "/etf?sort=premium&amp;direction=desc",
  MACRO_SEO.path, EARNINGS_SEO.path, "/stocks?view=events", COST_TOOL_SEO.path,
  "/tools?view=dca", "/learn", "https://www.wise-invest.org/articles",
  "https://www.wise-invest.org/articles/series/nasdaq-investing",
  "https://www.wise-invest.org/articles/series/us-stock-zero-to-one",
  "https://www.wise-invest.org/articles/series/crypto-basics",
]) {
  if (!homeFallback.includes(`href="${href}"`)) throw new Error(`Home missing platform link: ${href}`);
}

const limitsHtml = await readFile(htmlFile(TODAY_PAGE_META.limits.path), "utf8");
if (!limitsHtml.includes('data-wise-today="limits"')) throw new Error("Missing limits landing marker");
if (!limitsHtml.includes('"@type":"Question"')) throw new Error("Missing limits FAQ structured data");
for (const { question } of TODAY_FAQS.limits) {
  if (!limitsHtml.includes(`<h3>${question}</h3>`)) throw new Error(`Missing limits FAQ: ${question}`);
}

const etfListHtml = await readFile(htmlFile("/etf"), "utf8");
if (!/今日溢价|溢价|待确认/.test(etfListHtml)) throw new Error("ETF list missing premium prerender text");

const escapedEntities = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
for (const page of LEARN_INDEX_PAGES) {
  const html = await readFile(htmlFile(page.path), "utf8");
  if (!html.includes('data-wise-learn-index="true"')) throw new Error(`Missing learn index marker: ${page.path}`);
  const fallback = html.match(/<main class="seo-fallback">[\s\S]*?<\/main>/)?.[0] || "";
  const content = fallback.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) => escapedEntities[key]);
  if (!content.includes(`<h1>${page.heading}</h1>`)) throw new Error(`Learning topic heading missing: ${page.path}`);
  if (!content.includes(`href="${page.seriesHref}"`)) throw new Error(`Learning topic series link missing: ${page.path}`);
  if (page.path === OPTIONS_LEARNING_META.path) {
    const title = decodeHtml(html.match(/<title>([^<]+)<\/title>/)?.[1] || "");
    const description = decodeHtml(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "");
    if (title !== page.title || description !== page.description) {
      throw new Error(`Learning search metadata mismatch: ${page.path}`);
    }
    const sitemapEntry = sitemap.split(`<loc>${origin}${page.path}</loc>`)[1]?.split("</url>")[0] || "";
    const lastmod = formatLastmod(page.updatedAt);
    if (!lastmod || !sitemapEntry.includes(`<lastmod>${lastmod}</lastmod>`)) {
      throw new Error(`Learning revision missing from sitemap: ${page.path}`);
    }
    const payoff = page.stages.find(stage => stage.id === "options-payoff");
    const chain = page.stages.find(stage => stage.id === "options-follow-along");
    const settlement = page.stages.find(stage => stage.id === "options-settlement");
    if (!payoff?.table || !chain?.table || !payoff.title.includes("盈亏怎么算") || !chain.title.includes("期权链怎么看")) {
      throw new Error(`Options guide missing chain and payoff explanations: ${page.path}`);
    }
    const section = stage => content.split(`<section id="${stage.id}">`)[1]?.split("</section>")[0] || "";
    const caseDetails = [
      [chain, ["SUN", "$4.70", "$4.85", "$30"]],
      [payoff, ["价内", "平值", "价外", "$108", "$110", "$200"]],
      [settlement, ["自动行权", "$10,500"]],
    ];
    if (caseDetails.some(([stage, terms]) => !stage || terms.some(term => !section(stage).includes(term)))) {
      throw new Error(`Options guide missing quote, payoff or expiry lesson details: ${page.path}`);
    }
  }
  if (page.path === STOCKS_LEARNING_META.path) {
    const trading = content.split('<section id="stocks-trading">')[1]?.split("</section>")[0] || "";
    if (!trading.includes(`<a href="${OPTIONS_LEARNING_META.path}">${OPTIONS_LEARNING_META.heading}</a>`)) {
      throw new Error(`Missing stock-order lesson link to ${OPTIONS_LEARNING_META.path}`);
    }
  }
  for (const topic of LEARN_INDEX_PAGES) {
    if (!content.includes(`href="${topic.path}">${topic.directoryLabel}</a>`)) throw new Error(`Learning direction missing: ${page.path} ${topic.path}`);
  }
  if (page.course?.heroSrc) {
    const image = `${origin}${page.course.heroSrc}`;
    if (!html.includes(`property="og:image" content="${image}"`) || !html.includes(`name="twitter:image" content="${image}"`)) {
      throw new Error(`Learning course share image missing: ${page.path}`);
    }
    await access(path.join(dist, page.course.heroSrc.slice(1)));
  }
  for (const stage of page.stages) {
    const lesson = content.split(`<section id="${stage.id}">`)[1]?.split("</section>")[0] || "";
    if (!content.includes(`href="#${stage.id}"`) || !lesson.includes(`<h2>${stage.title}</h2>`) || !lesson.includes(stage.explanation)) {
      throw new Error(`Learning stage or local explanation missing: ${page.path} ${stage.id}`);
    }
    for (const item of stage.checklist || []) {
      if (!lesson.includes(`<li>${item}</li>`)) throw new Error(`Learning stage checklist missing: ${page.path} ${stage.id}`);
    }
    if (stage.practice && ![stage.practice.heading, stage.practice.question, stage.practice.feedback].every(text => lesson.includes(text))) {
      throw new Error(`Learning chapter practice missing: ${page.path} ${stage.id}`);
    }
    if (stage.table) {
      const { caption, headings, rows } = stage.table;
      if (!lesson.includes(`<caption>${caption}</caption>`) || rows.some(row => row.length !== headings.length) ||
          ![...headings, ...rows.flat()].every(text => lesson.includes(text))) {
        throw new Error(`Learning chapter comparison missing or incomplete: ${page.path} ${stage.id}`);
      }
    }
    for (const { href, label, context } of stage.links) {
      if (!lesson.includes(`href="${href}">${label}</a>`) || !lesson.includes(context)) {
        throw new Error(`Learning topic link or summary missing: ${page.path} ${href}`);
      }
    }
    for (const route of stage.purchase?.routes || []) {
      for (const text of [route.title, route.obtained, route.distinction, ...route.steps.flatMap(step => [step.title, step.detail])]) {
        if (!lesson.includes(text)) throw new Error(`Learning purchase explanation missing: ${page.path} ${route.id}`);
      }
      for (const link of [route.tutorial, route.source]) {
        if (!lesson.includes(`href="${link.href}">${link.label}</a>`)) throw new Error(`Learning purchase destination missing: ${page.path} ${route.id}`);
      }
    }
  }
  if (page.course) {
    const { intro, approach, practice, followUp, exam, advanced, publication } = page.course;
    const definitions = intro.terms.map(({ label, detail }) => `<dt>${label}</dt><dd>${detail}</dd>`);
    const comparisons = [approach.earlier, approach.current].flatMap(({ title, steps, summary }) =>
      [`<h3>${title}</h3>`, ...steps.map(step => `<li>${step}</li>`), summary]);
    const overview = [`<h2>${intro.heading}</h2>`, intro.description, ...definitions, `<h2>${approach.heading}</h2>`, approach.intro, ...comparisons];
    if (!overview.every(fragment => content.includes(fragment))) throw new Error(`Learning course overview missing: ${page.path}`);
    if (practice) {
      const fields = practice.fields.map(({ label, value }) => `<dt>${label}</dt><dd>${value}</dd>`);
      const example = [`<h2>${practice.heading}</h2>`, practice.question, ...fields, `<p>${practice.feedback}</p>`];
      if (practice.sourceHref && practice.sourceLabel) example.push(`href="${practice.sourceHref}">${practice.sourceLabel}</a>`);
      if (!example.every(fragment => content.includes(fragment))) throw new Error(`Learning course practice missing: ${page.path}`);
    }
    if (followUp) {
      const handoff = content.split(`<section id="${followUp.id}">`)[1]?.split("</section>")[0] || "";
      const links = followUp.tutorials.flatMap(({ href, topic, context }) => [`href="${href}">${topic}</a>`, context]);
      const expected = [`<h2>${followUp.heading}</h2>`, followUp.description, `href="${page.seriesHref}">${followUp.action}</a>`, ...links];
      if (!expected.every(fragment => handoff.includes(fragment))) throw new Error(`Learning course follow-up missing: ${page.path}`);
    }
    if (exam) {
      const section = content.split(`<section id="${exam.id}">`)[1]?.split('</section>')[0] || '';
      const intro = [`<h2>${exam.heading}</h2>`, exam.description, ...exam.cases.flatMap(scenario => [scenario.heading, scenario.situation])];
      if (!content.includes(`href="#${exam.id}"`) || !intro.every(fragment => section.includes(fragment)) ||
        exam.cases.some(scenario => section.includes(scenario.decisionReason))) {
        throw new Error(`Learning exam introduction missing or answers exposed: ${page.path}`);
      }
      if (exam.afterStageId) {
        const sections = [...content.matchAll(/<section id="([^"]+)">/g)].map(match => match[1]);
        const stageNav = content.match(/<nav class="links" aria-label="学习阶段">([\s\S]*?)<\/nav>/)?.[1] || "";
        const anchors = [...stageNav.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
        if (![sections, anchors].every(order => {
          const before = order.indexOf(exam.afterStageId);
          return before !== -1 && order[before + 1] === exam.id && order.lastIndexOf(exam.id) === before + 1;
        })) {
          throw new Error(`Learning exam out of order: ${page.path}`);
        }
      }
    }
    if (advanced) {
      const separator = `<h2>${advanced.heading}</h2><section id="${advanced.fromStageId}">`;
      if (!content.includes(separator) || (exam && content.indexOf(separator) < content.indexOf(`<section id="${exam.id}">`))) {
        throw new Error(`Learning advanced section missing or out of order: ${page.path}`);
      }
    }
    if (publication) {
      const header = content.match(/<header class="hero">([\s\S]*?)<\/header>/)?.[1] || "";
      const updatedAt = formatLastmod(page.updatedAt);
      if (!header.includes(publication.publisher) || (updatedAt && !header.includes(`<time datetime="${updatedAt}">${updatedAt}</time>`))) {
        throw new Error(`Learning publisher or update time missing: ${page.path}`);
      }
    }
  }
  if (page.path === "/learn/etf") {
    const topicCatalog = content.match(/<section\b[^>]*\bid="etf-topics"[^>]*>[\s\S]*?<\/section>/)?.[0];
    if (!topicCatalog) throw new Error("ETF learning topic catalog missing");
    for (const article of LEARNING_ARTICLES) {
      if (!topicCatalog.includes(`<img src="${article.cover.src}"`)) throw new Error(`Learning list cover missing: ${article.slug}`);
      if (!topicCatalog.includes(`href="${articlePath(article)}"`)) throw new Error(`Published article missing from index: ${article.slug}`);
      await access(path.join(dist, article.cover.src.slice(1)));
    }
  }
}

for (const page of PLATFORM_PAGE_META.filter((item) => !item.robots?.includes("noindex"))) {
  const html = await readFile(htmlFile(page.path), "utf8");
  if (!html.includes(`<h1>${page.heading}</h1>`)) throw new Error(`Platform heading missing: ${page.path}`);
}
for (const route of ["/stocks", EARNINGS_SEO.path]) {
  const html = await readFile(htmlFile(route), "utf8");
  const week = html.match(/data-stock-earnings-summary="true" data-earnings-week-start="(\d{4}-\d{2}-\d{2})" data-earnings-week-end="(\d{4}-\d{2}-\d{2})"/);
  if (!week) throw new Error(`Missing week and earnings summary: ${route}`);
  const dates = [...html.matchAll(/data-earnings-date="(\d{4}-\d{2}-\d{2})"/g)].map((match) => match[1]);
  if (dates.some((date) => date < week[1] || date > week[2])) throw new Error(`Earnings outside the displayed week: ${route}`);
}


const learnHubHtml = await readFile(htmlFile("/learn"), "utf8");
const learnHub = PLATFORM_PAGE_META.find((page) => page.path === "/learn");
if (!learnHubHtml.includes(`<h1>${learnHub.heading}</h1>`) || learnHub.heading === "从零读懂 ETF") throw new Error("/learn must use the learning hub heading");
for (const href of ["/learn/etf", "/learn/stocks", "/learn/crypto", "/learn/options"]) {
  if (!learnHubHtml.includes(`href="${href}"`)) throw new Error(`/learn hub missing direction link: ${href}`);
}
for (const stageTitle of ["买一份 ETF，买到的是什么？", "ETF 主题目录"]) {
  if (learnHubHtml.includes(stageTitle)) throw new Error(`/learn hub repeats the ETF course body: ${stageTitle}`);
}
const learnEtfHtml = await readFile(htmlFile("/learn/etf"), "utf8");
if (!learnEtfHtml.includes("<h1>从零读懂 ETF</h1>")) throw new Error("/learn/etf must keep the ETF course heading");

const ipoPages = [...IPO_PAGE_META, ...ipoDetails];
if ((await readdir(dist)).includes("ipo-social")) throw new Error("Unexpected generated IPO preview files");
const ipoTitles = new Set();
const ipoDescriptions = new Set();
const ipoPathSet = new Set(ipoPages.map(page => `${origin}${page.path}`));
const ipoSitemapEntries = new Map([...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)].filter(match => ipoPathSet.has(match[1])).map(match => [match[1], match[2]]));
const ipoMarketHtml = Object.fromEntries(await Promise.all(["us", "hk", "cn"].map(async market => [market, await readFile(htmlFile(`/ipo/${market}`), "utf8")])));
if (sitemapUrls.some(url => url.startsWith(`${origin}/ipo/`) && !ipoPathSet.has(url))) throw new Error("Unknown or ineligible IPO page in sitemap");
if (!homeHtml.includes('href="/ipo"')) throw new Error("Homepage missing IPO channel link");
for (const [market, snapshot] of Object.entries(ipoSnapshots))
  console.log('IPO evidence', verifyIpoSnapshot(snapshot, ipoMarketHtml[market]));
for (const page of ipoPages) {
  const html = await readFile(htmlFile(page.path), "utf8");
  const decoded = decodeHtml(html);
  if (!html.includes('data-wise-ipo="true"') || !decoded.includes(`<h1>${page.heading}</h1>`)) throw new Error(`Missing static IPO content: ${page.path}`);
  if (ipoTitles.has(page.title) || ipoDescriptions.has(page.description)) throw new Error('Duplicate IPO metadata: '+page.path);
  ipoTitles.add(page.title);
  ipoDescriptions.add(page.description);
  if (html.includes('/ipo-social/') || /<meta (?:name|property)="(?:og|twitter):image"/.test(html)) {
    throw new Error('IPO pages must share text only: ' + page.path);
  }
  if (page.record) {
    const snapshot = ipoSnapshots[page.market];
    if (!decoded.includes('上次完整更新 ' + (snapshot.updatedAt || '待确认')) ||
        (snapshot.partialUpdatedAt && !decoded.includes('部分资料补充 ' + snapshot.partialUpdatedAt))) {
      throw new Error('IPO detail update dates differ from market snapshot: ' + page.path);
    }
    if (!decoded.includes(page.summary) || (ipoDetails.some(p=>p.market===page.market && p.path!==page.path) && !html.includes('同市场新股对照'))) throw new Error('IPO facts or peer links missing: '+page.path);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json" data-wise-ipo="true">([\s\S]*?)<\/script>/)?.[1] || 'null');
    if (data?.url!==origin+page.path || data?.about?.name!==(page.record.fullNameZh || page.record.name) || !data?.citation?.length) throw new Error('Invalid issuer structured data: '+page.path);
  }
  if (page.path==='/ipo/history' && !html.includes('月度胜率')) throw new Error('IPO monthly summary missing');
  if (!sitemapUrls.includes(`${origin}${page.path}`)) throw new Error(`Missing IPO sitemap URL: ${page.path}`);
  const expectedLastmod = formatLastmod(ipoPageLastmod(page, ipoSnapshots));
  const sitemapItem = ipoSitemapEntries.get(`${origin}${page.path}`) || "";
  if (expectedLastmod ? !sitemapItem.includes(`<lastmod>${expectedLastmod}</lastmod>`) : sitemapItem.includes("<lastmod>")) throw new Error(`IPO sitemap date must reflect material data changes: ${page.path}`);
  if (page.record) {
    if (!ipoMarketHtml[page.market].includes(`href="${page.path}"`)) throw new Error(`IPO detail has no market page link: ${page.path}`);
    if (!decoded.includes(ipoSourceUrl(page.record.sourceUrl)) || !html.includes('data-ipo-detail=')) throw new Error(`IPO detail source unavailable: ${page.path}`);
  } else {
    for (const destination of IPO_PAGE_META) if (!html.includes(`href="${destination.path}"`)) throw new Error(`IPO navigation missing ${destination.path}: ${page.path}`);
  }
}
const ipoHome = decodeHtml(await readFile(htmlFile("/ipo"), "utf8"));
for (const guide of IPO_GUIDES) if (!ipoHome.includes(`href="${guide.href}"`)) throw new Error(`Missing official IPO tutorial link: ${guide.id}`);
if (!ipoHome.includes(`href="${IPO_SERVICE_URL}"`)) throw new Error("Missing main-site IPO service link");
const macroHtml = await readFile(htmlFile(MACRO_SEO.path), "utf8");
for (const page of MACRO_PAGES) {
  const html = await readFile(htmlFile(page.path), "utf8");
  if (!html.includes('data-macro-indicator="'+page.slug+'"') || !html.includes('href="'+page.source+'"')
      || !macroHtml.includes('href="'+page.path+'"') || !sitemap.includes('<loc>'+origin+page.path+'</loc>')) {
    throw new Error('Incomplete macro indicator route or missing calendar entry: '+page.path);
  }
}
if (!macroHtml.includes('data-us-macro-summary="true"') || !macroHtml.includes("怎样读美国经济数据")) {
  throw new Error("The US macro URL needs its own readable static calendar and explanation");
}
if (!sitemap.includes(`<loc>${origin}${MACRO_SEO.path}</loc>`)) {
  throw new Error("The US macro URL is missing from the sitemap");
}

console.log(`Verified ${routes.length} statically discoverable SEO routes.`);
