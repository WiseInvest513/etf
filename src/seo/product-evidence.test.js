import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { productResearchFor } from "../product/product-research.js";
import { productEvidence } from "./product-evidence.js";
import { SITE_ORIGIN } from "./seo-content.js";

const { products } = JSON.parse(readFileSync(new URL("../../catalog/products.v1.json", import.meta.url), "utf8"));

function evidence(code, observation) {
  const product = products.find((item) => item.code === code);
  return productEvidence(product, productResearchFor(product, products), observation);
}

test("every share retains its catalog identity and visible disclosures without the daily board", () => {
  for (const product of products) {
    const { about, citation, isBasedOn } = evidence(product.code);
    assert.equal(about.name, product.name);
    assert.equal(about.identifier, product.code);
    assert.equal(isBasedOn, undefined);
    const links = productResearchFor(product, products).topics.flatMap((topic) => topic.links);
    assert.ok(citation?.length, product.code);
    assert.equal(citation[0].url, links[0].href);
    for (const { url, name } of citation) {
      assert.ok(links.some((link) => link.href === url && link.label === name), product.code);
    }
  }
  assert.equal(evidence("016701").citation[0].url, evidence("016702").citation[0].url);
  assert.notDeepEqual(evidence("016701").about, evidence("016702").about);
});

test("peer, target ETF and index references do not identify the current product", () => {
  const hosts = (code) => evidence(code).citation.map(({ url }) => new URL(url).hostname);
  assert.deepEqual(hosts("159941"), ["www.gffunds.com.cn", "disc.static.szse.cn"]);
  assert.deepEqual(hosts("513100"), ["www.gtfund.com", "dataclouds.cninfo.com.cn", "www.gtfund.com"]);
  assert.deepEqual(hosts("019524"), ["notice.10jqka.com.cn"]);
  assert.deepEqual(hosts("096001"), ["www.dcfund.com.cn"]);
  assert.deepEqual(hosts("159509"), ["www.igwfmc.com"]);
  assert.equal(new URL(evidence("270042").citation[0].url).searchParams.get("fundcode"), "270042");
});

test("only usable observations add a separate feed and never change the product citations", () => {
  for (const code of ["159941", "513100", "000043"]) {
    const pending = evidence(code, { usable: false });
    const { isBasedOn, ...documents } = evidence(code, { usable: true, historical: true });
    assert.deepEqual(documents, pending);
    assert.equal(isBasedOn["@type"], "DataFeed");
    assert.equal(isBasedOn.url, SITE_ORIGIN + "/api/daily-board");
    assert.match(isBasedOn.name, code === "000043" ? /代销申购额度/ : /场内溢价/);
  }
});

test("a missing disclosure is never inferred from a code in a URL or another product", () => {
  const product = products.find((item) => item.code === "513100");
  const links = [
    { label: "Unscoped", href: "https://example.org/513100" },
    { label: "Peer", href: "https://example.org/159941", productCode: "159941" },
    { label: "Board", href: SITE_ORIGIN + "/api/daily-board", productCode: product.code },
    { label: "Internal", href: "/etf/513100", productCode: product.code },
  ];
  assert.equal(productEvidence(product, { topics: [{ links }] }).citation, undefined);
});
