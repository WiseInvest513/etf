import { SITE_ORIGIN } from "./seo-content.js";

export function productEvidence(product, research, observation) {
  const citation = [];
  const seen = new Set();
  for (const { links } of research.topics) {
    for (const { productCode, label, href } of links) {
      if (productCode !== product.code || !label || seen.has(href) || !URL.canParse(href)) continue;
      const url = new URL(href);
      if (url.protocol !== "https:" || url.origin === SITE_ORIGIN || url.username || url.password) continue;
      seen.add(href);
      citation.push({ "@type": "CreativeWork", name: label, url: href });
    }
  }

  // Product documents support identification. Only a usable observation
  // establishes that the static page actually used the daily board.
  return {
    about: { "@type": "InvestmentFund", name: product.name, identifier: String(product.code) },
    ...(citation.length && { citation }),
    ...(observation?.usable && {
      isBasedOn: {
        "@type": "DataFeed",
        name: product.product_type === "etf" ? "WiseTicks 公开看板 · 场内溢价" : "WiseTicks 公开看板 · 代销申购额度",
        url: `${SITE_ORIGIN}/api/daily-board`,
      },
    }),
  };
}
