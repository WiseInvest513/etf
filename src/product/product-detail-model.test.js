import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildProductDescription,
  findProductRow,
  mergeProductData,
  productApiPath,
  productRoute,
  subscriptionState,
} from "./product-detail-model.js";
import { productResearchFor } from "./product-research.js";

const fund = {
  code: "017436",
  name: "测试基金A",
  product_type: "fund",
  categories: ["us_active"],
  static_snapshot: { scale: 100, fee: 1.2, annual_return_2025: 20 },
};
const etf = { code: "513100", name: "测试ETF", product_type: "etf", categories: ["etfs"] };

test("builds stable public routes and API paths", () => {
  assert.equal(productRoute(fund), "/fund/017436");
  assert.equal(productApiPath(fund), "/api/funds/us_active");
  assert.equal(productRoute(etf), "/etf/513100");
  assert.equal(productApiPath(etf), "/api/etfs");
});

test("merges live values without deleting static fallback", () => {
  const row = mergeProductData(fund, { code: "017436", rolling_1y: 18.5, scale: null });
  assert.equal(row.scale, 100);
  assert.equal(row.fee_rate, 1.2);
  assert.equal(row.rolling_1y, 18.5);
  assert.equal(row.subscription_status, "unknown");
});

test("finds a row in an API envelope", () => {
  assert.equal(findProductRow({ data: [{ code: "017436", nav: 2.1 }] }, "017436")?.nav, 2.1);
});

test("description includes the product and useful live context", () => {
  const description = buildProductDescription(fund, { daily_limit: "1000元", rolling_1y: 12.34 });
  assert.match(description, /017436/);
  assert.match(description, /近一年滚动12.34%/);
  assert.match(description, /申购上限1000元/);
});

test("subscription state never treats an explicit limit as fully open", () => {
  assert.equal(subscriptionState({ subscription_status: "open", daily_limit: "1000元" }), "limited");
  assert.equal(subscriptionState({ subscription_status: "suspended", daily_limit: "1000元" }), "suspended");
  assert.equal(subscriptionState({ subscription_status: "open" }), "open");
  assert.equal(subscriptionState({}), "unknown");
});

test("does not treat 待确认 as a live limit", () => {
  assert.equal(subscriptionState({ subscription_status: "unknown", daily_limit: "待确认" }), "unknown");
  assert.equal(subscriptionState({ daily_limit: "待确认" }), "unknown");
});

const { products } = JSON.parse(readFileSync(new URL("../../catalog/products.v1.json", import.meta.url), "utf8"));

function researchLinks(code) {
  const product = products.find((item) => item.code === code);
  return productResearchFor(product, products).topics.flatMap(({ links }) => links.map(({ href }) => href));
}

test("product research reciprocally links verified ETF and feeder pairs", () => {
  assert.ok(researchLinks("270042").includes("/etf/159941"));
  assert.ok(researchLinks("159941").includes("/fund/270042"));
  assert.ok(researchLinks("159941").includes("/etf/513100"));
  assert.ok(researchLinks("513100").includes("/etf/159941"));
  assert.ok(!researchLinks("270042").includes("/fund/006479"));
});

test("technology-weighted ETF stays separate from Nasdaq 100 peers", () => {
  assert.ok(researchLinks("159509").includes("/fund/017091"));
  assert.ok(!researchLinks("159509").includes("/etf/513100"));
  assert.ok(!researchLinks("159941").includes("/etf/159509"));
});

test("two catalog shares can link each other using their own product codes", () => {
  assert.ok(researchLinks("006308").includes("/fund/006309"));
  assert.ok(researchLinks("006309").includes("/fund/006308"));
});
