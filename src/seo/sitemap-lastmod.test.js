import test from "node:test";
import assert from "node:assert/strict";
import { marketContentLastmods } from "./market-lastmods.js";
import { buildSitemapXml } from "../../scripts/generate_sitemap.mjs";

const now = new Date("2026-12-15T10:00:00Z");
const revision = "2026-12-13T08:00:00Z";
const laterCheck = "2026-12-15T09:00:00Z";
const macroRelease = { title: "Test release", date: "2026-12-16", priority: 1 };
const macro = { schema_version: 2, updated_at: revision, last_checked_at: laterCheck,
  data: { releases: [macroRelease] } };
const coverage = { date: "2026-12-16", status: "stale", lastSuccessAt: revision,
  materialUpdatedAt: revision, checkedAt: laterCheck,
  events: [{ symbol: "TEST", date: "2026-12-16" }] };
const calendar = { schemaVersion: 1, coverage: [coverage] };

test("uses material calendar revisions and ignores later unsuccessful checks", () => {
  const dates = marketContentLastmods({ hubAssets: { macroCalendar: macro, calendar }, now });
  assert.deepEqual(dates, { "/stocks/macro": revision, "/stocks/earnings": revision, "/stocks": revision });
  const unchanged = { ...calendar, coverage: [{ ...coverage, status: "available", lastSuccessAt: laterCheck }] };
  assert.deepEqual(marketContentLastmods({ hubAssets: { macroCalendar: macro, calendar: unchanged }, now }), dates);
});

test("omits future, unsupported and out-of-scope data dates", () => {
  for (const invalidMacro of [null, { ...macro, updated_at: null },
    { ...macro, updated_at: "2026-12-15T11:00:00Z" },
    { ...macro, data: { releases: [{ ...macroRelease, date: "2026-12-30" }] } },
    { ...macro, data: { releases: [{ ...macroRelease, priority: 3 }] } }]) {
    assert.deepEqual(marketContentLastmods({ hubAssets: { macroCalendar: invalidMacro }, now }), {});
  }
  for (const invalidDay of [{ ...coverage, materialUpdatedAt: null },
    { ...coverage, materialUpdatedAt: laterCheck },
    { ...coverage, lastSuccessAt: null },
    { ...coverage, date: "2026-12-30" },
    { ...coverage, materialUpdatedAt: "2026-12-16T05:00:00Z", lastSuccessAt: "2026-12-16T05:00:00Z" }]) {
    assert.deepEqual(marketContentLastmods({ hubAssets: { calendar: { schemaVersion: 1, coverage: [invalidDay] } }, now }), {});
  }
  assert.deepEqual(marketContentLastmods({ hubAssets: {}, now, snapshot: {
    generatedAt: laterCheck, funds: { as_of: "2026-12-15" }, etfs: { as_of: "2026-12-15" },
  } }), {});
});

test("sitemap applies explicit revisions and preserves independent HOLD and IPO dates", () => {
  const catalog = { products: [{ product_type: "fund", code: "123" }] };
  const holdEntries = [{ route: "/hold", lastmod: "2026-11-01" }];
  const contentLastmods = { ...marketContentLastmods({ hubAssets: { macroCalendar: macro, calendar }, now }),
    "/hold": laterCheck, "/ipo": laterCheck };
  const { entries, xml } = buildSitemapXml({ catalog, holdEntries, contentLastmods });
  const dates = Object.fromEntries(entries.map(({ route, lastmod }) => [route, lastmod]));
  assert.equal(dates["/stocks/macro"], revision);
  assert.equal(dates["/stocks/earnings"], revision);
  assert.equal(dates["/hold"], "2026-11-01");
  assert.equal(dates["/ipo"], null);
  assert.equal(dates["/fund/123"], null);
  assert.match(xml, /<loc>https:\/\/www\.wise-etf\.com\/stocks\/macro<\/loc>\s*<lastmod>2026-12-13T08:00:00Z<\/lastmod>/);
});
