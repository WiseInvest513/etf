import releases from '../src/changelog/releases.json' with { type: 'json' };
import { holdPages, holdSitemapEntries } from './hold/seo.mjs';
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LEARNING_PAGES, learningCatalogFallback, learningFallback, learningStructuredData } from "../src/learn/learning-seo.js";
import { LEARN_INDEX_PAGES } from "../src/learn/learning-index-model.js";
import { LEARNING_DIRECTIONS } from "../src/learn/learning-route-meta.js";
import { BASKET_IMAGE } from "../src/learn/learning-content.js";
import {
  categoryLabel,
  productRoute,
} from "../src/product/product-detail-model.js";
import { productResearchFor } from "../src/product/product-research.js";
import {
  CATEGORY_PAGE_META,
  COST_TOOL_SEO,
  EARNINGS_SEO,
  GUIDE_SEO,
  HOME_SEO,
  MAIN_SITE_TUTORIALS,
  MACRO_SEO,
  ONCHAIN_SEO,
  PRIVATE_SEO_PAGES,
  SITE_ORIGIN,
  TODAY_FAQS,
  TODAY_PAGE_META,
  faqStructuredData,
  productSeoTitle,
} from "../src/seo/seo-content.js";
import { publicObservation, formatAsOf, formatLastmod, snapshotByCode } from "../src/seo/daily-snapshot.js";
import { closeNote, closeSummary } from "../src/seo/etf-close.js";
import { productBreadcrumb } from "../src/seo/product-breadcrumb.js";
import { productEvidence } from "../src/seo/product-evidence.js";
import { quotaSummary } from "../src/seo/quota-summary.js";
import { quotaAuditSummary } from "./audit_quota_notices.mjs";
import { etfHistoryHtml, quotaHistoryHtml } from "../src/seo/product-history.js";
import { loadCloseArchive, loadQuotaArchive, loadDailySnapshot, loadEarningsCalendarSnapshot, loadMacroCalendarSnapshot } from "./load-daily-snapshot.mjs";
import { buildSitemapXml, writeSitemap } from "./generate_sitemap.mjs";
import { PLATFORM_PAGE_META } from "../src/platform/platform-model.js";
import { getStockCompanyPage, stockCompanyPageFromPath } from "../stocks-preview/company-seo.js";
import { CRYPTO_ASSET_PAGES, cryptoAssetPageFromPath } from "../src/crypto/crypto-seo.js";
import { assetStructuredData, homeStructuredData, platformWebPageStructured } from "../src/seo/asset-structured.js";
import { HOME_LEARNING_SERIES, homeLearningHref } from "../src/platform/home-learning-links.js";
import { LEGACY_ROUTES } from "../src/navigation/legacy-routes.js";
import { loadHubAssets, platformFallback } from "../src/seo/platform-prerender.js";
import { marketContentLastmods } from "../src/seo/market-lastmods.js";
import { IPO_PAGE_META, getIpoDetailPages } from "../src/ipo/ipo-seo.js";
import { ipoFallback, ipoStructuredData } from "../src/ipo/ipo-prerender.js";
import { loadIpoSnapshots } from "./ipo-seo-data.mjs";
import { EARNINGS_CALENDAR_API_PATH, EARNINGS_SOURCE_URL } from "../stocks-preview/earnings-calendar-model.js";
import { STOCK_SNAPSHOT_SEED_ID } from "../src/data/stock-snapshot-seed.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const origin = SITE_ORIGIN;
const catalog = JSON.parse(await readFile(path.join(root, "catalog/products.v1.json"), "utf8"));
const builtIndex = path.join(dist, "index.html");
const templateFile = path.join(root, "scripts/.spa-template.html");
const builtHtml = await readFile(builtIndex, "utf8");
if (!builtHtml.includes("data-wise-home")) {
  await writeFile(templateFile, builtHtml, "utf8");
}
const template = builtHtml.includes("data-wise-home")
  ? await readFile(templateFile, "utf8")
  : builtHtml;
if (template.includes("data-wise-home") || !template.includes('<div id="root"></div>')) {
  throw new Error("SEO generation needs the clean Vite index.html. Run the Vite build first.");
}
const [snapshot, earningsCalendar, macroCalendar, quotaArchive, etfArchive] = await Promise.all([
  loadDailySnapshot(),
  loadEarningsCalendarSnapshot(),
  loadMacroCalendarSnapshot(),
  loadQuotaArchive(),
  loadCloseArchive(),
]);
const dailyByCode = snapshotByCode(snapshot);
const fundAsOf = formatAsOf(snapshot.funds.as_of);
const etfAsOf = formatAsOf(snapshot.etfs.as_of);
const buildNow = new Date();
const buildDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(buildNow);
console.log(quotaAuditSummary(quotaArchive, buildDate));


const escapeHtml = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");
const jsonForHtml = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");
const finite = (value) => value !== null && value !== "" && Number.isFinite(Number(value));
const display = (value, suffix = "") => finite(value) ? `${Number(value).toFixed(2)}${suffix}` : "暂无";

function replaceHead(html, { title, description, url, structured, marker, robots, image }) {
  let next = html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${escapeHtml(title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${escapeHtml(url)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, url
      ? `<link rel="canonical" href="${escapeHtml(url)}" />`
      : "");
  const robotsTag = robots ? `<meta name="robots" content="${escapeHtml(robots)}" />\n    ` : "";
  if (image) next = next.replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${escapeHtml(image)}" />`);
  const twitterImage = image ? `<meta name="twitter:image" content="${escapeHtml(image)}" />\n    ` : "";
  const structuredTag = structured
    ? `<script type="application/ld+json" ${marker}>${jsonForHtml(structured)}</script>\n  `
    : "";
  next = next.replace("</head>", `    ${robotsTag}${twitterImage}<meta name="twitter:title" content="${escapeHtml(title)}" />\n    <meta name="twitter:description" content="${escapeHtml(description)}" />\n    ${structuredTag}</head>`);
  return next;
}

function withFallback(html, content) {
  return html.replace('<div id="root"></div>', `<div id="root">${content}</div>`);
}

function withStockSnapshot(html, seeds) {
  if (!Object.keys(seeds).length) return html;
  const script = `<script type="application/json" id="${STOCK_SNAPSHOT_SEED_ID}">${jsonForHtml(seeds)}</script>`;
  return html.replace('<div id="root"></div>', () => `${script}\n<div id="root"></div>`);
}

const fallbackStyle = `<style>
  .seo-fallback{box-sizing:border-box;max-width:1120px;margin:0 auto;padding:46px 24px 70px;color:#182238;font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif}.seo-fallback *{box-sizing:border-box}.seo-fallback a{color:#2164d7;text-decoration:none}.seo-fallback nav{display:flex;gap:16px;padding-bottom:28px;border-bottom:1px solid #e7ebf1;font-size:14px;font-weight:700}.seo-fallback .hero{padding:52px 0 36px}.seo-fallback .eyebrow{color:#2d68dc;font-size:12px;font-weight:800;letter-spacing:.12em}.seo-fallback h1{max-width:900px;margin:14px 0 16px;font-size:clamp(32px,6vw,62px);line-height:1.08;letter-spacing:-.04em}.seo-fallback h2{margin:42px 0 16px;font-size:24px}.seo-fallback .lead{max-width:800px;color:#667389;font-size:17px;line-height:1.8}.seo-fallback .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.seo-fallback .card{padding:22px;border:1px solid #e1e6ef;border-radius:16px;background:#f8faff}.seo-fallback .card small{display:block;color:#8a96aa}.seo-fallback .card b{display:block;margin-top:8px;font-size:20px}.seo-fallback .note{margin-top:24px;padding:20px;border-radius:14px;background:#edf5ff;color:#365070;line-height:1.7}.seo-fallback .links{display:flex;flex-wrap:wrap;gap:10px;margin-top:28px}.seo-fallback .links a{padding:9px 12px;border:1px solid #d8e2f3;border-radius:10px;background:#fff;font-size:13px;font-weight:700}.seo-fallback .faq{display:grid;gap:10px}.seo-fallback .faq article{padding:18px 20px;border:1px solid #e1e6ef;border-radius:12px}.seo-fallback .faq h3{margin:0 0 8px;font-size:16px}.seo-fallback .faq p{margin:0;color:#667389;line-height:1.7}@media(max-width:720px){.seo-fallback{padding:24px 16px 48px}.seo-fallback .grid{grid-template-columns:repeat(2,minmax(0,1fr))}.seo-fallback .hero{padding-top:34px}}
</style>`;

function siteNav() {
  return `<nav><a href="/">WiseTicks</a><a href="/stocks">美股</a><a href="/hold">名人持仓与机构 13F</a><a href="${EARNINGS_SEO.path}">美股财报日历</a><a href="/ipo">IPO 日历与新股研究</a><a href="/crypto">加密</a><a href="/indices">指数</a><a href="/learn">学习</a><a href="/today/qdii-limits">今日额度</a><a href="/etf?sort=premium&amp;direction=desc">今日溢价</a></nav>`;
}

function tutorialLinks() {
  const links = MAIN_SITE_TUTORIALS.map((item) => `<a href="${escapeHtml(item.href)}" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`).join("");
  return `<h2>接着看主站教程</h2><div class="links">${links}<a href="https://www.wise-invest.org/articles/series/nasdaq-investing" rel="noopener noreferrer">纳指投资系列</a></div>`;
}

function productSnapshotRow(product) {
  const hit = dailyByCode.get(String(product.code));
  return hit?.kind === product.product_type ? hit.row : null;
}

function snapshotText(kind, row) {
  return publicObservation(kind, row, snapshot, buildDate).text;
}

function productSnapshotLink(product) {
  const daily = snapshotText(product.product_type, productSnapshotRow(product));
  return `<a href="${productRoute(product)}">${escapeHtml(product.name)}（${escapeHtml(product.code)}） · ${escapeHtml(daily)}</a>`;
}

function productResearchFallback(research) {
  const topics = research.topics.map(({ title, text, links }) => {
    const sourceLinks = links.map(({ label, href }) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`).join("");
    return `<article><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p><div class="links">${sourceLinks}</div></article>`;
  }).join("");
  return `<section id="product-research" aria-labelledby="product-research-heading"><h2 id="product-research-heading">${escapeHtml(research.title)}</h2><div class="faq">${topics}</div></section>`;
}

function productFact(label, value) {
  return `<div class="card"><small>${escapeHtml(label)}</small><b>${escapeHtml(value)}</b></div>`;
}

function datedProductValue(value, date, digits, unit = "") {
  const asOf = formatAsOf(date);
  const number = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return asOf && Number.isFinite(number) && number > 0
    ? `${number.toFixed(digits)}${unit}（${asOf}）`
    : "待确认";
}

function productFallback(product, research) {
  const snapshotData = product.static_snapshot || {};
  const isEtf = product.product_type === "etf";
  const recentRoute = isEtf ? "/etf?sort=premium&direction=desc" : "/today/qdii-limits";
  const recentLabel = isEtf ? "查看 ETF 溢价列表" : "查看基金申购额度列表";
  const row = productSnapshotRow(product);
  const classification = product.tracking_index
    ? productFact("跟踪指数", product.tracking_index)
    : productFact("收录分类", categoryLabel(product));
  const dateNote = isEtf
    ? (publicObservation("etf", row, snapshot, buildDate).usable
      ? (formatAsOf(row.premium_quote_as_of ?? row.quote_as_of) === formatAsOf(row.premium_nav_as_of ?? row.nav_as_of ?? row.nav_date)
        ? "同日收盘折溢价率 =（收盘价 ÷ 同日净值 − 1）× 100%。"
        : "跨日估算 =（场内价格 ÷ 已公布净值 − 1）× 100%。跨日估算不是实时行情，不参与下方历史分位。")
      : closeNote(row, buildDate))
    : "净值和申购额度分别标注日期。额度反映已收录的代销渠道，申购前请核对实际销售平台。";
  return `${fallbackStyle}<main class="seo-fallback">
    ${siteNav()}
    <section class="hero"><span class="eyebrow">${escapeHtml(categoryLabel(product))} · ${escapeHtml(product.code)}</span><h1>${escapeHtml(product.name)}</h1><p class="lead">${escapeHtml(research.description)}</p></section>
    <section class="grid">
      ${productFact(isEtf ? "最近收录溢价" : "最近收录代销额度", snapshotText(product.product_type, row))}
      ${isEtf ? productFact("场内价格", datedProductValue(row?.market_price, row?.premium_quote_as_of ?? row?.quote_as_of, 4, " 元")) : ""}
      ${productFact("基金净值", datedProductValue(row?.nav, row?.premium_nav_as_of ?? row?.nav_as_of ?? row?.nav_date, 4))}
      ${isEtf && Number.isFinite(row?.turnover_cny_100m) && row.turnover_cny_100m > 0
        ? productFact("成交额", datedProductValue(row.turnover_cny_100m, row.quote_as_of, 2, " 亿元")) : ""}
      ${classification}
      ${productFact("基金规模", datedProductValue(snapshotData.scale, snapshotData.scale_as_of, 2, " 亿元"))}
      ${productFact("参考运作费率", display(snapshotData.fee, "%"))}
    </section>
    <p class="note">${dateNote}</p>
    ${isEtf ? etfHistoryHtml(product.code,buildDate,etfArchive) : quotaHistoryHtml(product,quotaArchive,buildDate,escapeHtml)}
    ${productResearchFallback(research)}
    <div class="links"><a href="${escapeHtml(recentRoute)}">${recentLabel}</a><a href="/guide">比较购买路径</a></div>
    ${tutorialLinks()}
  </main>`;
}

const todayPages = Object.entries(TODAY_PAGE_META).map(([kind, meta]) => ({
  ...meta,
  kind,
  lead: meta.description,
  faqs: TODAY_FAQS[kind],
  products: catalog.products.filter((item) => kind === "limits" ? item.product_type === "fund" : item.product_type === "etf"),
}));

const categoryPages = Object.entries(CATEGORY_PAGE_META).map(([key, meta]) => ({
  ...meta,
  key,
  products: catalog.products.filter((item) => meta.productType
    ? item.product_type === meta.productType
    : item.categories.includes(meta.category)),
}));

function etfCloseFallback(sections) {
  const groups = sections.map(({title,note,items}) => {
    const links = items.map(({product,row,point}) => {
      const facts = [point.usable ? point.text : closeNote(row, buildDate)];
      if (point.usable && Number.isFinite(row.turnover_cny_100m) && row.turnover_cny_100m > 0 &&
          formatAsOf(row.quote_as_of) === point.asOf) facts.push("成交额 " + row.turnover_cny_100m.toFixed(2) + " 亿元");
      if (Number.isFinite(product.static_snapshot?.fee)) facts.push("参考运作费率 " + product.static_snapshot.fee.toFixed(2) + "%");
      return `<li><a href="${productRoute(product)}">${escapeHtml(product.name)}（${escapeHtml(product.code)}）</a> · ${escapeHtml(facts.join(" · "))}</li>`;
    }).join("");
    return `<section><h2>${escapeHtml(title)}</h2><p>${escapeHtml(note)}</p><ul>${links}</ul></section>`;
  }).join("");
  return `<p>收盘参考折溢价率 =（场内价格 ÷ 已公布净值 − 1）× 100%。正值为溢价，负值为折价。跨日比较可能包含汇率与指数变动，非实时行情。</p>${groups}`;
}

function categoryFallback(page, sections) {
  const links = page.products.map(productSnapshotLink).join("");
  const asOf = page.productType === "etf" ? etfAsOf : formatAsOf(snapshot.funds.categories?.[page.category]?.as_of);
  return `${fallbackStyle}<main class="seo-fallback">
    ${siteNav()}
    <section class="hero"><span class="eyebrow">FUND COMPARISON${asOf ? ` · ${escapeHtml(asOf)}` : ""}</span><h1>${escapeHtml(page.heading)}</h1><p class="lead">${escapeHtml(page.lead)}</p></section>
    <p class="note">以下为最近收录的快照，每项按原始日期显示。较早的数据标记为历史快照，缺失数据标记为待确认。</p>
    ${sections ? etfCloseFallback(sections) : `<h2>可比较的产品</h2><div class="links">${links}</div>`}
    ${tutorialLinks()}
  </main>`;
}

async function writeRoute(route, html) {
  const destination = route === "/"
    ? path.join(dist, "index.html")
    : path.join(dist, route.slice(1), "index.html");
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, html, "utf8");
}

function websiteStructured(name, description, url) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name,
    description,
    url,
    isPartOf: { "@type": "WebSite", name: "WiseTicks", url: origin },
  };
}

for (const product of catalog.products) {
  const route = productRoute(product);
  const url = `${origin}${route}`;
  const title = productSeoTitle(product);
  const research = productResearchFor(product, catalog.products);
  if (!research) throw new Error(`Missing product research: ${product.code}`);
  const description = research.description;
  const structured = {
    ...websiteStructured(title, description, url),
    breadcrumb: productBreadcrumb(product),
    ...productEvidence(product, research, publicObservation(product.product_type, productSnapshotRow(product), snapshot, buildDate)),
  };
  let html = replaceHead(template, {
    title,
    description,
    url,
    structured,
    marker: `data-wise-product="${escapeHtml(product.code)}"`,
  });
  html = withFallback(html, productFallback(product, research));
  await writeRoute(route, html);
}

for (const page of categoryPages) {
  const sections = page.productType === "etf" ? closeSummary(page.products, dailyByCode, snapshot, buildDate) : null;
  const ordered = sections ? sections.flatMap(group => group.items.map(item => item.product)) : page.products;
  const url = `${origin}${page.path}`;
  const structured = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.heading,
    description: page.description,
    url,
    isPartOf: { "@type": "WebSite", name: "WiseTicks", url: origin },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: page.products.length,
      itemListElement: ordered.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: `${product.name}（${product.code}）`,
        url: `${origin}${productRoute(product)}`,
      })),
    },
  };
  let html = replaceHead(template, {
    title: page.title,
    description: page.description,
    url,
    structured,
    marker: `data-wise-category="${page.key}"`,
  });
  html = withFallback(html, categoryFallback(page, sections));
  await writeRoute(page.path, html);
}

for (const page of todayPages) {
  const url = `${origin}${page.path}`;
  const structured = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.title.replace(" - WiseTicks", ""),
    description: page.description,
    url,
    isPartOf: { "@type": "WebSite", name: "WiseTicks", url: origin },
    mainEntity: faqStructuredData(page.faqs),
  };
  const asOf = page.kind === "limits" ? fundAsOf : etfAsOf;
  const links = page.products.map(productSnapshotLink).join("");
  const faq = page.faqs.map((item) => `<article><h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p></article>`).join("");
  const eyebrow = asOf ? `DAILY DATA · ${asOf}` : "DAILY DATA";
  const fallback = `${fallbackStyle}<main class="seo-fallback">${siteNav()}<section class="hero"><span class="eyebrow">${escapeHtml(eyebrow)}</span><h1>${escapeHtml(page.heading)}</h1><p class="lead">${escapeHtml(page.lead)}</p></section><p class="note">${page.kind === 'limits' ? '以下为预生成的历史快照。加载后请按各基金的代销日期核对当日更新，缺失时显示“待确认”。' : '每项额度以标注日期和销售渠道为准。上一期数据标为历史快照，缺失时显示“待确认”。'}</p>${page.kind === "limits" ? quotaSummary(quotaArchive,page.products,buildDate,escapeHtml) : ""}<div class="links">${links}</div><h2>常见问题</h2><section class="faq">${faq}</section>${tutorialLinks()}</main>`;
  let html = replaceHead(template, {
    title: page.title,
    description: page.description,
    url,
    structured,
    marker: `data-wise-today="${page.kind}"`,
  });
  html = withFallback(html, fallback);
  await writeRoute(page.path, html);
}

for (const page of LEARNING_PAGES) {
  let html = replaceHead(template, {
    title: page.title, description: page.description, url: page.canonical || `${origin}${page.path}`,
    structured: learningStructuredData(page, origin), marker: 'data-wise-learning="true"',
  });
  html = html.replace(/<meta property="og:type" content="[^"]*"\s*\/>/, `<meta property="og:type" content="website" />`)
    .replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${origin}${page.article?.cover.src || BASKET_IMAGE.src}" />`);
  html = withFallback(html, `${fallbackStyle}<style>.seo-fallback article>section{margin-top:42px}.seo-fallback article p{line-height:1.95;margin:18px 0}.seo-fallback figure{margin:28px 0}.seo-fallback figcaption{font-size:12px;color:#73839b}.seo-fallback table{border-collapse:collapse;width:100%;min-width:520px;font-size:14px}.seo-fallback th,.seo-fallback td{padding:14px;border:1px solid #e1e6ef;text-align:left}.seo-fallback caption{text-align:left;margin:12px 0}.seo-fallback li{margin:12px 0}</style>${learningFallback(page)}${tutorialLinks()}`);
  await writeRoute(page.path, html);
}

const guideMethods = [
  { title: "场外 QDII", detail: "用支付宝、天天基金或基金公司直销，按公布净值申购。先看今日是否开放、限额多少，再比较费率和确认规则。" },
  { title: "场内 ETF", detail: "用 A 股证券账户买卖。交易时段内按市场价格成交，买之前先看溢价、成交额和净值日期。" },
  { title: "美股直购", detail: "通过海外券商直接买 QQQ、VOO 等美国市场 ETF。需要先开户，并了解外汇额度与交易规则。" },
];
{
  const url = `${origin}${GUIDE_SEO.path}`;
  const cards = guideMethods.map((item) => `<div class="card"><small>购买路径</small><b>${escapeHtml(item.title)}</b><p class="lead" style="margin:12px 0 0;font-size:14px">${escapeHtml(item.detail)}</p></div>`).join("");
  const fallback = `${fallbackStyle}<main class="seo-fallback">${siteNav()}<section class="hero"><span class="eyebrow">HOW TO BUY</span><h1>${escapeHtml(GUIDE_SEO.heading)}</h1><p class="lead">${escapeHtml(GUIDE_SEO.lead)}</p></section><section class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${cards}</section><p class="note">额度、溢价和产品状态以带日期的当日快照为准。选好路径后，再去今日工具页核对数字，或在工具台计算买入成本。</p><div class="links"><a href="/today/qdii-limits">查看今日额度</a><a href="/etf?sort=premium&amp;direction=desc">查看今日溢价</a><a href="${COST_TOOL_SEO.path}">计算买入成本</a><a href="/onchain">比较链上美股</a></div>${tutorialLinks()}</main>`;
  let html = replaceHead(template, {
    title: GUIDE_SEO.title,
    description: GUIDE_SEO.description,
    url,
    structured: websiteStructured(GUIDE_SEO.heading, GUIDE_SEO.description, url),
    marker: 'data-wise-guide="true"',
  });
  await writeRoute(GUIDE_SEO.path, withFallback(html, fallback));
}

{
  const url = `${origin}${ONCHAIN_SEO.path}`;
    const fallback = `${fallbackStyle}<main class="seo-fallback">${siteNav()}<section class="hero"><span class="eyebrow">TOKENIZED US STOCKS</span><h1>${escapeHtml(ONCHAIN_SEO.heading)}</h1><p class="lead">${escapeHtml(ONCHAIN_SEO.lead)}</p></section><section class="grid"><div class="card"><small>Bitget · rToken</small><b>rQQQ / rVOO / rSPY</b><p class="lead" style="margin:12px 0 0;font-size:14px">官方说明强调与底层美股 ETF 对应的经济敞口；资格、托管证明与赎回条款需单独核对。</p></div><div class="card"><small>Binance · bStocks</small><b>QQQB 等代币化现货</b><p class="lead" style="margin:12px 0 0;font-size:14px">官方产品清单指向受监管托管与 BNB Chain 流通；证券权利与转换规则以产品条款为准。</p></div><div class="card"><small>场外 QDII</small><b>先看额度</b></div><div class="card"><small>场内 ETF</small><b>先看溢价</b></div></section><p class="note">链上路径适合已经理解稳定币和交易平台规则的人。本页不做收益承诺；若你主要在国内账户配置纳指或标普500，可先回到三种购买方式对比，并核对今日额度和溢价。</p><div class="links"><a href="/guide">三种购买路径对比</a><a href="/today/qdii-limits">今日额度</a><a href="/etf?sort=premium&amp;direction=desc">今日溢价</a><a href="https://www.wise-invest.org/articles/crypto/bitget-register" rel="noopener noreferrer">Bitget 教程</a><a href="https://www.wise-invest.org/articles/crypto/binance-register" rel="noopener noreferrer">币安教程</a></div>${tutorialLinks()}</main>`;
  let html = replaceHead(template, {
    title: ONCHAIN_SEO.title,
    description: ONCHAIN_SEO.description,
    url,
    structured: websiteStructured(ONCHAIN_SEO.heading, ONCHAIN_SEO.description, url),
    marker: 'data-wise-onchain="true"',
  });
  await writeRoute(ONCHAIN_SEO.path, withFallback(html, fallback));
}

{
  const url = `${origin}/`;
  const fundRows = snapshot.funds.data
    .filter((row) => publicObservation("fund", row, snapshot, buildDate).usable && ["open", "limited"].includes(row.subscription_channels?.agency?.status ?? row.subscription_status))
    .slice(0, 5)
    .map((row) => {
      const product = catalog.products.find((item) => String(item.code) === String(row.code));
      const href = product?.product_type === "fund" ? productRoute(product) : TODAY_PAGE_META.limits.path;
      return `<a href="${href}">${escapeHtml(row.name || row.code)} · ${escapeHtml(snapshotText("fund", row))}</a>`;
    })
    .join("");
  const etfRows = snapshot.etfs.data
    .filter((row) => publicObservation("etf", row, snapshot, buildDate).usable)
    .slice(0, 5)
    .map((row) => {
      const product = catalog.products.find((item) => String(item.code) === String(row.code));
      const href = product?.product_type === "etf" ? productRoute(product) : "/etf?sort=premium&amp;direction=desc";
      return `<a href="${href}">${escapeHtml(row.name || row.code)} · ${escapeHtml(snapshotText("etf", row))}</a>`;
    }).join("");
  const sections = `
    <h2>市场行情</h2>
    <div class="links"><a href="/stocks">美股快讯</a><a href="/indices">指数与基金总览</a><a href="/crypto">Web3 快讯与行情</a>${CRYPTO_ASSET_PAGES.map(asset=>`<a href="${escapeHtml(asset.path)}">${escapeHtml(asset.heading)}</a>`).join("")}${["NVDA","MU","AVGO","MSFT"].map(getStockCompanyPage).filter(Boolean).map(company=>`<a href="${escapeHtml(company.path)}">${escapeHtml(company.heading)}</a>`).join("")}</div>
    <h2>最近收录的申购额度</h2>
    <p>额度对应标注日期及代销渠道，下单时请核对渠道的实际状态。</p>
    <div class="links">${fundRows || "<span>暂无已确认的开放或限额申购快照</span>"}<a href="/today/qdii-limits">查询申购额度</a></div>
    <h2>最近收录的场内溢价</h2>
    <p>参考溢价以各产品标注的价格和净值日期为准。</p>
    <div class="links">${etfRows || "<span>暂无可用溢价快照</span>"}<a href="/etf?sort=premium&amp;direction=desc">查看场内 ETF 溢价</a></div>
    <h2>宏观与财报日历</h2>
    <div class="links"><a href="${MACRO_SEO.path}">美国宏观日历</a><a href="${EARNINGS_SEO.path}">美股财报日历</a><a href="/stocks?view=events">统一事件日历</a></div>
    <h2>常用工具</h2>
    <div class="links"><a href="/guide">购买路径</a><a href="/tools?view=compare">产品对比</a><a href="${COST_TOOL_SEO.path}">买入成本</a><a href="/tools?view=dca">定投计算器</a><a href="/tools">全部工具</a></div>
    <h2>最近更新</h2>
    <div class="links"><a href="${homeLearningHref("/articles")}">查看主站最近文章</a><a href="/changelog">WiseTicks 更新日志</a></div>
    <h2>猜你想要学习</h2>
    <div class="links">${HOME_LEARNING_SERIES.map(({ slug, title }) => `<a href="${homeLearningHref(`/articles/series/${slug}`)}">${escapeHtml(title)}</a>`).join("")}<a href="/learn">WiseTicks 学习中心</a></div>`;
  const fallback = `${fallbackStyle}
    <style>.seo-home .hero{padding:20px 0 0}.seo-home h1{font-size:clamp(23px,4vw,34px);letter-spacing:0}.seo-home h2{margin:22px 0 8px;font-size:20px}.seo-home .links{margin-top:8px}.seo-home nav{flex-wrap:wrap;padding-bottom:16px}</style>
    <main class="seo-fallback seo-home">${siteNav()}<section class="hero"><h1>${escapeHtml(HOME_SEO.heading)}</h1><p class="lead">${escapeHtml(HOME_SEO.lead)}</p></section>${sections}</main>`;
  let html = replaceHead(template, {
    title: HOME_SEO.title,
    description: HOME_SEO.description,
    url,
    structured: homeStructuredData(HOME_SEO),
    marker: 'data-wise-home="true"',
  });
  await writeRoute("/", withFallback(html, fallback));
}

const hubAssets = { ...(await loadHubAssets(root, earningsCalendar)), macroCalendar };
const coverage = hubAssets.calendar?.coverage || [];
const earningsUpdatedAt = coverage.map(day => day.lastSuccessAt).filter(value =>
  formatLastmod(value) && Date.parse(value) <= Number(buildNow)
).sort((left, right) => Date.parse(right) - Date.parse(left))[0];
const earningsSeed = earningsUpdatedAt ? {
  status: 'stale',
  data: { timezone: 'America/New_York', provider: 'Nasdaq', sourceUrl: EARNINGS_SOURCE_URL, coverage, updatedAt: earningsUpdatedAt },
} : null;
for (const page of PLATFORM_PAGE_META) {
  const url=`${origin}${page.path}`;
  const fallback=`${fallbackStyle}<main class="seo-fallback">${platformFallback({ page, navHtml: siteNav(), assets: hubAssets, escape: escapeHtml, now: buildNow })}</main>`;
  let pageTemplate = page.path === EARNINGS_SEO.path
    ? template.replace("</head>", `  <link rel="preload" href="${EARNINGS_CALENDAR_API_PATH}" as="fetch" crossorigin="anonymous" />\n</head>`)
    : template;
  if (page.path === EARNINGS_SEO.path && earningsSeed) {
    pageTemplate = withStockSnapshot(pageTemplate, { [EARNINGS_CALENDAR_API_PATH]: earningsSeed });
  }
  if ((page.path === MACRO_SEO.path || page.path.startsWith(MACRO_SEO.path+'/')) && macroCalendar?.status !== 'unavailable' && macroCalendar?.data?.releases?.length) {
    pageTemplate = withStockSnapshot(pageTemplate, { '/api/market/macro': macroCalendar });
  }
  const asset = stockCompanyPageFromPath(page.path) || cryptoAssetPageFromPath(page.path);
  const html = replaceHead(pageTemplate, {
    title: page.title, description: page.description, url,
    structured: asset ? assetStructuredData(asset) : platformWebPageStructured(page),
    marker: asset ? 'data-wise-asset-detail="true"' : 'data-wiseticks-platform="true"', robots: page.robots,
  });
  await writeRoute(page.path,withFallback(html,fallback));
  if (page.path === '/changelog') {
    await writeFile(path.join(dist,'changelog/releases.json'),JSON.stringify(releases));
  }
}

// Generate from the same IPO snapshot files copied into dist by Vite.
const ipoSnapshots = await loadIpoSnapshots(dist);
const ipoPages = [...IPO_PAGE_META, ...getIpoDetailPages(ipoSnapshots)];
await rm(path.join(dist, "ipo"), { recursive: true, force: true });
// IPO links share the title and summary only. Other channels keep their own artwork.
const ipoTemplate = template
  .replace(/<meta property="og:image"[^>]*>/g, "")
  .replace('content="summary_large_image"', 'content="summary"');
for (const page of ipoPages) {
  const html = replaceHead(ipoTemplate, { title: page.title, description: page.description,
    url: `${origin}${page.path}`, structured: ipoStructuredData(page, origin), marker: 'data-wise-ipo="true"' });
  await writeRoute(page.path, withFallback(html, `${fallbackStyle}${ipoFallback(page, ipoSnapshots, siteNav())}`));
}

const holdingPages = await holdPages();
for (const page of holdingPages) {
  const html = replaceHead(template, { title: page.title, description: page.description,
    url: `${origin}${page.path}`, structured: page.structured, marker: 'data-wise-hold="true"' });
  await writeRoute(page.path, withFallback(html, `${fallbackStyle}<main class="seo-fallback">${siteNav()}${page.body}</main>`));
}

function courseOverview({ intro, approach }) {
  const terms = intro.terms.map(({ label, detail }) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(detail)}</dd>`).join("");
  const approaches = [approach.earlier, approach.current].map(({ title, steps, summary }) => {
    const sequence = steps.map(step => `<li>${escapeHtml(step)}</li>`).join("");
    return `<article><h3>${escapeHtml(title)}</h3><ol>${sequence}</ol><p>${escapeHtml(summary)}</p></article>`;
  }).join("");
  return `<section><h2>${escapeHtml(intro.heading)}</h2><p>${escapeHtml(intro.description)}</p><dl>${terms}</dl></section>
    <section><h2>${escapeHtml(approach.heading)}</h2><p>${escapeHtml(approach.intro)}</p>${approaches}</section>`;
}

function coursePractice({ heading, question, fields, feedback, sourceHref, sourceLabel }, withinLesson = false) {
  const example = fields.map(({ label, value }) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("");
  const source = sourceHref && sourceLabel ? `<p><a href="${escapeHtml(sourceHref)}">${escapeHtml(sourceLabel)}</a></p>` : "";
  const container = withinLesson ? "aside" : "section";
  const headingTag = withinLesson ? "h3" : "h2";
  return `<${container}><${headingTag}>${escapeHtml(heading)}</${headingTag}><p>${escapeHtml(question)}</p><dl>${example}</dl><p>${escapeHtml(feedback)}</p>${source}</${container}>`;
}

function courseFollowUp({ id, heading, description, action, tutorials }, seriesHref) {
  const links = tutorials.map(({ topic, href, context }) => `<li><h3><a href="${escapeHtml(href)}">${escapeHtml(topic)}</a></h3><p>${escapeHtml(context)}</p></li>`).join("");
  return `<section id="${escapeHtml(id)}"><h2>${escapeHtml(heading)}</h2><p>${escapeHtml(description)}</p>
    <p><a href="${escapeHtml(seriesHref)}">${escapeHtml(action)}</a></p><ol>${links}</ol></section>`;
}

function courseComparison({ caption, headings, rows, note }) {
  const header = headings.map(heading => `<th scope="col">${escapeHtml(heading)}</th>`).join("");
  const values = rows.map(([label, ...cells]) => `<tr><th scope="row">${escapeHtml(label)}</th>${cells.map(cell => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("");
  return `<table><caption>${escapeHtml(caption)}</caption><thead><tr>${header}</tr></thead><tbody>${values}</tbody></table>${note ? `<p>${escapeHtml(note)}</p>` : ""}`;
}

for (const page of LEARN_INDEX_PAGES) {
  const url = `${origin}${page.path}`;
  const overview = page.course ? courseOverview(page.course) : "";
  const practice = page.course?.practice ? coursePractice(page.course.practice) : "";
  const { exam, advanced, publication } = page.course ?? {};
  const updatedAt = formatLastmod(page.updatedAt);
  const publicationNote = publication ? `<p>发布：${escapeHtml(publication.publisher)}${updatedAt ? ` · 更新：<time datetime="${escapeHtml(updatedAt)}">${escapeHtml(updatedAt)}</time>` : ""}</p>` : "";
  const examIntro = exam ? `<section id="${escapeHtml(exam.id)}"><h2>${escapeHtml(exam.heading)}</h2><p>${escapeHtml(exam.description)}</p>${exam.cases.map(scenario => `<article><h3>${escapeHtml(scenario.heading)}</h3><p>${escapeHtml(scenario.situation)}</p></article>`).join("")}</section>` : "";
  const examLink = exam ? `<a href="#${escapeHtml(exam.id)}">${escapeHtml(exam.shortTitle)}</a>` : "";
  const examInStages = exam && page.stages.some(stage => stage.id === exam.afterStageId);
  const topicCatalog = page.path === "/learn/etf" ? learningCatalogFallback() : "";
  const series = page.course?.followUp
    ? courseFollowUp(page.course.followUp, page.seriesHref)
    : `<div class="links"><a href="${escapeHtml(page.seriesHref)}">主站完整学习路线</a></div>`;
  const directions = LEARNING_DIRECTIONS.map(({ path, directoryLabel }) => `<a href="${escapeHtml(path)}">${escapeHtml(directoryLabel)}</a>`).join("");
  const stageNav = page.stages.map(({ id, title }) => `<a href="#${escapeHtml(id)}">${escapeHtml(title)}</a>${id === exam?.afterStageId ? examLink : ""}`).join("");
  const stages = page.stages.map(stage => {
    const lessons = stage.links.map(({ href, label, context }) => `<li><h3><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></h3><p>${escapeHtml(context)}</p></li>`).join("");
    const checklist = stage.checklist ? `<ul>${stage.checklist.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : "";
    const purchase = stage.purchase ? `${stage.purchase.routes.map(route => `<article><h3>${escapeHtml(route.title)}</h3><p>${escapeHtml(route.obtained)}</p><ol>${route.steps.map(step => `<li><strong>${escapeHtml(step.title)}</strong> ${escapeHtml(step.detail)}</li>`).join('')}</ol><p>${escapeHtml(route.distinction)}</p><div class="links"><a href="${escapeHtml(route.tutorial.href)}">${escapeHtml(route.tutorial.label)}</a><a href="${escapeHtml(route.source.href)}">${escapeHtml(route.source.label)}</a></div></article>`).join('')}<p>${escapeHtml(stage.purchase.note)}</p>` : '';
    const practice = stage.practice ? coursePractice(stage.practice, true) : "";
    const comparison = stage.table ? courseComparison(stage.table) : "";
    const advancedHeading = advanced?.fromStageId === stage.id ? `<h2>${escapeHtml(advanced.heading)}</h2>` : "";
    return `${advancedHeading}<section id="${escapeHtml(stage.id)}"><h2>${escapeHtml(stage.title)}</h2><p>${escapeHtml(stage.description)}</p><p>${escapeHtml(stage.explanation)}</p>${comparison}${purchase}${checklist}${practice}<ol>${lessons}</ol></section>${stage.id === exam?.afterStageId ? examIntro : ""}`;
  }).join("");
  const fallback = `${fallbackStyle}<main class="seo-fallback">${siteNav()}
    <div class="links"><a href="/learn">学习中心</a></div>
    <header class="hero"><h1>${escapeHtml(page.heading)}</h1><p class="lead">${escapeHtml(page.description)}</p>${publicationNote}</header>
    <nav class="links" aria-label="学习方向">${directions}</nav>
    <nav class="links" aria-label="学习阶段">${stageNav}${examInStages ? "" : examLink}</nav>
    ${overview}${stages}${practice}${examInStages ? "" : examIntro}${series}${topicCatalog}
  </main>`;
  const html = replaceHead(template, {
    title: page.title,
    description: page.description,
    url,
    image: page.course?.heroSrc ? `${origin}${page.course.heroSrc}` : null,
    structured: websiteStructured(page.heading, page.description, url),
    marker: 'data-wise-learn-index="true"',
  });
  await writeRoute(page.path, withFallback(html, fallback));
}

for (const {source,destination} of LEGACY_ROUTES) {
  const canonicalPath=destination.split('?')[0];
  const html=withFallback(replaceHead(template,{
    title:'功能已合并 - WiseTicks',description:'这个旧页面已合并到现有查询、工具或学习页面，继续查看当前版本。',
    url:`${origin}${canonicalPath}`,structured:null,marker:'',robots:'noindex,follow',
  }),`${fallbackStyle}<main class="seo-fallback"><h1>功能已合并</h1><p>原有查询和学习入口已整理到当前页面。</p><a href="${escapeHtml(destination)}">打开合并后的页面 →</a></main>`);
  await writeRoute(source,html);
}

for (const page of PRIVATE_SEO_PAGES) {
  const links = page.links
    ? page.links.map(({ href, label, nofollow }) => `<a href="${escapeHtml(href)}"${nofollow ? ' rel="nofollow"' : ''}>${escapeHtml(label)}</a>`).join("")
    : '<a href="/">回到首页</a><a href="/today/qdii-limits">今日额度</a><a href="/etf?sort=premium&amp;direction=desc">今日溢价</a>';
  const fallback = `${fallbackStyle}<main class="seo-fallback">${siteNav()}<section class="hero"><span class="eyebrow">WISETICKS</span><h1>${escapeHtml(page.heading)}</h1><p class="lead">${escapeHtml(page.lead)}</p></section><div class="links">${links}</div></main>`;
  let html = replaceHead(template, {
    title: page.title,
    description: page.description,
    url: `${origin}${page.path}`,
    structured: null,
    marker: "",
    robots: page.robots || "noindex,follow",
  });
  html = withFallback(html, fallback);
  await writeRoute(page.path, html);
}

{
  const fallback = `${fallbackStyle}<main class="seo-fallback">${siteNav()}<section class="hero"><span class="eyebrow">404</span><h1>页面不存在</h1><p class="lead">这个地址没有对应的页面。请回到首页，或从今日额度和今日溢价继续查看公开数据。</p></section><div class="links"><a href="/">回到首页</a><a href="/guide">怎么买</a><a href="/today/qdii-limits">今日额度</a><a href="/etf?sort=premium&amp;direction=desc">今日溢价</a></div></main>`;
  let html = replaceHead(template, {
    title: "页面不存在 - WiseTicks",
    description: "这个地址在 WiseTicks 上不存在。请回到首页或今日工具页查看公开数据。",
    url: "",
    structured: null,
    marker: "",
    robots: "noindex,follow",
  });
  html = withFallback(html, fallback);
  await writeFile(path.join(dist, "404.html"), html, "utf8");
  await writeRoute("/404", html);
}

const { xml, entries } = buildSitemapXml({
  catalog, ipoSnapshots, holdEntries: await holdSitemapEntries(),
  contentLastmods: marketContentLastmods({ hubAssets, now: buildNow }),
});
await writeSitemap(xml, [path.join(root, "public/sitemap.xml"), path.join(dist, "sitemap.xml")]);

console.log(`Generated ${catalog.products.length} product pages, ${categoryPages.length} category pages, ${todayPages.length} daily collection pages, ${LEARNING_PAGES.length + LEARN_INDEX_PAGES.length} learning pages, ${ipoPages.length} IPO pages, plus home/guide/onchain and ${PRIVATE_SEO_PAGES.length} noindex shells. Sitemap ${entries.length} URLs. Daily snapshot: ${snapshot.ok ? "ok" : snapshot.reason}.`);
