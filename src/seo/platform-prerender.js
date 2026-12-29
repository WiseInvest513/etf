import releases from '../changelog/releases.json' with { type: 'json' };
import { readFile } from "node:fs/promises";
import path from "node:path";
import { INDEX_CONTENT } from "../etf/index-content.js";
import { NEWS_CHANNELS } from "../crypto/news-channels.js";
import { LEARN_HUB_ENTRIES, LEARN_HUB_MAIN_SITE } from "../learn/learning-hub.js";
import { COST_TOOL_SEO, EARNINGS_SEO, MACRO_SEO } from "./seo-content.js";
import { TOOLS } from "../tools/tool-definitions.js";
import { TOOL_GUIDES } from "../tools/tool-guides.js";
import { formatAsOf } from "./daily-snapshot.js";
import { applyCalendarBackup, calendarBackupSources, EARNINGS_SOURCE_URL, earningsUniverse, earningsWeekSummary, emptyCalendarDayMessage, mergeCoverage, SESSION_LABELS } from "../../stocks-preview/earnings-calendar-model.js";
import { OFFICIAL_EVENTS } from "../../stocks-preview/earnings-official-events.js";
import { NAMES } from "../../stocks-preview/stock-content.js";
import { STOCK_COMPANY_PAGES, companyFallback, getStockCompanyPage, stockCompanyPageFromPath } from "../../stocks-preview/company-seo.js";
import { CRYPTO_ASSET_PAGES, cryptoAssetFallback, cryptoAssetPageFromPath } from "../crypto/crypto-seo.js";
import { defaultMacroWeek, macroWeek, macroReleaseTime, macroTimestamp, releaseStatus, WEEK_OFFSETS } from "../../stocks-preview/macro-model.js";
import { macroPageFromPath } from "../../stocks-preview/macro-pages.js";
import { indicatorHtml, indicatorLinks } from "./macro-indicator-html.js";
import { macroPrerenderRows } from "./market-lastmods.js";
import { nextPce, pceHistory, PCE_SOURCES, pceValue } from "../../stocks-preview/macro-pce.js";
import { humanPoint } from "../../stocks-preview/macro-insights.js";
import { dateKey } from "../../stocks-preview/stock-data-helpers.js";

const escapeHtml = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

async function readJson(root, relative) {
  try {
    return JSON.parse(await readFile(path.join(root, relative), "utf8"));
  } catch {
    return null;
  }
}

function cumulativeReturn(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return null;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const start = Array.isArray(first) ? first[1] : first?.close;
  const end = Array.isArray(last) ? last[1] : last?.close;
  const startDate = Array.isArray(first) ? first[0] : first?.date;
  const endDate = Array.isArray(last) ? last[0] : last?.date;
  if (![start, end].every((value) => Number.isFinite(Number(value))) || !start) return null;
  return {
    startDate: formatAsOf(startDate),
    endDate: formatAsOf(endDate),
    pct: ((Number(end) / Number(start)) - 1) * 100,
  };
}

function mergeEarningsSummaries(archive, published) {
  if (!published?.coverage?.length) return archive;
  const days = published.coverage.filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day?.date) && Array.isArray(day.events));
  return { schemaVersion: 1, coverage: mergeCoverage(archive?.coverage || [], days) };
}

export async function loadHubAssets(root, publishedCalendar = null) {
  const [holdings, history, calendar, backup, news, taxonomy] = await Promise.all([
    readJson(root, "api/index_reference_snapshot.json"),
    readJson(root, "api/index_history_snapshot.json"),
    readJson(root, "api/data/earnings-calendar.json"),
    readJson(root, "api/data/earnings-calendar-backup.json"),
    readJson(root, "stocks-preview/data/news.json"),
    readJson(root, "stocks-preview/taxonomy.json"),
  ]);
  const tracked = Array.isArray(taxonomy?.sectors) ? earningsUniverse(taxonomy) : new Set();
  const merged = mergeEarningsSummaries(calendar, publishedCalendar);
  const coverage = applyCalendarBackup(merged?.coverage || [], backup);
  return { holdings, history, calendar: coverage.length ? { schemaVersion: 1, coverage } : merged, news, tracked };
}

export function platformFallback({ page, navHtml, assets, escape = escapeHtml, now = new Date() }) {
  const pathName = page.path;
  if (stockCompanyPageFromPath(pathName)) return companyFallback(page, navHtml, escape);
  if (cryptoAssetPageFromPath(pathName)) return cryptoAssetFallback(page, navHtml, escape);
  if (pathName === "/changelog") {
    const rows = releases.map(({date,title,items}) =>
      `<article id="${escape(date)}"><h2><time datetime="${escape(date)}">${escape(date)}</time> · ${escape(title)}</h2><ul>${items.map(([label,href,text]) =>
        `<li><a href="${escape(href)}">${escape(label)}</a> ${escape(text)}</li>`).join('')}</ul></article>`).join('');
    return `${navHtml}<h1>${escape(page.heading)}</h1><p>按北京时间记录功能上线与维护。2026 年 12 月 4 日前仅收录早期 ETF 站可核实的阶段性更新，链接指向现行入口。</p>${rows}`;
  }
  if (pathName === "/stocks") return stocksFallback(page, navHtml, assets, escape, now);
  if (pathName === EARNINGS_SEO.path) return earningsFallback(page, navHtml, assets, escape, now);
  if (macroPageFromPath(pathName)) return navHtml + indicatorHtml(page, assets?.macroCalendar?.data, escape, now);
  if (pathName === MACRO_SEO.path) return macroFallback(page, navHtml, assets?.macroCalendar, escape, now);
  if (pathName === "/crypto") return cryptoFallback(page, navHtml, escape);
  if (pathName === "/indices") return indicesFallback(page, navHtml, assets, escape);
  if (pathName === "/etf/encyclopedia") return encyclopediaFallback(page, navHtml, assets, escape);
  if (pathName === "/learn") return learnFallback(page, navHtml, escape);
  if (pathName === COST_TOOL_SEO.path) return costToolFallback(page, navHtml, escape);
  if (pathName === "/tools") {
    return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section><div class="links"><a href="/today/qdii-limits">今日额度落地页</a><a href="${COST_TOOL_SEO.path}">买入成本计算</a><a href="/etf?sort=premium&amp;direction=desc">场内溢价列表</a><a href="/tools?view=compare">打开交互工具台</a></div>`;
  }
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>`;
}

function costToolFallback(page, navHtml, escape) {
  const tool = TOOLS.find(item => item.id === "entry");
  const { amount, subscribe, premium, commission, minimum } = tool.initial;
  const sample = tool.calculate(tool.initial);
  const money = value => Number(value).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " 元";
  const questions = TOOL_GUIDES.entry.questions.map(([question, answer]) =>
    `<section><h3>${escape(question)}</h3><p>${escape(answer)}</p></section>`).join("");
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>
    <h2>相同预算的费用示例</h2>
    <p>假设买入预算 ${money(amount)}，场外申购费率 ${escape(subscribe)}%，场内折溢价 ${escape(premium)}%，佣金率 ${escape(commission)}%，最低佣金 ${money(minimum)}。全部数值均为可调整的计算示例。</p>
    <div class="grid"><div class="card"><small>场外申购费</small><b>${money(sample.fundCost)}</b><p>净值敞口 ${money(sample.fundExposure)}</p></div>
    <div class="card"><small>场内佣金与溢价成本</small><b>${money(sample.etfCost)}</b><p>净值敞口 ${money(sample.etfExposure)}</p></div></div>
    <h2>计算口径与说明</h2><p>${escape(tool.note)}</p>
    <h2>场内外买入成本常见问题</h2>${questions}
    <div class="links"><a href="/guide">比较纳指和标普500的购买路径</a><a href="/today/qdii-limits">查询 QDII 申购额度</a><a href="/etf?sort=premium&amp;direction=desc">查询场内 ETF 溢价</a><a href="/tools">全部工具</a></div>`;
}

function stocksFallback(page, navHtml, assets, escape, now) {
  const fetched = formatAsOf(assets?.news?.fetchedAt);
  const newsLinks = (assets?.news?.items || []).slice(0, 8).map((item) => {
    const when = formatAsOf(item.publishedAt) || "";
    const href = item.url ? escape(item.url) : "/stocks?view=news";
    const external = item.url ? ` rel="noopener noreferrer"` : "";
    return `<a href="${href}"${external}>${escape(item.title || "美股快讯")}${when ? ` · ${escape(when)}` : ""}</a>`;
  }).join("");
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>${earningsSummary(assets, escape, now)}<div class="links"><a href="${EARNINGS_SEO.path}">查看完整美股财报日历</a><a href="/stocks?view=events">事件日历</a></div><h2>美股快讯摘要${fetched ? ` · 快照 ${escape(fetched)}` : ""}</h2><div class="links">${newsLinks || "<span>快讯快照待更新</span>"}<a href="/stocks?view=news">打开快讯</a></div><div class="links"><a href="${MACRO_SEO.path}">美国经济数据日历</a><a href="/stocks?view=companies">公司档案</a><a href="/learn/stocks">美股学习入口</a></div>${stockCompanyDirectory(escape)}`;
}

function stockCompanyDirectory(escape) {
  const primary = STOCK_COMPANY_PAGES.filter(page => page.primary !== false);
  const candidates = STOCK_COMPANY_PAGES.filter(page => page.primary === false);
  const links = pages => pages.map(page => `<li><a href="${escape(page.path)}">${escape(page.heading)}</a></li>`).join("");
  return `<section data-stock-company-directory="true"><h2>公司研究档案</h2><h3>主要覆盖公司</h3><ul>${links(primary)}</ul>${candidates.length ? `<h3>候选观察公司</h3><ul>${links(candidates)}</ul>` : ""}</section>`;
}

function earningsFallback(page, navHtml, assets, escape, now) {
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>${earningsSummary(assets, escape, now)}<div class="links"><a href="/stocks?view=companies">查看公司档案</a><a href="${MACRO_SEO.path}">美国经济数据日历</a><a href="/stocks?view=sectors">查看赛道重点公司</a><a href="/learn/stocks">美股学习入口</a></div>`;
}

function pceFallback(data, escape, now, zone) {
  const { rows, checkedAt, archive } = pceHistory(data, now);
  const latest = rows.at(-1);
  const next = nextPce(data, now);
  const time = next ? `<p>下次公布 <time datetime="${escape(next.at)}">${escape(macroTimestamp(next.at, zone))}</time> · <a href="${escape(next.url)}">BEA 官方日程</a>${next.checkedOn ? "（" + escape(next.checkedOn) + " 核对）" : ""}</p>` : "";
  if (!latest && !time) return "";
  const values = latest ? `<p>${escape(latest.period.slice(0,7))} 美国 PCE 同比 ${pceValue(latest.headline)}、环比 ${pceValue(latest.monthly)}，核心 PCE 同比 ${pceValue(latest.core)}、环比 ${pceValue(latest.coreMonthly)}。</p>
    <details><summary>查看逐月记录</summary><table><thead><tr><th>数据月份</th><th>PCE 同比</th><th>核心同比</th><th>PCE 环比</th><th>核心环比</th></tr></thead><tbody>
    ${[...rows].reverse().map(r => `<tr><th scope="row">${escape(r.period.slice(0,7))}</th>${[r.headline,r.core,r.monthly,r.coreMonthly].map(value => `<td>${pceValue(value)}</td>`).join("")}</tr>`).join("")}
    </tbody></table></details><p>BEA 季调指数，FRED ${PCE_SOURCES.map(([name,url]) => `<a href="${url}">${name}</a>`).join("、")}。${checkedAt ? (archive ? "存档核对 " : "数据采集 ") + escape(macroTimestamp(checkedAt, zone)) + "。" : ""}历史含修订，与首次公布值可能有差异。缺失值记为 —。</p>` : "";
  return `<section id="pce"><h2><a href="#pce">美国 PCE 与核心 PCE 走势</a></h2>${values}${time}</section>`;
}

function macroFallback(page, navHtml, snapshot, escape, now) {
  const zone = "Asia/Shanghai";
  const week = defaultMacroWeek(now, zone);
  const offset = WEEK_OFFSETS[week];
  const { from, to } = macroWeek(now, offset, zone);
  const rows = macroPrerenderRows(snapshot, now);
  const schedule = rows.map((item) => {
    const official = item.confirmation === "confirmed" ? "已核验日程" : "日历估计";
    const actual = item.actual ? humanPoint(item.actual, item.metric) : releaseStatus(item, Number(now));
    const comparison = item.basis_status === "ambiguous"
      ? "预期和前值口径待核对"
      : `预期 ${humanPoint(item.consensus, item.metric)} · 前值 ${humanPoint(item.previous, item.metric)}`;
    const href = [item.source_url, item.url].find((link) => typeof link === "string" && link.startsWith("https://"));
    const source = item.schedule_source || item.source || "来源待核验";
    const sourceLabel = href ? `<a href="${escape(href)}">${escape(source)}</a>` : escape(source);
    const period = item.referencePeriod ? ` · ${escape(item.referencePeriod)}` : "";
    const values = item.text_event || item.scheduleOnly ? escape(actual) : `${item.actual ? "公布值 " : ""}${escape(actual)} · ${escape(comparison)}`;
    return `<li><b>${escape(item.title)}</b> · <time datetime="${escape(item.at || item.date)}">${escape(macroReleaseTime(item, zone))}</time>${period} · ${official} · ${values} · ${sourceLabel}</li>`;
  }).join("");
  const checkedAt = snapshot?.last_checked_at;
  const checked = Number.isFinite(Date.parse(checkedAt)) ? macroTimestamp(checkedAt, zone) : null;
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>
    <section data-us-macro-summary="true"><h2>${week}${rows.some(item => item.priority > 2) ? "已收录" : "重点"}公布安排</h2><p>北京时间 ${from} 至 ${to}。${checked ? `Nasdaq 日历最近成功读取 ${escape(checked)}。` : ""}</p>
    ${snapshot?.collection_status === "stale" ? "<p>Nasdaq 日历更新延迟。官方日程与经济指标按各自的来源和日期展示。</p>" : ""}
    ${schedule ? `<ul>${schedule}</ul>` : "<p>本期暂未取得可核对的重点日程。未收录的事件请查看发布机构原始日程。</p>"}</section>
    ${indicatorLinks()}
    ${pceFallback(snapshot?.data, escape, now, zone)}
    <section><h2>怎样读美国经济数据</h2><p>CPI 和 PCE 分别跟踪不同口径的物价变化，非农就业与失业率反映不同的劳动力指标。比较公布值、预期和前值时，先核对统计参考期以及同比或环比口径。日历估计可能调整，时间以发布机构为准。</p>
    <div class="links"><a href="https://www.bls.gov/schedule/">美国劳工统计局日程</a><a href="https://www.bea.gov/news/schedule">美国经济分析局日程</a><a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm">美联储官方会议日历</a></div></section>
    <div class="links"><a href="${EARNINGS_SEO.path}">查看美股公司财报日历</a><a href="/learn/stocks">学习读懂美股数据</a></div>`;
}

function earningsSummary(assets, escape, now) {
  const { days, health } = earningsWeekSummary(assets?.calendar, OFFICIAL_EVENTS, assets?.tracked, now);
  const start = days[0].date;
  const end = days.at(-1).date;
  const snapshot = dateKey(health.oldest, "Asia/Shanghai");
  const list = days.map(({ date, events, total, coverage }) => {
    const status = coverage?.isFallback ? `${total} 家已收录 · 备用日历` : !coverage?.lastSuccessAt ? "批量快照尚未收录" : coverage.status === "stale" ? "快照待更新" : `${total} 家已收录`;
    const items = events.map(event => {
      const period = event.eventType === "call" ? "电话会议" : SESSION_LABELS[event.session] || SESSION_LABELS.unknown;
      const confirmation = event.confirmation === "confirmed" ? "公司官方确认" : "日历估计";
      const source = event.source ? ` · ${escape(event.source)}` : "";
      const eventSource = typeof event.url === "string" && event.url.startsWith("https://") ? `<a href="${escape(event.url)}">原始来源</a>` : "";
      const stale = event.isFallback ? " · 备用日历" : event.dataStatus === "stale" ? " · 快照待更新" : "";
      const companyName = NAMES[event.symbol] || event.name;
      const name = companyName && companyName !== event.symbol ? ` ${escape(companyName)}` : "";
      const detail = getStockCompanyPage(event.symbol);
      const label = `${escape(event.symbol)}${name}`;
      const companyLink = detail ? `<a href="${escape(detail.path)}">${label}</a>` : label;
      return `<li><b>${companyLink}</b> · ${escape(period)} · ${confirmation}${stale}${source} ${eventSource}</li>`;
    }).join("");
    const rows = items ? `<ul>${items}</ul>` : `<p>${escape(emptyCalendarDayMessage(coverage))}</p>`;
    return `<section data-earnings-date="${date}"><h3><time datetime="${date}">${date}</time> · ${status}${coverage?.isBundled ? " · Nasdaq 存档" : ""}</h3>${rows}</section>`;
  }).join("");
  const backupSources = calendarBackupSources(days.map(day=>day.coverage).filter(Boolean),days.map(day=>day.date));
  const backupNote = health.fallback ? `<p>${health.fallback} 天使用备用日历（Nasdaq 日历转引，日期与时段以公司公告为准）。${backupSources.map(source=>` <a href="${escape(source.url)}">${escape(source.provider)}</a>`).join("、")}</p>` : "";
  return `<section data-stock-earnings-summary="true" data-earnings-week-start="${start}" data-earnings-week-end="${end}"><h2>本期财报安排</h2><p>美东日期 ${start} 至 ${end}。每天展示部分已收录公司，估计日程可能调整。</p>${snapshot ? `<p>本期批量快照最早核对于 ${snapshot}（北京时间）。</p>` : ""}${backupNote}${list}<p>日程来源：<a href="${EARNINGS_SOURCE_URL}">Nasdaq 财报日历</a>及公司投资者关系公告。</p></section>`;
}

function cryptoFallback(page, navHtml, escape) {
  const channels = NEWS_CHANNELS.map((item) => `<article class="card"><small>${escape(item.group)}</small><b>${escape(item.label)}</b><p class="lead" style="margin:12px 0 0;font-size:14px">${escape(item.description)}</p></article>`).join("");
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section><p class="note">本页预渲染频道说明与入口。实时行情、恐惧贪婪与清算数字在页面加载后按接口日期展示；没有当日快照时不会用旧数字冒充今日。</p><section data-crypto-asset-directory="true"><h2>币种深入分析</h2><div class="links">${CRYPTO_ASSET_PAGES.map(asset=>`<a href="${escape(asset.path)}">${escape(asset.heading)}</a>`).join("")}</div></section><h2>快讯与监控频道</h2><section class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${channels}</section><div class="links"><a href="/crypto?view=market">打开行情矩阵</a><a href="/learn/crypto">加密学习入口</a><a href="https://www.wise-invest.org/articles/series/crypto-basics" rel="noopener noreferrer">主站加密入门</a></div>`;
}

function indicesFallback(page, navHtml, assets, escape) {
  const cards = INDEX_CONTENT.map((item) => {
    const holding = assets?.holdings?.[item.key];
    const asOf = formatAsOf(holding?.as_of);
    const top = (holding?.holdings || []).slice(0, 3).map((row) => `${row.symbol || row.name}`).filter(Boolean).join("、");
    return `<article class="card"><small>${escape(item.tagline)}</small><b>${escape(item.name)}</b><p class="lead" style="margin:12px 0 0;font-size:14px">${escape(item.summary)}</p><p class="lead" style="margin:12px 0 0;font-size:13px">参考 ETF ${escape(item.ticker)}${asOf ? ` · 持仓日期 ${escape(asOf)}` : ""}${top ? ` · 前三大 ${escape(top)}` : ""}</p><p><a href="${escape(item.list)}">查看相关基金</a> · <a href="/etf/encyclopedia?index=${escape(item.key)}">打开百科</a></p></article>`;
  }).join("");
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section><section class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${cards}</section><div class="links"><a href="/nasdaq">纳指基金</a><a href="/sp500">标普基金</a><a href="/active">主动基金</a><a href="/etf?sort=premium&amp;direction=desc">场内溢价</a><a href="/today/qdii-limits">今日额度</a></div>`;
}

function encyclopediaFallback(page, navHtml, assets, escape) {
  const sections = INDEX_CONTENT.map((item) => {
    const holding = assets?.holdings?.[item.key];
    const history = assets?.history?.[item.key];
    const ret = cumulativeReturn(history?.rows || []);
    const asOf = formatAsOf(holding?.as_of) || ret?.endDate;
    const holdings = (holding?.holdings || []).slice(0, 5).map((row) => `<li>${escape(row.symbol || "")} ${escape(row.name || row.issuer_name || "")}${Number.isFinite(Number(row.weight)) ? ` · ${Number(row.weight).toFixed(2)}%` : ""}</li>`).join("");
    const stats = ret
      ? `<p>日线样本自 ${escape(ret.startDate || "—")} 至 ${escape(ret.endDate || "—")}，累计点位变化约 ${escape(ret.pct.toFixed(2))}%。最大回撤与回本时间在交互页按同一日线口径展开，本页不另编造分段数字。</p>`
      : `<p>历史日线统计在页面加载后展示；本页先提供指数说明与参考持仓。</p>`;
    return `<section><h2>${escape(item.name)}（${escape(item.ticker)}）</h2><p>${escape(item.summary)}</p><p>编制：${escape(item.method)}。风险提示：${escape(item.risk)}</p>${stats}<h3>参考持仓${asOf ? ` · ${escape(asOf)}` : ""}</h3><ul>${holdings || "<li>持仓快照待更新</li>"}</ul><p><a href="${escape(item.list)}">相关产品列表</a> · <a href="${escape(item.sourceUrl)}" rel="noopener noreferrer">指数方法来源</a></p></section>`;
  }).join("");
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>${sections}<div class="links"><a href="/indices">回到指数总览</a><a href="/learn/etf">ETF 学习路线</a></div>`;
}

function learnFallback(page, navHtml, escape) {
  const cards = LEARN_HUB_ENTRIES.map((entry) => `<article class="card"><small>${escape(entry.directoryLabel)}${entry.note ? ` · ${escape(entry.note)}` : ""}</small><b><a href="${escape(entry.path)}">${escape(entry.heading)}</a></b><p class="lead" style="margin:12px 0 0;font-size:14px">${escape(entry.description)}</p><p><a href="${escape(entry.path)}">${escape(entry.action)} →</a></p></article>`).join("");
  const mainSite = LEARN_HUB_MAIN_SITE.map((link) => `<a href="${escape(link.href)}" rel="noopener noreferrer">${escape(link.label)}</a>`).join("");
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section><section data-wise-learn-hub="true"><h2>选择学习方向</h2><section class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">${cards}</section></section><h2>主站系统教程</h2><p class="lead" style="font-size:15px">完整文章和进阶教程在 Wise Invest 主站继续阅读。</p><div class="links">${mainSite}</div><h2>研究与实操</h2><div class="links"><a href="/ipo">IPO 日历与上市历史</a></div>`;
}
