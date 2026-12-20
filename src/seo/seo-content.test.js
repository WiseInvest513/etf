import test from "node:test";
import assert from "node:assert/strict";
import {
  CATEGORY_PAGE_META,
  COST_TOOL_SEO,
  EARNINGS_SEO,
  GUIDE_SEO,
  HOME_SEO,
  MAIN_SITE_TUTORIALS,
  ONCHAIN_SEO,
  TODAY_FAQS,
  TODAY_PAGE_META,
  productSeoTitle,
  SITE_ORIGIN,
} from "./seo-content.js";
import { PLATFORM_ROUTE_META } from "../platform/platform-model.js";

test("core SEO pages have unique intent-led titles and descriptions", () => {
  const pages = [HOME_SEO, GUIDE_SEO, ONCHAIN_SEO, ...Object.values(CATEGORY_PAGE_META), ...PLATFORM_ROUTE_META];
  assert.equal(new Set(pages.map((page) => page.path)).size, pages.length);
  assert.equal(new Set(pages.map((page) => page.title)).size, pages.length);
  for (const page of pages) {
    if (page.path === "/") {
      assert.match(page.title, /美股、指数与加密/);
      assert.match(page.heading, /美股、指数与加密/);
    } else {
      assert.ok(page.title.endsWith("WiseTicks") || page.path.startsWith("/today/"));
    }
    assert.ok(page.description.length >= 35);
  }
  assert.match(GUIDE_SEO.heading, /场外 QDII、场内 ETF、美股直购对比/);
  assert.match(ONCHAIN_SEO.title, /链上美股现货/);
  assert.equal(MAIN_SITE_TUTORIALS.length, 3);
});

test("earnings and fund limits share metadata between the build and navigation", () => {
  assert.equal(TODAY_PAGE_META.limits.path, "/today/qdii-limits");
  assert.equal(EARNINGS_SEO.path, "/stocks/earnings");
  assert.strictEqual(PLATFORM_ROUTE_META.find(page => page.path === EARNINGS_SEO.path), EARNINGS_SEO);
  assert.strictEqual(PLATFORM_ROUTE_META.find(page => page.path === TODAY_PAGE_META.limits.path), TODAY_PAGE_META.limits);
  assert.equal(PLATFORM_ROUTE_META.find(page => page.path === "/tools").robots, "noindex,follow");
  assert.strictEqual(PLATFORM_ROUTE_META.find(page => page.path === COST_TOOL_SEO.path), COST_TOOL_SEO);
  assert.ok(!COST_TOOL_SEO.robots?.includes("noindex"));
  assert.ok(!PLATFORM_ROUTE_META.some(page => ["/chooser", "/lazy"].includes(page.path)));
  assert.equal(TODAY_PAGE_META.premium, undefined);
  assert.ok(TODAY_FAQS.limits.some((item) => item.question.includes("限购10元")));
  assert.ok(TODAY_FAQS.premium.some((item) => item.question.includes("溢价率高")));
});

test("product titles match fund and ETF search intent", () => {
  assert.match(productSeoTitle({ name: "测试基金", code: "000001", product_type: "fund" }), /申购额度、费率与收益 - WiseTicks$/);
  assert.match(productSeoTitle({ name: "测试ETF", code: "500001", product_type: "etf" }), /溢价率、净值与成交额 - WiseTicks$/);
});

test("SITE_ORIGIN uses the www canonical host", () => {
  assert.equal(SITE_ORIGIN, "https://www.wise-etf.com");
});
