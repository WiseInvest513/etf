import { categoryLabel, productRoute } from "./product-detail-model.js";
import { ETF_OFFICIAL_LINKS } from "./etf-official-links.js";
import { PRODUCT_DISCLOSURE_LINKS } from "./product-disclosure-links.js";
import { OFFICIAL_PRODUCT_DETAILS } from "./product-official-sources.js";

const PRODUCT_RESEARCH = {
  "513100": {
    title: "读懂 513100 的跟踪标的与溢价",
    description: "国泰纳斯达克100 ETF（513100）跟踪什么？查看带日期的场内价格与基金净值，了解盘中和收盘溢价口径，并与同指数的广发纳指100 ETF（159941）比较。",
    topics: [
      {
        title: "跟踪标的与业绩基准",
        text: "513100 是国泰基金管理的 QDII ETF，在上交所以人民币交易，跟踪纳斯达克100指数。其业绩比较基准采用经汇率调整的总收益指数，比较基金净值表现时要同时考虑股息和汇率口径。",
        links: [
          { productCode: "513100", ...ETF_OFFICIAL_LINKS["513100"] },
          { productCode: "513100", label: "2026 年招募说明书", href: "https://dataclouds.cninfo.com.cn/sjother2/fund/2026/20260914/f412668ada6f6b35a25b055d7c0a1d16.pdf" },
        ],
      },
      {
        title: "溢价先看价格与净值日期",
        text: "盘中可比较同一时点的场内价格与份额参考净值（IOPV）。复盘用同一交易日的收盘价和官方公布净值。若报价比净值新，差额还可能含有尚未反映在净值里的市场和汇率变动。比较产品时，先统一交易日和溢价口径。",
        links: [
          { productCode: "513100", label: "国泰基金公告与资料", href: "https://www.gtfund.com/product/productlist/haiwai/513100/index.html" },
        ],
      },
      {
        title: "与 159941 怎么比",
        text: "广发纳指100 ETF（159941）也跟踪纳斯达克100，广发披露的业绩基准为经汇率调整的纳斯达克100指数收益率。比较两只基金时，短期先看同一时段的溢价和买卖价差，长期可对照同一报告期的运作费率与跟踪偏离。",
        links: [
          { label: "查看 159941 产品详情", href: "/etf/159941" },
          { productCode: "159941", ...ETF_OFFICIAL_LINKS["159941"] },
        ],
      },
    ],
  },
};

const FUND_CATEGORY_PATHS = {
  nasdaq_passive: "/nasdaq",
  sp500_passive: "/sp500",
  us_active: "/active",
};

const ETF_COMPARISON_CODES = ["513100", "159941", "513500"];

function detailLink(product) {
  return { label: `${product.name}（${product.code}）`, href: productRoute(product) };
}

function relatedEtfTopic(product, products) {
  const sameIndex = products.filter((item) => item.product_type === "etf"
    && item.code !== product.code && product.tracking_index && item.tracking_index === product.tracking_index);
  const preferred = ETF_COMPARISON_CODES.map((code) => sameIndex.find((item) => item.code === code)).filter(Boolean);
  const peers = [...new Set([...preferred, ...sameIndex])].slice(0, 2);
  const feeder = products.find((item) => OFFICIAL_PRODUCT_DETAILS[item.code]?.targetCode === product.code);
  const links = peers.map(detailLink);
  const notes = peers.length
    ? [`以下场内 ETF 同样跟踪${product.tracking_index}。比较时统一溢价口径和日期，持有成本还可对照运作费率、交易佣金和买卖价差。`]
    : ["同类产品的指数编制规则可能不同。比较前先核对指数名称和选股、加权规则。"];
  if (feeder) {
    notes.push(`${feeder.code} 是以这只 ETF 为目标的场外联接基金，申购按基金净值及渠道规则处理。`);
    links.push(detailLink(feeder));
  }
  if (!links.length) links.push({ label: "浏览场内 ETF 清单", href: "/etf" });
  const title = peers.length ? "同指数 ETF 对照" : feeder ? "目标 ETF 与联接基金" : "其他场内 ETF";
  return { title, text: notes.join(""), links };
}

function relatedFundTopic(product, products, official) {
  const classes = products.filter((item) => item.product_type === "fund" && item.code !== product.code
    && product.master_code && item.master_code === product.master_code && product.related_share_codes?.includes(item.code));
  const target = products.find((item) => item.product_type === "etf" && item.code === official?.targetCode);
  const categoryPath = product.categories?.map((category) => FUND_CATEGORY_PATHS[category]).find(Boolean);
  const links = classes.map(detailLink);
  const checks = [];
  if (classes.length) checks.push(`比较本页份额与同基金的 ${classes.map((item) => item.code).join("、")} 时，分别核对申购费、销售服务费、赎回费和限额。`);
  if (target) {
    checks.push(`通过场外渠道申购 ${product.code} 时，先看份额和确认规则。买卖目标 ETF ${target.code} 时，还要看场内成交价与折溢价。`);
    links.push(detailLink(target));
  }
  if (official?.classesNote && !classes.length) checks.push(official.classesNote);
  if (!checks.length) checks.push(product.categories?.includes("us_active")
    ? "比较同类主动基金时，先看投向和业绩比较基准，再用相同区间比较净值表现。"
    : "比较同类基金时，先核对指数版本、份额和交易币种，再按相同口径比较费用与申购条件。");
  if (categoryPath) links.push({ label: `查看${categoryLabel(product)}基金`, href: categoryPath });
  return { title: target ? "联接基金与目标 ETF" : classes.length ? "同基金的不同份额" : "比较同类基金", text: checks.join(""), links };
}

export function productResearchFor(product, products) {
  if (!product) return null;
  const editorial = PRODUCT_RESEARCH[product.code];
  if (editorial) return editorial;

  const official = OFFICIAL_PRODUCT_DETAILS[product.code];
  const disclosure = ETF_OFFICIAL_LINKS[product.code] || PRODUCT_DISCLOSURE_LINKS[product.code];
  // Code-keyed disclosures belong to this share unless explicitly scoped to
  // another product (e.g. the target ETF) or to an index (null).
  const sourceLinks = (official?.links || (disclosure ? [disclosure] : []))
    .map((link) => ({ productCode: product.code, ...link }));
  const headline = `${product.name}（${product.code}）`;
  if (product.product_type === "etf") {
    const comparison = relatedEtfTopic(product, products);
    const description = product.code === "159659"
      ? "查询招商纳斯达克100 ETF（159659）的收盘溢价率、场内价格和单位净值，核对各自数据日期，并查看同口径历史溢价与同指数 ETF 对比。"
      : `${headline}跟踪${product.tracking_index}。查看带日期的场内价格和基金净值、折溢价口径，以及${comparison.title}。`;
    return {
      title: "产品资料与场内对照",
      description,
      topics: [
        {
          title: "跟踪标的与产品资料",
          text: official?.summary || `${product.code} 是跟踪${product.tracking_index}的场内 ETF。核对基金净值表现时，可按基金文件披露的业绩基准和汇率口径比较。`,
          links: sourceLinks,
        },
        {
          title: "看懂场内价格与净值",
          text: "盘中比较同一时点的场内价格和份额参考净值（IOPV）。复盘比较同一交易日的收盘价和公布净值。两者日期错开时，差额可能包含指数和汇率的后续变动。",
          links: [{ label: "查看场内 ETF 溢价清单", href: "/etf?sort=premium&direction=desc" }],
        },
        comparison,
      ],
    };
  }

  const share = product.share_class === "unspecified" ? "" : `${product.share_class} 类份额`;
  const related = relatedFundTopic(product, products, official);
  const category = categoryLabel(product);
  return {
    title: "产品资料与申购对照",
    description: `${headline}${share ? `的${share}` : ""}，收录于${category}基金。查看代销申购状态及额度的观察日、单位净值的披露日，并了解${related.title}。`,
    topics: [
      {
        title: "基金资料与份额",
        text: official?.summary || `${product.code} 收录于${category}基金。${share ? `这个代码对应 ${share}。` : ""}基金费用和业绩比较基准可在招募说明书或产品资料概要中核对。`,
        links: sourceLinks,
      },
      {
        title: "先核对申购渠道与日期",
        text: "代销额度以页面标注的观察日为准。查看基金公司公告时，留意生效日，以及限额是否按账户、份额和渠道分别计算。单位净值的披露日单独标注。",
        links: [{ label: "查看基金申购额度清单", href: "/tools?view=query&kind=funds" }],
      },
      related,
    ],
  };
}
