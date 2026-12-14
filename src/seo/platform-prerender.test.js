import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadEarningsCalendarSnapshot } from "../../scripts/load-daily-snapshot.mjs";
import { loadHubAssets, platformFallback } from "./platform-prerender.js";
import { EARNINGS_SEO } from "./seo-content.js";

const root = fileURLToPath(new URL("../../", import.meta.url));

test("public earnings snapshot loading falls back when the provider is unavailable", async () => {
  const fetchSnapshot = async () => new Response("unavailable", { status: 503 });
  assert.equal(await loadEarningsCalendarSnapshot({ fetchSnapshot }), null);
});

test("fresh public earnings appear in the static weekly summary, without erasing archived days", async () => {
  const archive = await loadHubAssets(root);
  const oldDay = archive.calendar.coverage.find((day) => day.lastSuccessAt);
  assert.ok(oldDay);
  const date = "2026-12-14";
  const fetchedAt = "2026-12-14T02:15:44Z";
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
