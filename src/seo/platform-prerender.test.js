import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { dateKey, weekDates } from "../../stocks-preview/stock-data-helpers.js";
import { initialCalendarDate } from "../../stocks-preview/earnings-calendar-model.js";
import { loadEarningsCalendarSnapshot } from "../../scripts/load-daily-snapshot.mjs";
import { loadHubAssets, platformFallback } from "./platform-prerender.js";
import { COST_TOOL_SEO, EARNINGS_SEO } from "./seo-content.js";

test("the cost landing explains the current calculator and follows the same default cost assumptions", () => {
  const html = platformFallback({ page: COST_TOOL_SEO, navHtml: "" });
  assert.match(html, /<h1>场内外买入成本<\/h1>/);
  assert.match(html, /全部数值均为可调整的计算示例/);
  assert.match(html, /9\.99 元/);
  assert.match(html, /103\.96 元/);
  assert.match(html, /href="\/guide"/);
  assert.match(html, /href="\/today\/qdii-limits"/);
});

test("public earnings snapshot loading falls back when the provider is unavailable", async () => {
  const fetchSnapshot = async () => new Response("unavailable", { status: 503 });
  assert.equal(await loadEarningsCalendarSnapshot({ fetchSnapshot }), null);
});

test("fresh public earnings appear in the static weekly summary, without erasing archived days", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "wiseticks-earnings-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const date = "2026-12-14";
  const fetchedAt = "2026-12-14T02:15:44Z";
  const oldDay = { date: "2026-12-11", status: "available", lastSuccessAt: "2026-12-11T02:00:00Z", events: [] };
  const olderTarget = { date, status: "available", lastSuccessAt: "2026-12-13T02:00:00Z", events: [] };
  await mkdir(path.join(root, "api/data"), { recursive: true });
  await writeFile(path.join(root, "api/data/earnings-calendar.json"), JSON.stringify({ schemaVersion: 1, coverage: [oldDay, olderTarget] }));
  const fetchSnapshot = async () => Response.json({ data: { coverage: [
    { date, status: "available", lastSuccessAt: fetchedAt, events: [
      { date, symbol: "ABM", name: "ABM Industries", session: "before", source: "Nasdaq 财报日历" },
    ] },
    { date: oldDay.date, status: "unavailable", lastSuccessAt: null, events: [] },
  ] } });
  const snapshot = await loadEarningsCalendarSnapshot({ fetchSnapshot });
  const assets = await loadHubAssets(root, snapshot);
  assert.deepEqual(assets.calendar.coverage.find((day) => day.date === oldDay.date), oldDay);
  const html = platformFallback({
    page: EARNINGS_SEO, assets, navHtml: "", now: new Date("2026-12-14T14:00:00Z"),
  });
  assert.match(html, /data-earnings-week-start="2026-12-14"/);
  assert.match(html, /ABM Industries/);
  assert.match(html, /datetime="2026-12-14">2026-12-14<\/time> · 1 家已收录/);
});


test("the static earnings summary discloses a fallback and distinguishes a reported empty day", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "wiseticks-earnings-backup-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const now = new Date();
  const [, , date, , friday] = weekDates(initialCalendarDate(dateKey(now)));
  const observed = now.toISOString();
  const provider = "AlgoGP（Nasdaq 日历转引）";
  const sourceUrl = "https://www.algogp.com/calendar/earnings";
  const event = { date, symbol: "TEST", name: "Example Corporation", session: "unknown", confirmation: "estimated", source: provider, url: sourceUrl };
  const backup = { schemaVersion: 1, coverage: [
    { date, provider, sourceUrl, isFallback: true, lastSuccessAt: observed, events: [event] },
    { date: friday, provider, sourceUrl, isFallback: true, lastSuccessAt: observed, note: "转引快照暂无安排", events: [] },
  ] };
  await mkdir(path.join(root, "api/data"), { recursive: true });
  await writeFile(path.join(root, "api/data/earnings-calendar-backup.json"), JSON.stringify(backup));
  const assets = await loadHubAssets(root);
  const day = assets.calendar.coverage.find(row => row.date === date);
  assert.equal(day.lastSuccessAt, null);
  assert.equal(day.fallbackAsOf, observed);
  const html = platformFallback({ page: EARNINGS_SEO, assets, navHtml: "", now });
  assert.match(html, /Example Corporation/);
  assert.match(html, /1 家已收录 · 备用日历/);
  assert.match(html, /转引快照暂无安排/);
  assert.ok(html.includes(sourceUrl));
  const primary = { date, status: "available", lastSuccessAt: observed, events: [] };
  const recovered = await loadHubAssets(root, { coverage: [primary] });
  assert.deepEqual(recovered.calendar.coverage.find(row=>row.date===date),primary);
});
