import { referenceReading } from './product/premium-reference.js';
import { ClosingReading } from './product/PremiumInsights.jsx';
import { trackEtf } from './tools/tool-events.js';
import { etfOutcome, premiumOrder, premiumQuality } from './product/etf-activity.js';
import { useEtfActivity } from './product/useEtfActivity.js';
import { matchesProductText } from './product/product-search.js';
import PremiumRanks from './product/PremiumRanks.jsx';
import { isCoreIndexProduct } from './tools/tool-public-data.js';
import { useQueryResult } from './tools/useQueryResult.js';
import WiseWordmark from "./platform/WiseWordmark.jsx";
import { compareInstruments } from './etf/compare-history.js';
import { useReadingEvents } from './tools/useReadingEvents.js';
import CompareModal from './etf/ProductCompareDialog.jsx';
import { lazy, Suspense, useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import DeferredChart from "./etf/DeferredChart.jsx";
import { useAuth } from "./auth/AuthProvider.jsx";
import { currentReturnTo } from "./auth/auth-client.js";
import { withMainSiteAttribution } from "./auth/main-site-attribution.js";
import UserCenter, { UserAvatar } from "./user/UserCenter.jsx";
import { CATEGORY_PAGE_META, GUIDE_SEO, HOME_SEO, ONCHAIN_SEO, SITE_ORIGIN } from "./seo/seo-content.js";
import { DesktopNavigation, MobileNavigation } from "./navigation/SiteNavigation.jsx";
import { FOOTER_NAV_ITEMS, VIP_JOIN_URL } from "./navigation/navigationConfig.js";
import { navigateWithinSite, pageVisits, PAGE_NAVIGATION_EVENT } from "./navigation/page-navigation.js";
import PlatformOverview from "./platform/PlatformOverview.jsx";
import DeferredPage from "./platform/DeferredPage.jsx";
import { PLATFORM_PAGE_META } from "./platform/platform-model.js";
import {EstimateCell} from './product/ProductMonitoringPanels.jsx';
import {FundListHeader,FundListToolbar,FundListNotes} from './product/FundListControls.jsx';
import MobileMarketTable, {MarketTableReading,MarketTableViewButton} from './product/MobileMarketTable.jsx';
import { useMobileMarketTable } from './product/useMobileMarketTable.js';
import {Dialog} from './platform/PlatformUI.jsx';
import {estimateForProduct} from './product/monitoring-model.js';
import {useMonitoringSnapshots} from './product/useMonitoringSnapshots.js';
import {useRiskSnapshots,drawdownTitle} from './product/useRiskSnapshots.js';
import {ReferenceHoldingsCard} from './etf/ReferencePortfolio.jsx';
import PurchasePath from './etf/PurchasePath.jsx';
import productCatalog from '../catalog/products.v1.json';
import {
  DATASET_STATE,
  deriveDatasetState,
  finiteAverage,
  formatPercent,
  normalizeApiEnvelope,
  normalizeObjectDataset,
  normalizeSubscriptionStatus,
  nullLastComparator,
  defaultSameIndexFundOrder,
  fundMatchesQualityFilters,
  fundPurchaseAvailabilityRank,
  premiumDisplayModel,
  etfPremiumView,
  shouldRequireAuth,
} from "./data/model.js";

const OnchainStocksPage = lazy(() => import("./onchain/OnchainStocksPage.jsx"));
const ProductPreview = lazy(() => import('./product/ProductPreview.jsx'));
const PRODUCTS_BY_CODE=new Map(productCatalog.products.map(product=>[product.code,product]));

// ─── Community Mode ───────────────────────────────────────────────────────────
// "telegram" → 弹窗显示电报图片 + 点击加入群聊按钮
// "wechat"   → 弹窗显示微信群聊二维码（原有逻辑）
const COMMUNITY_MODE = "telegram";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";
const MARKET_SENTIMENT_FIELDS = ["vix","fear_greed","pe","nasdaq_pe","ndx_price","spx_price"];
const INDEX_OVERVIEW_SEO = PLATFORM_PAGE_META.find(({ path }) => path === "/indices");
const MAIN_TAB_SEO = {
  overview: HOME_SEO,
  ...CATEGORY_PAGE_META,
  guide: GUIDE_SEO,
  onchain: ONCHAIN_SEO,
};
async function apiFetch(path, options={}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  if(!response.ok){
    const error = new Error(`API ${path} returned HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

// ─── Static Data ──────────────────────────────────────────────────────────────
// 迁移期离线目录生成器仍会读取这份旧字面量；Web 运行时不再使用它。
// 生产静态元数据唯一来源是 catalog/products.v1.json，日更字段只来自 API。
const FALLBACK = {
  nasdaq_passive: [
    { code:"019524",name:"华泰柏瑞纳斯达克100ETF联接(QDII)A",  fee_rate:0.65,scale:6.8,  ytd_return:16.66,track_error:1.65,daily_limit:"100元",  buy_status:"open",     code_c:"019525"},
    { code:"019547",name:"招商纳斯达克100ETF联接(QDII)A",      fee_rate:0.65,scale:15.8, ytd_return:16.22,track_error:1.72,daily_limit:"100元",  buy_status:"open",     code_c:"019548"},
    { code:"539001",name:"建信纳斯达克100指数QDIIA",            fee_rate:1.00,scale:13.2, ytd_return:16.21,track_error:2.17,daily_limit:"100元",  buy_status:"open",     code_c:"012752"},
    { code:"018966",name:"汇添富纳斯达克100ETF联接(QDII)A",    fee_rate:0.65,scale:11.3, ytd_return:15.49,track_error:2.08,daily_limit:"100元",  buy_status:"open",     code_c:"018967"},
    { code:"016452",name:"南方纳斯达克100指数(QDII)A",          fee_rate:0.65,scale:33.3, ytd_return:17.26,track_error:1.64,daily_limit:"200元",  buy_status:"open",     code_c:"016453"},
    { code:"000834",name:"大成纳斯达克100指数(QDII)A",          fee_rate:1.00,scale:38.8, ytd_return:16.76,track_error:1.51,daily_limit:"50元",   buy_status:"open",     code_c:"008971"},
    { code:"019172",name:"摩根纳斯达克100指数(QDII)A",          fee_rate:0.60,scale:26.1, ytd_return:17.66,track_error:2.15,daily_limit:"10元",   buy_status:"open",     code_c:"019173"},
    { code:"270042",name:"广发纳斯达克100ETF联接(QDII)",        fee_rate:1.00,scale:108.4,ytd_return:17.04,track_error:1.10,daily_limit:"10元",   buy_status:"open",     code_c:"006479"},
    { code:"019441",name:"万家纳斯达克100指数发起式(QDII)",     fee_rate:0.65,scale:5.0,  ytd_return:16.86,track_error:1.75,daily_limit:"10元",   buy_status:"open",     code_c:"019442"},
    { code:"161130",name:"易方达纳斯达克100ETF联接(QDII-LOF)A",fee_rate:0.60,scale:16.1, ytd_return:16.58,track_error:1.55,daily_limit:"10元",   buy_status:"open",     code_c:"012870"},
    { code:"040046",name:"华安纳斯达克100指数(QDII)",           fee_rate:0.80,scale:55.2, ytd_return:15.37,track_error:2.06,daily_limit:"10元",   buy_status:"open",     code_c:"014978"},
    { code:"160213",name:"国泰纳斯达克100指数(QDII)",           fee_rate:1.00,scale:18.6, ytd_return:17.58,track_error:1.03,daily_limit:"暂停申购",buy_status:"suspended",code_c:null},
    { code:"016055",name:"博时纳斯达克100ETF联接(QDII)A",       fee_rate:0.65,scale:15.6, ytd_return:17.32,track_error:1.52,daily_limit:"暂停申购",buy_status:"suspended",code_c:"016057"},
    { code:"018043",name:"天弘纳斯达克100指数(QDII)A",          fee_rate:0.60,scale:26.2, ytd_return:17.49,track_error:1.55,daily_limit:"暂停申购",buy_status:"suspended",code_c:"018044"},
    { code:"019736",name:"宝盈纳斯达克100指数(QDII)A",          fee_rate:0.65,scale:6.8,  ytd_return:17.19,track_error:1.55,daily_limit:"暂停申购",buy_status:"suspended",code_c:"019737"},
    { code:"016532",name:"嘉实纳斯达克100联接(QDII)A",          fee_rate:0.60,scale:21.1, ytd_return:16.4, track_error:1.60,daily_limit:"暂停申购",buy_status:"suspended",code_c:"016533"},
    { code:"015299",name:"华夏纳斯达克100ETF联接(QDII)A",       fee_rate:0.80,scale:3.8,  ytd_return:15.74,track_error:2.69,daily_limit:"暂停申购",buy_status:"suspended",code_c:"015300"},
    { code:"017091",name:"景顺长城纳斯达克科技市值加权ETF联接A", fee_rate:1.00,scale:25.8, ytd_return:24.22,track_error:3.11,daily_limit:"100元",  buy_status:"open",     code_c:"017093"},
  ],
  sp500_passive: [
    { code:"017641",name:"摩根标普500指数(QDII)A",           fee_rate:0.65,scale:31.6,ytd_return:11.75,track_error:2.57, daily_limit:"50元",   buy_status:"open",     code_c:"019305"},
    { code:"161125",name:"易方达标普500指数(QDII-LOF)A",     fee_rate:1.00,scale:14.7,ytd_return:11.74,track_error:2.39, daily_limit:"10元",   buy_status:"open",     code_c:"012860"},
    { code:"017028",name:"国泰标普500ETF联接(QDII)A",        fee_rate:0.75,scale:1.6, ytd_return:11.71,track_error:1.87, daily_limit:"暂停申购",buy_status:"suspended",code_c:"017030"},
    { code:"050025",name:"博时标普500ETF联接(QDII)A",        fee_rate:0.80,scale:67.6,ytd_return:12.14,track_error:1.31, daily_limit:"暂停申购",buy_status:"suspended",code_c:"006075"},
    { code:"007721",name:"天弘标普500(QDII-FOF)A",           fee_rate:0.80,scale:26.5,ytd_return:11.16,track_error:null, daily_limit:"暂停申购",buy_status:"suspended",code_c:"007722"},
    { code:"018064",name:"华夏标普500ETF联接(QDII)A",        fee_rate:0.75,scale:4.1, ytd_return:10.38,track_error:1.10, daily_limit:"暂停申购",buy_status:"suspended",code_c:"018065"},
    { code:"096001",name:"大成标普500等权重指数(QDII)A",     fee_rate:1.20,scale:6.1, ytd_return:7.17, track_error:1.69, daily_limit:"50元",   buy_status:"open",     code_c:"008401"},
    { code:"161128",name:"易方达标普信息科技指数(QDII-FOF)A",fee_rate:1.00,scale:36.8,ytd_return:22.13,track_error:10.85,daily_limit:"10元",   buy_status:"open",     code_c:null},
  ],
  us_active: [
    { code:"100055",name:"富国全球科技互联网股票(QDII)A",fee_rate:1.40,scale:10.2,ytd_return:37.81,daily_limit:"不限额",buy_status:"open"},
    { code:"016701",name:"银华海外数字经济量化选股混合(QDII)A",fee_rate:1.40,scale:11.2,ytd_return:27.21,daily_limit:"50000元",buy_status:"open"},
    { code:"005698",name:"华夏全球科技先锋混合(QDII)",fee_rate:1.40,scale:26.3,ytd_return:52.49,daily_limit:"10000元",buy_status:"open"},
    { code:"017144",name:"华宝海外新能源汽车股票(QDII)A",fee_rate:1.40,scale:2.6,ytd_return:24.08,daily_limit:"10000元",buy_status:"open"},
    { code:"270023",name:"广发全球精选股票(QDII)A",fee_rate:1.40,scale:104.5,ytd_return:32.39,daily_limit:"5000元",buy_status:"open"},
    { code:"008253",name:"华宝致远混合(QDII)A",fee_rate:1.40,scale:1.7,ytd_return:47.82,daily_limit:"3000元",buy_status:"open"},
    { code:"017436",name:"华宝纳斯达克精选股票(QDII)A",fee_rate:1.40,scale:46.2,ytd_return:26.08,daily_limit:"3000元",buy_status:"open"},
    { code:"501312",name:"华宝海外科技股票(QDII-FOF-LOF)A",fee_rate:1.20,scale:8.1,ytd_return:31.04,daily_limit:"2000元",buy_status:"open"},
    { code:"501226",name:"长城全球新能源汽车股票(QDII-LOF)A",fee_rate:1.40,scale:4.7,ytd_return:48.21,daily_limit:"1000元",buy_status:"open"},
    { code:"006555",name:"浦银安盛全球智能科技股票(QDII)A",fee_rate:1.40,scale:8.7,ytd_return:43.81,daily_limit:"500元",buy_status:"open"},
    { code:"017730",name:"嘉实全球产业升级股票(QDII)A",fee_rate:1.40,scale:7.2,ytd_return:75.36,daily_limit:"100元",buy_status:"open"},
    { code:"006373",name:"国富全球科技互联混合(QDII)人民币A",fee_rate:1.40,scale:24.3,ytd_return:53.48,daily_limit:"100元",buy_status:"open"},
    { code:"000043",name:"嘉实美国成长股票(QDII)",fee_rate:1.40,scale:50.1,ytd_return:20.01,daily_limit:"100元",buy_status:"open"},
    { code:"012920",name:"易方达全球成长精选混合(QDII)A",fee_rate:1.40,scale:28.3,ytd_return:107.95,daily_limit:"50元",buy_status:"open"},
    { code:"539002",name:"建信新兴市场优选混合(QDII)A",fee_rate:1.40,scale:4.6,ytd_return:92.11,daily_limit:"50元",buy_status:"open"},
    { code:"001668",name:"汇添富全球移动互联混合(QDII)A",fee_rate:1.40,scale:0.0,ytd_return:43.29,daily_limit:"不限额",buy_status:"open"},
    { code:"016664",name:"天弘全球高端制造混合(QDII)A",fee_rate:1.40,scale:0.0,ytd_return:0,daily_limit:"不限额",buy_status:"open"},
    { code:"002891",name:"华夏移动互联灵活配置混合(QDII)A",fee_rate:1.40,scale:0.0,ytd_return:120.50,daily_limit:"不限额",buy_status:"open"},
    { code:"457001",name:"国富亚洲机会股票(QDII)A",fee_rate:1.40,scale:0.0,ytd_return:143.79,daily_limit:"不限额",buy_status:"open"},
    { code:"004877",name:"汇添富全球医疗混合(QDII)人民币",fee_rate:1.40,scale:0.0,ytd_return:27.85,daily_limit:"不限额",buy_status:"open"},
    { code:"006308",name:"汇添富全球消费混合(QDII)人民币A",fee_rate:1.40,scale:0.0,ytd_return:11.6,daily_limit:"不限额",buy_status:"open"},
    { code:"006309",name:"汇添富全球消费混合(QDII)人民币C",fee_rate:1.40,scale:0.0,ytd_return:10.5,daily_limit:"不限额",buy_status:"open"},
    { code:"018155",name:"创金合信全球医药生物股票发起式(QDII)A",fee_rate:1.40,scale:0.0,ytd_return:89.49,daily_limit:"不限额",buy_status:"open"},
    { code:"018156",name:"创金合信全球医药生物股票发起式(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:88.8,daily_limit:"不限额",buy_status:"open"},
    { code:"017437",name:"华宝纳斯达克精选股票发起式(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:16.7,daily_limit:"不限额",buy_status:"open"},
    { code:"017731",name:"嘉实全球产业升级股票发起式(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:53.78,daily_limit:"不限额",buy_status:"open"},
    { code:"022184",name:"富国全球科技互联网股票(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:43.99,daily_limit:"不限额",buy_status:"open"},
    { code:"016702",name:"银华海外数字经济量化选股混合(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:23.74,daily_limit:"不限额",buy_status:"open"},
    { code:"016823",name:"天弘全球新能源汽车股票(QDII-LOF)C",fee_rate:1.40,scale:0.0,ytd_return:35.54,daily_limit:"不限额",buy_status:"open"},
    { code:"018036",name:"长城全球新能源车股票发起式(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:29.8,daily_limit:"不限额",buy_status:"open"},
    { code:"017145",name:"华宝海外新能源汽车股票发起式(QDII)C",fee_rate:1.40,scale:0.0,ytd_return:26.14,daily_limit:"不限额",buy_status:"open"},
  ],
  // 场内ETF — 名称经 fundgz 实测验证，premium 为实际市场水平
  etfs: [
    { code:"513100",name:"国泰纳斯达克100ETF",           tracking_index:"纳斯达克100",         scale:167.9,ytd_return:16.99,premium:4.94,volume:3.6, change_pct:0.0,fee_rate:0.80,track_error:1.07},
    { code:"513110",name:"华泰柏瑞纳斯达克100ETF",       tracking_index:"纳斯达克100",         scale:41.6, ytd_return:16.60,premium:3.32,volume:1.5, change_pct:0.0,fee_rate:1.00,track_error:1.04},
    { code:"159941",name:"广发纳斯达克100ETF",           tracking_index:"纳斯达克100",         scale:297.8,ytd_return:16.41,premium:4.35,volume:7.8, change_pct:0.0,fee_rate:1.00,track_error:1.03},
    { code:"513300",name:"华夏纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:112.5,ytd_return:14.72,premium:3.73,volume:3.1, change_pct:0.0,fee_rate:0.80,track_error:2.53},
    { code:"159659",name:"招商纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:79.3, ytd_return:17.42,premium:3.62,volume:1.3, change_pct:0.0,fee_rate:0.65,track_error:1.08},
    { code:"159632",name:"华安纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:97.8, ytd_return:16.28,premium:3.27,volume:1.9, change_pct:0.0,fee_rate:0.80,track_error:1.24},
    { code:"513870",name:"富国纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:20.2, ytd_return:17.41,premium:3.39,volume:0.3, change_pct:0.0,fee_rate:0.63,track_error:0.86},
    { code:"159696",name:"易方达纳斯达克100ETF(QDII)",   tracking_index:"纳斯达克100",         scale:39.7, ytd_return:17.37,premium:3.79,volume:0.5, change_pct:0.0,fee_rate:0.63,track_error:0.86},
    { code:"159660",name:"汇添富纳斯达克100ETF(QDII)",   tracking_index:"纳斯达克100",         scale:37.7, ytd_return:17.24,premium:3.52,volume:0.4, change_pct:0.0,fee_rate:0.66,track_error:0.88},
    { code:"159501",name:"嘉实纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:100.7,ytd_return:17.14,premium:3.52,volume:1.2, change_pct:0.0,fee_rate:0.61,track_error:0.86},
    { code:"513390",name:"博时纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:35.6, ytd_return:17.12,premium:3.52,volume:0.4, change_pct:0.0,fee_rate:0.69,track_error:0.91},
    { code:"159513",name:"大成纳斯达克100ETF(QDII)",     tracking_index:"纳斯达克100",         scale:59.7, ytd_return:16.50,premium:3.52,volume:0.8, change_pct:0.0,fee_rate:1.01,track_error:0.88},
    { code:"159509",name:"景顺长城纳斯达克科技ETF(QDII)", tracking_index:"纳斯达克科技市值加权",scale:123.3,ytd_return:27.55,premium:16.9,volume:5.3, change_pct:0.0,fee_rate:1.00,track_error:1.88},
    { code:"513500",name:"博时标普500ETF",               tracking_index:"标普500",             scale:223.2,ytd_return:13.89,premium:4.54,volume:2.3, change_pct:0.0,fee_rate:0.80,track_error:1.07},
    { code:"159612",name:"国泰标普500ETF(QDII)",         tracking_index:"标普500",             scale:7.9,  ytd_return:13.74,premium:4.63,volume:0.1, change_pct:0.0,fee_rate:0.75,track_error:1.01},
    { code:"513650",name:"南方标普500ETF(QDII)",         tracking_index:"标普500",             scale:46.8, ytd_return:13.82,premium:3.06,volume:1.0, change_pct:0.0,fee_rate:0.75,track_error:1.05},
  ],
};

// ─── FX / Index Historical Data ───────────────────────────────────────────────
// USD/CNY 年末汇率（来源：中国外汇交易中心 / Wind 公开数据）
// 格式：[年初汇率, 年末汇率]
const FX_ANNUAL = {
  2015:[6.2078,6.4936], 2016:[6.4936,6.9448], 2017:[6.9448,6.5063],
  2018:[6.5063,6.8775], 2019:[6.8775,6.9762], 2020:[6.9762,6.5249],
  2021:[6.5249,6.3726], 2022:[6.3726,6.8972], 2023:[6.8972,7.1001],
  2024:[7.1001,7.2996], 2025:[7.2996,7.0059],
};
// 年度涨跌幅（来源：Slickcharts，纳指100价格口径，标普500总回报含股息，1990-2025）
const INDEX_ANNUAL = {
  nasdaq:{
    1990:-10.41,1991:64.99,1992:8.87,1993:10.58,1994:1.50,
    1995:42.54,1996:42.54,1997:20.63,1998:85.31,1999:101.95,
    2000:-36.84,2001:-32.65,2002:-37.58,2003:49.12,2004:10.44,
    2005:1.49,2006:6.79,2007:18.67,2008:-41.89,2009:53.54,
    2010:19.22,2011:2.70,2012:16.82,2013:34.99,2014:17.94,
    2015:8.43,2016:5.89,2017:31.52,2018:-1.04,2019:37.96,
    2020:47.58,2021:26.63,2022:-32.97,2023:53.81,2024:24.88,2025:20.17,
  },
  sp500:{
    1990:-3.10,1991:30.47,1992:7.62,1993:10.08,1994:1.32,
    1995:37.58,1996:22.96,1997:33.36,1998:28.58,1999:21.04,
    2000:-9.10,2001:-11.89,2002:-22.10,2003:28.68,2004:10.88,
    2005:4.91,2006:15.79,2007:5.49,2008:-37.00,2009:26.46,
    2010:15.06,2011:2.11,2012:16.00,2013:32.39,2014:13.69,
    2015:1.38,2016:11.96,2017:21.83,2018:-4.38,2019:31.49,
    2020:18.40,2021:28.71,2022:-18.11,2023:26.29,2024:25.02,2025:17.88,
  },
};

// 关键周期年化复合收益率 CAGR（来源：Slickcharts，截至2025年）
const INDEX_CAGR = {
  nasdaq:{ "36年\n1990-2025":14.03, "15年\n2011-2025":17.60, "10年\n2016-2025":18.58, "5年\n2021-2025":14.40 },
  sp500: { "36年\n1990-2025":10.80, "15年\n2011-2025":14.07, "10年\n2016-2025":14.82, "5年\n2021-2025":14.43 },
};

// ─── Design Tokens ────────────────────────────────────────────────────────────
const C = {
  bg:"#f4f6fa", surface:"#ffffff", surfaceHover:"#f7f9fc",
  card:"#ffffff", border:"#e1e7f0", borderLight:"#eaf0f8",
  text:"#18243b", textMuted:"#5d6b83", textDim:"#77859c",
  accent:"#3468ec", accentDim:"#2e5ed2", accentBg:"#3468ec08",
  green:"#1a9e4a", greenBg:"#1a9e4a0d",
  red:"#d93025",   redBg:"#d930250d",
  orange:"#c4570a", orangeBg:"#c4570a0d",
  purple:"#8053c5", purpleBg:"#8053c50d",
  cyan:"#228b80",  cyanBg:"#228b800d",
  bgAlt:"#f4f6fa",
};

// ─── Hooks ────────────────────────────────────────────────────────────────────
function useCountUp(target, duration=900) {
  const [val, setVal] = useState(0);
  const raf = useRef(null);
  useEffect(()=>{
    const n = parseFloat(String(target).replace(/[^0-9.]/g,""))||0;
    const start = performance.now();
    cancelAnimationFrame(raf.current);
    const tick = now => {
      const t = Math.min((now-start)/duration,1);
      const ease = 1-Math.pow(1-t,3);
      setVal(+(n*ease).toFixed(1));
      if(t<1) raf.current=requestAnimationFrame(tick);
    };
    raf.current=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(raf.current);
  },[target,duration]);
  return val;
}

function useScrollReveal(threshold=0.12) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(()=>{
    const obs = new IntersectionObserver(([e])=>{
      if(e.isIntersecting){setVisible(true);obs.disconnect();}
    },{threshold});
    if(ref.current) obs.observe(ref.current);
    return ()=>obs.disconnect();
  },[threshold]);
  return [ref, visible];
}

function useWindowWidth() {
  const [width, setWidth] = useState(typeof window!=="undefined"?window.innerWidth:1280);
  useEffect(()=>{
    const h=()=>setWidth(window.innerWidth);
    window.addEventListener("resize",h,{passive:true});
    return ()=>window.removeEventListener("resize",h);
  },[]);
  return width;
}

function useHover() {
  const [hovered, setHovered] = useState(false);
  return [hovered, {onMouseEnter:()=>setHovered(true), onMouseLeave:()=>setHovered(false)}];
}

// ─── Base Card with hover lift ─────────────────────────────────────────────────
function Card({children, style={}, className="", onClick}) {
  const [h,hProps] = useHover();
  return (
    <div {...hProps} onClick={onClick}
      className={`lift-card ${className}`}
      style={{
        background:C.card, border:`1px solid ${C.border}`, borderRadius:18,
        boxShadow: h?"0 12px 40px rgba(0,0,0,0.11)":"0 2px 16px rgba(0,0,0,0.06)",
        transform: h?"translateY(-4px)":"translateY(0)",
        transition:"box-shadow 0.28s ease, transform 0.28s ease, border-color 0.28s ease",
        borderColor: h ? C.borderLight : C.border,
        cursor: onClick?"pointer":"default",
        ...style,
      }}>
      {children}
    </div>
  );
}

// ─── Reveal wrapper ───────────────────────────────────────────────────────────
function Reveal({children, delay=0}) {
  const [ref,vis] = useScrollReveal();
  return (
    <div ref={ref} style={{
      opacity: vis?1:0,
      transform: vis?"translateY(0)":"translateY(22px)",
      transition:`opacity 0.5s ease ${delay}s, transform 0.5s ease ${delay}s`,
    }}>
      {children}
    </div>
  );
}

// ─── StatCard ─────────────────────────────────────────────────────────────────
function StatCard({label,value,sub,color=C.accent,index=0}) {
  const numStr = String(value).replace(/[^0-9.]/g,"");
  const prefix = String(value).startsWith("+") ? "+" : String(value).startsWith("-") ? "-" : "";
  const suffix = String(value).replace(/^[+-]?[\d.]+/,"");
  const counted = useCountUp(numStr,900);
  const [h,hProps] = useHover();
  return (
    <div {...hProps} className="stat-card"
      style={{
        background:C.card, border:`1px solid ${h?C.borderLight:C.border}`,
        borderRadius:18, padding:"24px 28px", flex:1, minWidth:180,
        position:"relative", overflow:"hidden",
        boxShadow:h?"0 12px 40px rgba(0,0,0,0.10)":"0 2px 16px rgba(0,0,0,0.06)",
        transform:h?"translateY(-4px)":"translateY(0)",
        transition:"all 0.28s ease",
        animationDelay:`${index*0.08}s`,
      }}>
      <div style={{position:"absolute",top:-20,right:-20,width:80,height:80,borderRadius:"50%",background:color+"08"}}/>
      <div style={{position:"absolute",bottom:0,left:0,height:2,width:h?"100%":"0%",background:`linear-gradient(90deg,${color},${color}60)`,transition:"width 0.4s ease",borderRadius:"0 0 0 18px"}}/>
      <div style={{fontSize:11,color:C.textDim,marginBottom:8,letterSpacing:0.8,textTransform:"uppercase",fontWeight:600}}>{label}</div>
      <div style={{fontSize:30,fontWeight:800,color,letterSpacing:-1}}>
        {prefix}{isNaN(parseFloat(numStr)) ? value : `${counted}${suffix}`}
      </div>
      {sub&&<div style={{fontSize:12,color:C.textMuted,marginTop:5}}>{sub}</div>}
    </div>
  );
}

// ─── SentimentCard ────────────────────────────────────────────────────────────
function SentimentCard({title, value, label, sub, color, barPct, index=0}) {
  const [h,hProps] = useHover();
  return (
    <div {...hProps} style={{
      background:C.card, border:`1px solid ${h?C.borderLight:C.border}`,
      borderRadius:18, padding:"20px 24px", flex:1, minWidth:200,
      position:"relative", overflow:"hidden",
      boxShadow:h?"0 12px 40px rgba(0,0,0,0.10)":"0 2px 16px rgba(0,0,0,0.06)",
      transform:h?"translateY(-4px)":"translateY(0)",
      transition:"all 0.28s ease",
      animationDelay:`${index*0.08}s`,
    }}>
      <div style={{position:"absolute",top:-20,right:-20,width:80,height:80,borderRadius:"50%",background:color+"08"}}/>
      <div style={{position:"absolute",bottom:0,left:0,height:2,width:h?"100%":"0%",background:`linear-gradient(90deg,${color},${color}60)`,transition:"width 0.4s ease",borderRadius:"0 0 0 18px"}}/>
      <div style={{fontSize:11,color:C.textDim,marginBottom:8,letterSpacing:0.8,textTransform:"uppercase",fontWeight:600}}>{title}</div>
      <div style={{display:"flex",alignItems:"baseline",gap:10,marginBottom:10}}>
        <div style={{fontSize:28,fontWeight:800,color,letterSpacing:-1}}>{value??'--'}</div>
        {label&&<div style={{fontSize:13,fontWeight:700,color,background:color+"18",padding:"2px 10px",borderRadius:20}}>{label}</div>}
      </div>
      {barPct!=null&&(
        <div style={{marginBottom:8}}>
          <div style={{height:5,background:C.borderLight,borderRadius:3,overflow:"hidden",position:"relative"}}>
            <div style={{position:"absolute",left:0,top:0,height:"100%",borderRadius:3,width:`${Math.min(Math.max(barPct,0),100)}%`,background:`linear-gradient(90deg,${C.green},${C.orange} 50%,${C.red})`,transition:"width 0.8s ease"}}/>
            <div style={{position:"absolute",top:-2,height:9,width:3,borderRadius:2,background:color,left:`calc(${Math.min(Math.max(barPct,0),100)}% - 1.5px)`,transition:"left 0.8s ease",boxShadow:`0 0 6px ${color}`}}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:4,fontSize:10,color:C.textDim}}>
            <span>0</span><span>50</span><span>100</span>
          </div>
        </div>
      )}
      {sub&&<div style={{fontSize:12,color:C.textMuted,marginTop:2}}>{sub}</div>}
    </div>
  );
}

// ─── 美国地标 SVG 剪影（卡片背景装饰）────────────────────────────────────────
/* 自由女神像剪影 —— 用于标普500卡片 */
const StatueOfLiberty = ({color}) => (
  <svg viewBox="0 0 130 240" width="104" height="192" style={{display:"block"}} fill={color}>
    <defs>
      <linearGradient id="sol-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={color} stopOpacity="1"/>
        <stop offset="100%" stopColor={color} stopOpacity="0.7"/>
      </linearGradient>
    </defs>
    {/* 火焰 */}
    <path d="M95 22 C92 16 90 10 93 4 C95 0 97 0 99 4 C101 0 103 0 105 4 C108 10 106 16 103 22 C102 18 101 14 99 12 C97 14 96 18 95 22 Z" fill="url(#sol-fade)"/>
    {/* 火炬杆 */}
    <path d="M96 22 C94 24 93 28 94 32 L97 32 L97 40 L101 40 L101 32 L104 32 C105 28 104 24 102 22 Z"/>
    {/* 举右臂 */}
    <path d="M99 38 C96 42 90 50 82 58 C78 62 74 62 72 58 C74 52 82 44 90 38 Z"/>
    {/* 右臂连肩 */}
    <path d="M74 60 C70 66 68 72 70 78 L78 76 C76 70 78 64 82 60 Z"/>
    {/* 王冠 */}
    <path d="M34 82 L38 66 L42 80 L46 62 L50 78 L54 62 L58 78 L62 64 L66 80 L70 66 L74 82 Z"/>
    {/* 头部 */}
    <ellipse cx="54" cy="94" rx="17" ry="19"/>
    {/* 脖颈 */}
    <path d="M48 112 C48 114 50 116 54 116 C58 116 60 114 60 112 L58 108 L50 108 Z"/>
    {/* 右肩斗篷 */}
    <path d="M60 112 C68 108 76 102 80 92 C82 86 80 80 76 80 C74 86 72 96 66 106 Z"/>
    {/* 主体长袍（流畅曲线） */}
    <path d="M34 116 C28 138 22 162 18 188 C16 202 16 214 18 224 L90 224 C92 214 92 202 90 188 C86 162 80 138 74 116 C66 112 56 110 48 112 C42 112 38 114 34 116 Z"/>
    {/* 左臂 + 石板 */}
    <path d="M34 116 C28 112 20 112 14 118 C10 124 12 134 20 136 L32 130 Z"/>
    <path d="M6 108 C4 108 2 110 2 114 L2 130 C2 134 4 136 8 136 L24 136 C28 136 30 134 30 130 L30 114 C30 110 28 108 24 108 Z" opacity="0.9"/>
    {/* 底座 */}
    <path d="M14 224 C12 226 10 228 10 232 L110 232 C110 228 108 226 106 224 Z"/>
    <rect x="6" y="232" width="108" height="8" rx="2"/>
  </svg>
);

/* 国会大厦剪影 —— 用于纳斯达克100卡片 */
const CapitolBuilding = ({color}) => (
  <svg viewBox="0 0 300 178" width="272" height="162" style={{display:"block"}} fill={color}>
    {/* 地基 */}
    <rect x="0" y="170" width="300" height="8" rx="2"/>
    <rect x="8" y="162" width="284" height="8" rx="1"/>
    <rect x="22" y="155" width="256" height="7"/>
    {/* 左翼 */}
    <path d="M22 155 L22 120 C22 116 26 114 30 114 L96 114 L96 120 L30 120 L30 155 Z"/>
    {/* 右翼 */}
    <path d="M204 114 L270 114 C274 114 278 116 278 120 L278 155 L272 155 L272 120 L204 120 Z"/>
    {/* 主楼 */}
    <rect x="90" y="110" width="120" height="45"/>
    {/* 柱廊（主楼用渐变暗示列柱，不用矩形） */}
    <path d="M96 110 L96 155 M103 110 L103 155 M110 110 L110 155 M117 110 L117 155 M124 110 L124 155 M131 110 L131 155 M138 110 L138 155 M145 110 L145 155 M152 110 L152 155 M159 110 L159 155 M166 110 L166 155 M173 110 L173 155 M180 110 L180 155 M187 110 L187 155 M194 110 L194 155 M201 110 L201 155 M208 110 L208 155"
      stroke={color} strokeWidth="3" strokeOpacity="0.45" fill="none"/>
    {/* 左翼柱廊 */}
    <path d="M30 120 L30 155 M37 120 L37 155 M44 120 L44 155 M51 120 L51 155 M58 120 L58 155 M65 120 L65 155 M72 120 L72 155 M79 120 L79 155 M86 120 L86 155 M93 120 L93 155"
      stroke={color} strokeWidth="2.5" strokeOpacity="0.4" fill="none"/>
    {/* 右翼柱廊 */}
    <path d="M207 120 L207 155 M214 120 L214 155 M221 120 L221 155 M228 120 L228 155 M235 120 L235 155 M242 120 L242 155 M249 120 L249 155 M256 120 L256 155 M263 120 L263 155 M270 120 L270 155"
      stroke={color} strokeWidth="2.5" strokeOpacity="0.4" fill="none"/>
    {/* 山花（三角楣） */}
    <path d="M90 110 L150 96 L210 110 Z"/>
    {/* 圆顶鼓座 */}
    <rect x="124" y="88" width="52" height="14"/>
    {/* 鼓座小柱 */}
    <path d="M128 88 L128 102 M133 88 L133 102 M138 88 L138 102 M143 88 L143 102 M148 88 L148 102 M153 88 L153 102 M158 88 L158 102 M163 88 L163 102 M168 88 L168 102"
      stroke={color} strokeWidth="2" strokeOpacity="0.5" fill="none"/>
    {/* 圆顶主体（平滑贝塞尔） */}
    <path d="M124 88 C124 58 134 38 150 32 C166 38 176 58 176 88 Z"/>
    {/* 圆顶腰线装饰 */}
    <path d="M130 72 C132 62 138 54 150 50 C162 54 168 62 170 72 Z" opacity="0.5"/>
    {/* 灯笼 */}
    <rect x="143" y="24" width="14" height="10" rx="3"/>
    <rect x="146" y="16" width="8" height="10" rx="2"/>
    {/* 旗杆 + 旗 */}
    <rect x="149" y="2" width="2.5" height="16"/>
    <path d="M151.5 3 L163 8 L151.5 13 Z"/>
  </svg>
);

function ReturnTag({label, value}) {
  if (value==null) return null;
  const c = value>=0 ? C.green : C.red;
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:2,padding:"6px 14px",borderRadius:12,background:c+"12",border:`1px solid ${c}22`}}>
      <div style={{fontSize:10,color:C.textDim,fontWeight:500,whiteSpace:"nowrap"}}>{label}</div>
      <div style={{fontSize:13,fontWeight:700,color:c}}>{value>=0?"+":""}{value}%</div>
    </div>
  );
}

function IndexPriceCard({title, ticker, price, changePct, returns={}, asOf, color, index=0}) {
  const [h,hProps] = useHover();
  const fmt = v => v==null ? '--' : v.toLocaleString('en-US', {maximumFractionDigits:2});
  const chgColor = changePct==null ? C.textDim : changePct>=0 ? C.green : C.red;
  const isNasdaq = index === 0;
  return (
    <div {...hProps} style={{
      background:C.card, border:`1px solid ${h?C.borderLight:C.border}`,
      borderRadius:18, padding:"22px 28px", flex:1,
      position:"relative", overflow:"hidden",
      boxShadow:h?"0 12px 40px rgba(0,0,0,0.10)":"0 2px 16px rgba(0,0,0,0.06)",
      transform:h?"translateY(-2px)":"translateY(0)",
      transition:"all 0.28s ease",
      animationDelay:`${index*0.08}s`,
    }}>
      {/* 背景地标剪影 */}
      <div style={{
        position:"absolute",
        bottom: isNasdaq ? -6 : -10,
        right: isNasdaq ? 0 : -2,
        opacity: h ? 0.20 : 0.10,
        transition:"opacity 0.35s ease",
        pointerEvents:"none",
        filter:`blur(0.6px) saturate(0.2) brightness(0.55)`,
      }}>
        {isNasdaq
          ? <CapitolBuilding color={color}/>
          : <StatueOfLiberty color={color}/>
        }
      </div>
      {/* 渐变遮罩：右边保留，左边自然淡出 */}
      <div style={{
        position:"absolute", top:0, left:0, bottom:0, right:0,
        background:`linear-gradient(to right, ${C.card} 0%, ${C.card} 28%, transparent 62%)`,
        pointerEvents:"none",
      }}/>
      <div style={{position:"absolute",bottom:0,left:0,height:2,width:h?"100%":"0%",background:`linear-gradient(90deg,${color},${color}60)`,transition:"width 0.4s ease",borderRadius:"0 0 0 18px"}}/>

      {/* 内容层 */}
      <div style={{position:"relative",zIndex:1}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{fontSize:13,color:C.textMuted,fontWeight:600}}>{title}</div>
            <div style={{fontSize:11,color:C.textDim,fontWeight:400}}>{ticker}</div>
          </div>
          {changePct!=null&&(
            <div style={{fontSize:12,fontWeight:700,color:chgColor,background:chgColor+"15",padding:"3px 10px",borderRadius:20}}>
              {asOf ? `${asOf} ` : "最近交易日 "}{changePct>=0?"+":""}{changePct}%
            </div>
          )}
        </div>
        <div style={{fontSize:34,fontWeight:800,color,letterSpacing:-1,marginBottom:16}}>{price==null?'--':fmt(price)}</div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <ReturnTag label="近1年" value={returns.yr1}/>
          <ReturnTag label="近半年" value={returns.mo6}/>
          <ReturnTag label="近1月" value={returns.mo1}/>
          <ReturnTag label="近15日" value={returns.d15}/>
        </div>
      </div>
    </div>
  );
}

// ─── 市场 AI 解读（DeepSeek API）─────────────────────────────────────────────
const LEVEL_COLOR = {bullish: C.green, bearish: C.red, neutral: C.orange};

function MarketAISummary({aiInsight, aiLoading, ndx, spx}) {
  const insights = aiInsight?.insights;
  const generatedAt = aiInsight?.generated_at;

  // 没有 API Key 时的降级规则文案
  const fallbackInsights = useMemo(() => {
    if (!ndx || !spx) return [];
    const p = (v, s="") => v==null ? '--' : `${v>=0?'+':''}${v}${s}`;
    const out = [];
    const ndxStreak = ndx.streak || 0;
    const spxStreak = spx.streak || 0;
    const ndxAtHigh = Number.isFinite(ndx.pct_from_high) && ndx.pct_from_high >= -0.5;
    const spxAtHigh = Number.isFinite(spx.pct_from_high) && spx.pct_from_high >= -0.5;
    if (ndxAtHigh && spxAtHigh)
      out.push({icon:"📍",tag:"接近年内高位",level:"bullish",text:`纳指100（${ndx.price?.toLocaleString('en-US')}）与标普500（${spx.price?.toLocaleString('en-US')}）都处于各自近一年高点约0.5%以内。`});
    if (ndxStreak >= 7)
      out.push({icon:"📈",tag:`纳指连涨${ndxStreak}天`,level:"bullish",text:`纳指100已连续 ${ndxStreak} 个交易日收涨，近15日价格收益为 ${p(ndx.returns?.d15,'%')}；这是动量描述，不代表后续方向。`});
    else if (ndxStreak >= 3)
      out.push({icon:"📈",tag:`纳指连涨${ndxStreak}天`,level:"bullish",text:`纳指100连续 ${ndxStreak} 日上涨，短期动能强劲，15日涨幅 ${p(ndx.returns?.d15,'%')}。`});
    if ((ndx.returns?.yr1||0) > 35)
      out.push({icon:"↗️",tag:"近一年涨幅较大",level:"neutral",text:`纳指100近一年价格收益为 ${p(ndx.returns?.yr1,'%')}，标普500同期为 ${p(spx.returns?.yr1,'%')}；两者仅为美元价格口径。`});
    if (spxStreak >= 5)
      out.push({icon:"📊",tag:`标普连涨${spxStreak}天`,level:"bullish",text:`标普500连续 ${spxStreak} 个交易日上涨，近15日价格收益为 ${p(spx.returns?.d15,'%')}。`});
    return out.slice(0,2);
  }, [ndx, spx]);

  const items = insights?.length ? insights : fallbackInsights;
  const isAI = !!(insights?.length);

  return (
    <div style={{display:"flex",flexDirection:"column",gap:10,height:"100%"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:2}}>
        <div style={{fontSize:13,fontWeight:700,color:C.text}}>市场解读</div>
        <div style={{fontSize:10,color: isAI ? C.green : C.textDim,
          background: isAI ? C.green+"15" : C.bgAlt,
          border: isAI ? `1px solid ${C.green}30` : "none",
          padding:"2px 8px",borderRadius:10}}>
          {isAI ? "DeepSeek AI" : "规则引擎"}
        </div>
        {aiLoading && <div style={{fontSize:10,color:C.textDim}}>AI 分析中…</div>}
      </div>
      {items.length === 0 ? (
        <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:C.textDim}}>
          {aiLoading ? "正在调用 DeepSeek 生成分析…" : "数据加载中…"}
        </div>
      ) : items.slice(0,2).map((item, i) => {
        const color = LEVEL_COLOR[item.level] || C.textMuted;
        return (
          <div key={i} style={{
            padding:"11px 14px", borderRadius:12, flex:1,
            background: color+"0a", border:`1px solid ${color}20`,
          }}>
            <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5}}>
              <span style={{fontSize:13}}>{item.icon}</span>
              <span style={{fontSize:11,fontWeight:700,color,background:color+"18",padding:"1px 8px",borderRadius:8}}>{item.tag}</span>
            </div>
            <div style={{fontSize:12,color:C.textMuted,lineHeight:1.75}}>{item.text}</div>
          </div>
        );
      })}
      <div style={{fontSize:10,color:C.textDim,paddingTop:4}}>
        {isAI && generatedAt ? `DeepSeek · ${generatedAt}` : "数据来源：Yahoo Finance"}
      </div>
    </div>
  );
}

function IndexPriceRow({sentiment, aiInsight, aiLoading, isMobile}) {
  const ndx = sentiment?.ndx_price;
  const spx = sentiment?.spx_price;
  const round2 = v => Math.round(v * 100) / 100;
  // 合并图表数据
  const buildPct = (history=[]) => {
    if (history.length < 2) return {};
    const base = history[0].close;
    const map = {};
    history.forEach(d => { map[d.date] = {close: d.close, pct: base ? round2((d.close-base)/base*100) : 0}; });
    return map;
  };
  const ndxMap = buildPct(ndx?.history);
  const spxMap = buildPct(spx?.history);
  const allDates = [...new Set([...Object.keys(ndxMap), ...Object.keys(spxMap)])].sort();
  const merged = allDates.map(date => ({
    date,
    ndx: ndxMap[date]?.pct ?? null,
    ndxClose: ndxMap[date]?.close,
    spx: spxMap[date]?.pct ?? null,
    spxClose: spxMap[date]?.close,
  }));
  const hasData = merged.length > 1;

  return (
    <div style={{marginBottom: isMobile?16:24}}>
      {/* 顶部数据卡 */}
      <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"repeat(2,1fr)",gap:isMobile?10:16,marginBottom:isMobile?10:16}}>
        <IndexPriceCard title="纳斯达克100" ticker="^NDX" price={ndx?.price} changePct={ndx?.change_pct} returns={ndx?.returns||{}} asOf={ndx?.as_of} color={C.accent} index={0}/>
        <IndexPriceCard title="标普500" ticker="^GSPC" price={spx?.price} changePct={spx?.change_pct} returns={spx?.returns||{}} asOf={spx?.as_of} color={C.cyan} index={1}/>
      </div>

      {/* 图表 + AI解读 */}
      <Card style={{padding:"16px 20px"}}>
        <div style={{display:"grid", gridTemplateColumns: isMobile ? "1fr" : "3fr 2fr", gap: 0, alignItems: "stretch"}}>
          {/* 左：走势图 */}
          <div style={{paddingRight: isMobile?0:24, display:"flex", flexDirection:"column", minHeight:0}}>
            <div style={{fontSize:12,fontWeight:700,color:C.text,marginBottom:2}}>近15日走势对比</div>
            <div style={{fontSize:10,color:C.textDim,marginBottom:8}}>以区间首日为基准 · 累计涨幅（%）</div>
            {hasData ? (
              <div style={{flex:1, minHeight:130}}>
              <DeferredChart height={130}>
                {chartComponents => {
                  const { ResponsiveContainer, AreaChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Area, Legend } = chartComponents;
                  return (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={merged} margin={{top:2,right:4,left:-20,bottom:0}}>
                        <defs>
                          <linearGradient id="ndx-grad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={C.accent} stopOpacity={0.18}/>
                            <stop offset="95%" stopColor={C.accent} stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="spx-grad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={C.orange} stopOpacity={0.18}/>
                            <stop offset="95%" stopColor={C.orange} stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                        <XAxis dataKey="date" tick={{fill:C.textDim,fontSize:9}} axisLine={false} tickLine={false} interval="preserveStartEnd"/>
                        <YAxis tick={{fill:C.textDim,fontSize:9}} axisLine={false} tickLine={false} unit="%" tickFormatter={v=>`${v>0?"+":""}${v}`}/>
                        <ReferenceLine y={0} stroke={C.border} strokeDasharray="3 3"/>
                        <Tooltip content={({active,payload,label})=>active&&payload?.length?(
                          <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:10,padding:"8px 12px",fontSize:11,minWidth:160}}>
                            <div style={{color:C.textDim,marginBottom:4,fontWeight:600}}>{label}</div>
                            {payload.filter(p=>p.value!=null).map(p=>(
                              <div key={p.dataKey} style={{display:"flex",alignItems:"center",gap:6,marginBottom:2}}>
                                <div style={{width:6,height:6,borderRadius:"50%",background:p.color,flexShrink:0}}/>
                                <span style={{color:C.textMuted,flex:1}}>{p.dataKey==='ndx'?'纳指100':'标普500'}</span>
                                <span style={{color:p.color,fontWeight:700}}>{p.value>=0?"+":""}{p.value}%</span>
                              </div>
                            ))}
                          </div>
                        ):null}/>
                        <Area type="monotone" dataKey="ndx" name="纳指100" stroke={C.accent} strokeWidth={1.5} fill="url(#ndx-grad)" dot={false} activeDot={{r:3,fill:C.accent}} connectNulls/>
                        <Area type="monotone" dataKey="spx" name="标普500" stroke={C.orange} strokeWidth={1.5} fill="url(#spx-grad)" dot={false} activeDot={{r:3,fill:C.orange}} connectNulls/>
                        <Legend wrapperStyle={{fontSize:10,paddingTop:4}}/>
                      </AreaChart>
                    </ResponsiveContainer>
                  );
                }}
              </DeferredChart>
              </div>
            ) : (
              <div style={{flex:1,minHeight:130,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:C.textDim}}>数据加载中…</div>
            )}
          </div>

          {/* 右：AI解读（左边框分隔） */}
          <div style={{borderLeft: isMobile?'none':`1px solid ${C.borderLight}`, paddingLeft: isMobile?0:24, paddingTop: isMobile?12:0}}>
            <MarketAISummary aiInsight={aiInsight} aiLoading={aiLoading} ndx={ndx} spx={spx}/>
          </div>
        </div>
      </Card>
    </div>
  );
}

function MarketSentimentRow({sentiment, isMobile}) {
  const vix = sentiment?.vix;
  const fg  = sentiment?.fear_greed;
  const pe  = sentiment?.pe;
  const vixValue = Number.isFinite(vix?.value) ? vix.value : null;
  const vixCurrent = vix?.status === 'fresh';
  const vixColor = vixValue==null || !vixCurrent ? C.textDim : vixValue>=40 ? C.red : vixValue>=30 ? "#ff6b35" : vixValue>=20 ? C.orange : C.green;
  const vixLabel = vixValue==null ? '--' : !vixCurrent ? '历史参考' : vixValue>=40 ? '极度恐慌' : vixValue>=30 ? '高度恐慌' : vixValue>=20 ? '市场警惕' : vixValue>=12 ? '相对平静' : '极度平静';
  const vixChg = Number.isFinite(vix?.change_pct) ? vix.change_pct : null;
  const vixSub = vixValue!=null ? `${vix.source||'来源待确认'} · ${vixChg!=null?(vixChg>=0?'+':'')+vixChg+'% · ':''}${vix.as_of||'日期未知'}` : '当前数据不可用';
  const fgScore = Number.isFinite(fg?.score) ? fg.score : null;
  const fgColor = fgScore==null ? C.textDim : fgScore<=25 ? C.red : fgScore<=45 ? C.orange : fgScore<=55 ? C.textMuted : fgScore<=75 ? C.green : "#1a9e4a";
  const fgLabelMap = {'extreme fear':'极度恐慌','fear':'恐慌','neutral':'中性','greed':'贪婪','extreme greed':'极度贪婪'};
  const fgLabel = fgScore!=null ? (fgLabelMap[(fg?.rating||'').toLowerCase()]||fg?.rating||'--') : '--';
  const fgSub = fg?.previous_close!=null ? `昨收 ${fg.previous_close} · 上周 ${fg.previous_1_week??'--'} · CNN` : '当前数据不可用';
  const peValue = Number.isFinite(pe?.pe) ? pe.pe : null;
  const pePct = Number.isFinite(pe?.percentile) ? pe.percentile : null;
  const peColor = pePct==null ? C.textDim : pePct>=85 ? C.red : pePct>=70 ? C.orange : pePct>=45 ? C.textMuted : C.green;
  const peLabel = pePct==null ? '分位不可用' : pePct>=85 ? '高估' : pePct>=70 ? '偏高' : pePct>=45 ? '合理' : '低估';
  const peSub = peValue!=null ? (pePct==null ? `Trailing PE · ${pe.as_of||'日期未知'}` : `约${pePct}%分位 · 年度样本1950–2025 · ${pe.as_of||'日期未知'}`) : '当前数据不可用';
  const nqPe = sentiment?.nasdaq_pe;
  const nqPeValue = Number.isFinite(nqPe?.pe) ? nqPe.pe : null;
  const nqPct = Number.isFinite(nqPe?.percentile) ? nqPe.percentile : null;
  const nqPeIsReference = nqPe?.data_status === 'reference' || nqPe?.data_status === 'stale';
  const nqPeColor = nqPeValue==null ? C.textDim : nqPct==null ? C.blue : nqPct>=85 ? C.red : nqPct>=70 ? C.orange : nqPct>=45 ? C.textMuted : C.green;
  const nqPeLabel = nqPeValue==null ? '--' : nqPct==null ? (nqPeIsReference ? '历史披露参考' : '官方组合口径') : nqPct>=85 ? '高估' : nqPct>=70 ? '偏高' : nqPct>=45 ? '合理' : '低估';
  const nqPeSub = nqPeValue!=null
    ? `Invesco 官方披露 · ${nqPe.as_of||'日期未知'}${nqPct==null?' · 暂无同口径分位':''}`
    : '等待官方组合数据';
  return (
    <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"repeat(4,1fr)",gap:isMobile?10:16,marginBottom:isMobile?20:28}}>
      <SentimentCard title="VIX 恐慌指数" value={vixValue??'--'} label={vixLabel} color={vixColor} barPct={vixValue!=null?Math.min(vixValue/60*100,100):null} sub={vixSub} index={0}/>
      <SentimentCard title="CNN 恐慌贪婪指数" value={fgScore!=null?fgScore:'--'} label={fgLabel} color={fgColor} barPct={fgScore!=null?fgScore:null} sub={fgSub} index={1}/>
      <SentimentCard title="标普500 Trailing PE" value={peValue!=null?`${peValue}x`:'--'} label={peLabel} color={peColor} barPct={pePct} sub={peSub} index={2}/>
      <SentimentCard title="QQQ 组合 TTM PE" value={nqPeValue!=null?`${nqPeValue}x`:'--'} label={nqPeLabel} color={nqPeColor} barPct={nqPct} sub={nqPeSub} index={3}/>
    </div>
  );
}

// ─── 历史PE参考数据（静态） ────────────────────────────────────────────────────
// 标普500
// 标普500（恢复时长 = 从最高点下跌后重回该最高点所用时间）
const PE_HIST_REFS_SP = [
  {period:"2000年 科网泡沫顶部",  pe:"~44x", note:"互联网泡沫极值",    next1y:"-9%",  maxDD:"-49%", ddColor:C.red,      recovery:"约7年"},   // 2000-03峰→2007-05回
  {period:"2007年 金融危机前夕",  pe:"~25x", note:"次贷危机爆发前",    next1y:"-37%", maxDD:"-56%", ddColor:C.red,      recovery:"约5年"},   // 2007-10峰→2013-03回
  {period:"2018年底 加息冲击",    pe:"~22x", note:"美联储激进加息",    next1y:"+22%", maxDD:"-20%", ddColor:"#ff6b35",  recovery:"约7个月"}, // 2018-09峰→2019-04回
  {period:"2021年末 流动性退潮",  pe:"~28x", note:"通胀+缩表预期",    next1y:"-19%", maxDD:"-27%", ddColor:C.red,      recovery:"约2年"},   // 2022-01峰→2024-01回
  {period:"当前 (2026)",          pe:null,   note:"AI热潮+高利率环境", next1y:"?",    maxDD:"?",    ddColor:C.textDim,  recovery:"?", isCurrent:true},
];
// 纳指100（恢复时长 = 从最高点下跌后重回该最高点所用时间）
const PE_HIST_REFS_NQ = [
  {period:"2000年 科网泡沫顶部",  pe:"~102x", note:"互联网极端泡沫",   next1y:"-36%", maxDD:"-83%", ddColor:C.red,      recovery:"约15年"},  // 2000-03峰→2015-10回
  {period:"2007年 金融危机前夕",  pe:"~24x",  note:"次贷危机蔓延",     next1y:"-40%", maxDD:"-54%", ddColor:C.red,      recovery:"约3年半"}, // 2007-10峰→2011-03回
  {period:"2018年底 加息冲击",    pe:"~23x",  note:"美联储激进加息",   next1y:"+30%", maxDD:"-24%", ddColor:"#ff6b35",  recovery:"约6个月"}, // 2018-10峰→2019-04回
  {period:"2021年末 流动性退潮",  pe:"~38x",  note:"通胀+缩表预期",   next1y:"-33%", maxDD:"-35%", ddColor:C.red,      recovery:"约20个月"},// 2021-11峰→2023-07回
  {period:"当前 (2026)",          pe:null,    note:"AI热潮+高利率环境", next1y:"?",    maxDD:"?",    ddColor:C.textDim,  recovery:"?", isCurrent:true},
];

// ─── 标普500 + 纳指100 历史PE走势图 ──────────────────────────────────────────
const PE_RANGES = ["5Y","10Y","全部"];

function PEChartTooltip({active, payload, label}) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:10,
      padding:"10px 14px",fontSize:12,boxShadow:"0 4px 20px rgba(0,0,0,0.1)",minWidth:140}}>
      <div style={{color:C.textDim,marginBottom:6}}>{label}</div>
      {payload.map(item=>(
        <div key={item.dataKey} style={{display:"flex",justifyContent:"space-between",gap:16,marginBottom:3}}>
          <span style={{color:item.color,fontWeight:600}}>{item.name}</span>
          <span style={{fontWeight:800,color:item.color}}>{item.value}x</span>
        </div>
      ))}
    </div>
  );
}

function PEHistoryChart({peHistory, currentPE, currentNQPE, isMobile}) {
  const [range, setRange] = useState("10Y");

  // 合并两条数据为 recharts 格式 {date, sp500, nasdaq}
  const merged = useMemo(() => {
    const sp500Data=peHistory?.sp500||[];
    const nasdaqData=peHistory?.nasdaq100||[];
    const map = {};
    sp500Data.forEach(d  => { map[d.date] = {date:d.date, sp500:d.pe}; });
    nasdaqData.forEach(d => {
      if (map[d.date]) map[d.date].nasdaq = d.pe;
      else map[d.date] = {date:d.date, nasdaq:d.pe};
    });
    return Object.values(map).sort((a,b)=>a.date<b.date?-1:1);
  }, [peHistory]);

  // 按时间范围过滤
  const filtered = useMemo(() => {
    if (!merged.length) return [];
    const now = new Date();
    const yr  = now.getFullYear();
    const mo  = String(now.getMonth()+1).padStart(2,"0");
    const cutoff = range==="5Y"  ? `${yr-5}-${mo}`
                 : range==="10Y" ? `${yr-10}-${mo}`
                 : "1990-01";
    const raw = merged.filter(d=>d.date>=cutoff);
    // 全部视图：按季度聚合（月均值→季代表点），避免点过密
    if (range==="全部" && raw.length>120) {
      const qMap = {};
      raw.forEach(d=>{
        const [y,m] = d.date.split("-").map(Number);
        const key = `${y}-Q${Math.ceil(m/3)}`;
        if (!qMap[key]) qMap[key] = {date:d.date, sp500s:[], nasdaqs:[]};
        if (d.sp500  != null) qMap[key].sp500s.push(d.sp500);
        if (d.nasdaq != null) qMap[key].nasdaqs.push(d.nasdaq);
      });
      return Object.values(qMap).map(q=>({
        date:    q.date,
        sp500:   q.sp500s.length  ? +(q.sp500s.reduce((a,b)=>a+b,0)/q.sp500s.length).toFixed(1)   : null,
        nasdaq:  q.nasdaqs.length ? +(q.nasdaqs.reduce((a,b)=>a+b,0)/q.nasdaqs.length).toFixed(1) : null,
      })).sort((a,b)=>a.date<b.date?-1:1);
    }
    return raw;
  }, [merged, range]);

  // X 轴刻度：仅保留整年首月，步长按范围控制
  const xTicks = useMemo(() => {
    const step = range==="5Y"?1 : range==="10Y"?2 : 5;
    const seen = new Set();
    const ticks = [];
    filtered.forEach(d=>{
      const yr = parseInt(d.date.slice(0,4));
      if (yr%step===0 && !seen.has(yr)) { seen.add(yr); ticks.push(d.date); }
    });
    return ticks;
  }, [filtered, range]);

  const hasData = filtered.length > 0;

  return (
    <Card style={{padding:isMobile?"20px 18px":"24px 28px", marginBottom:isMobile?20:28}}>
      {/* Header */}
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:4,flexWrap:"wrap"}}>
        <div style={{fontSize:14,fontWeight:700,color:C.text}}>标普500 vs 纳指100 · PE历史参考</div>
        <div style={{fontSize:11,color:C.textDim,flexShrink:0}}>观测值与年度插值混合 · 不用于精确分位</div>
        {/* 时间范围切换 */}
        <div style={{marginLeft:"auto",display:"flex",gap:4}}>
          {PE_RANGES.map(r=>(
            <button key={r} onClick={()=>setRange(r)} style={{
              padding:"3px 12px",borderRadius:20,fontSize:12,fontWeight:600,cursor:"pointer",
              border:`1px solid ${range===r?C.accent:C.border}`,
              background:range===r?C.accent:"transparent",
              color:range===r?"#fff":C.textDim,
              transition:"all 0.18s"
            }}>{r}</button>
          ))}
        </div>
      </div>
      {/* 图例 + 当前值 */}
      <div style={{display:"flex",alignItems:"center",gap:16,marginBottom:14,flexWrap:"wrap"}}>
        <div style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:C.textMuted}}>
          <div style={{width:16,height:3,borderRadius:2,background:C.accent}}/> 标普500
          {currentPE&&<span style={{fontWeight:700,color:currentPE>=30?C.red:"#ff6b35",marginLeft:4}}>当前{currentPE}x</span>}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:C.textMuted}}>
          <div style={{width:16,height:3,borderRadius:2,background:C.purple}}/> 纳指100
          {currentNQPE&&<span style={{fontWeight:700,color:currentNQPE>=30?C.red:"#ff6b35",marginLeft:4}}>当前{currentNQPE}x</span>}
        </div>
        <div style={{fontSize:11,color:C.textDim,marginLeft:"auto"}}>
          {range==="全部"?"季度聚合":"月度参考序列"}
        </div>
      </div>
      {hasData ? (
        <DeferredChart height={isMobile?200:260}>
          {chartComponents => {
            const { ResponsiveContainer, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, Line } = chartComponents;
            return (
              <ResponsiveContainer width="100%" height={isMobile?200:260}>
                <LineChart data={filtered} margin={{top:8,right:16,left:0,bottom:0}}>
                  <defs>
                    <linearGradient id="spGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%"  stopColor={C.accent} stopOpacity={0.15}/>
                      <stop offset="100%" stopColor={C.accent} stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                  <XAxis dataKey="date" ticks={xTicks}
                    tick={{fill:C.textDim,fontSize:10}} axisLine={false} tickLine={false}
                    tickFormatter={v=>v.slice(0,4)} interval={0}/>
                  <YAxis tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false}
                    tickFormatter={v=>`${v}x`} domain={[0,"auto"]} width={36}/>
                  <Tooltip content={<PEChartTooltip/>}/>
                  {/* 关键参考线 */}
                  <ReferenceLine y={25} stroke={C.green}  strokeDasharray="4 3" strokeWidth={1}
                    label={{value:"25x",fill:C.green, fontSize:10,position:"insideTopLeft"}}/>
                  <ReferenceLine y={30} stroke={C.orange} strokeDasharray="4 3" strokeWidth={1}
                    label={{value:"30x",fill:C.orange,fontSize:10,position:"insideTopLeft"}}/>
                  <ReferenceLine y={40} stroke={C.red}    strokeDasharray="4 3" strokeWidth={1}
                    label={{value:"40x",fill:C.red,   fontSize:10,position:"insideTopLeft"}}/>
                  {/* 数据线 */}
                  <Line type="monotone" dataKey="sp500"  name="标普500"
                    stroke={C.accent}  strokeWidth={1.8} dot={false}
                    activeDot={{r:4,fill:C.accent}}  connectNulls/>
                  <Line type="monotone" dataKey="nasdaq" name="纳指100"
                    stroke={C.purple}  strokeWidth={1.8} dot={false}
                    activeDot={{r:4,fill:C.purple}}  connectNulls/>
                </LineChart>
              </ResponsiveContainer>
            );
          }}
        </DeferredChart>
      ) : (
        <div style={{height:200,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:14}}>
          历史参考数据不可用
        </div>
      )}
      <div style={{marginTop:10,fontSize:11,color:C.textDim}}>
        标普数据优先采用 Multpl 月度观测值，不足部分为年度值插值；纳指序列为 QQQ/年度参考估算。当前值与历史序列并非完全同口径，因此不据此计算纳指分位。
      </div>
    </Card>
  );
}

// ─── 历史PE高位回调参考卡片 ───────────────────────────────────────────────────
function PEHistoryReference({pe, nqPe, isMobile}) {
  const [tab, setTab] = useState("sp500");
  const isSP   = tab === "sp500";
  const refs   = isSP ? PE_HIST_REFS_SP : PE_HIST_REFS_NQ;
  const curPE  = isSP ? pe : nqPe;
  const thPE   = isSP ? "标普PE" : "纳指PE";
  const accent = isSP ? C.accent : C.purple;

  return (
    <Card style={{padding:isMobile?"20px 18px":"24px 28px", marginBottom:isMobile?20:28}}>
      {/* Header + Tab */}
      <div style={{display:"flex", alignItems:"center", gap:12, marginBottom:6, flexWrap:"wrap"}}>
        <div style={{fontSize:14, fontWeight:700, color:C.text}}>历史PE高位 → 后续表现</div>
        <div style={{fontSize:11, color:C.textDim, background:C.borderLight, padding:"2px 10px", borderRadius:20, flexShrink:0}}>仅供参考</div>
        <div style={{marginLeft:"auto", display:"flex", gap:4}}>
          {[["sp500","标普500"],["nasdaq","纳指100"]].map(([key,label])=>(
            <button key={key} onClick={()=>setTab(key)} style={{
              padding:"3px 12px", borderRadius:20, fontSize:12, fontWeight:600, cursor:"pointer",
              border:`1px solid ${tab===key?(isSP?C.accent:C.purple):C.border}`,
              background:tab===key?(isSP?C.accent:C.purple):"transparent",
              color:tab===key?"#fff":C.textDim, transition:"all 0.18s"
            }}>{label}</button>
          ))}
        </div>
      </div>
      <div style={{fontSize:12, color:C.textDim, marginBottom:18}}>
        {isSP?"标普500":"纳指100"} PE处于高位后，历史上的实际表现
      </div>
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%", borderCollapse:"collapse", fontSize:13}}>
          <thead>
            <tr style={{borderBottom:`2px solid ${C.border}`}}>
              {["时期", thPE, "背景", "后续1年", "最大回调", "恢复时长"].map(h=>(
                <th key={h} style={{padding:"8px 12px", textAlign:"left", fontSize:11, color:C.textDim, fontWeight:600, letterSpacing:0.5, whiteSpace:"nowrap"}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {refs.map((row,i)=>(
              <tr key={i} style={{borderBottom:`1px solid ${C.borderLight}`, background:row.isCurrent?accent+"0a":"transparent"}}>
                <td style={{padding:"11px 12px", fontWeight:row.isCurrent?700:400, color:row.isCurrent?accent:C.text, whiteSpace:"nowrap"}}>{row.period}</td>
                <td style={{padding:"11px 12px", fontWeight:800, color:row.isCurrent?(curPE?.pe>=30?C.red:C.orange):i<2?C.red:"#ff6b35", whiteSpace:"nowrap"}}>
                  {row.isCurrent ? (curPE ? `${curPE.pe}x` : "--") : row.pe}
                </td>
                <td style={{padding:"11px 12px", color:C.textMuted, whiteSpace:"nowrap"}}>{row.note}</td>
                <td style={{padding:"11px 12px", fontWeight:700, color:row.next1y==="?"?C.textDim:row.next1y.startsWith("-")?C.red:C.green, whiteSpace:"nowrap"}}>{row.next1y}</td>
                <td style={{padding:"11px 12px", fontWeight:800, color:row.ddColor, whiteSpace:"nowrap"}}>{row.maxDD}</td>
                <td style={{padding:"11px 12px", fontWeight:600, color:row.recovery==="?"?C.textDim:C.textMuted, whiteSpace:"nowrap"}}>{row.recovery}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{marginTop:14, fontSize:11, color:C.textDim, display:"flex", alignItems:"flex-start", gap:6}}>
        <span style={{color:C.orange, flexShrink:0}}>⚠</span>
        历史案例为手工参考快照，并非可复算的连续时间序列；不用于当前分位或投资决策。
      </div>
    </Card>
  );
}

// ─── 综合市场温度卡片 ─────────────────────────────────────────────────────────
function MarketTemperature({sentiment, isMobile}) {
  const pe   = sentiment?.pe;
  const nqPe = sentiment?.nasdaq_pe;
  const fg   = sentiment?.fear_greed;
  const vix  = sentiment?.vix;

  // 风险得分：正=风险高，负=恐慌/机会
  // 标普PE / 纳指PE 各 -1~+2，取平均作为 peAvg（-1~+2）
  // 恐慌贪婪 -2~+2，VIX -2~+1，合计范围约 -5~+5
  const spPct = Number.isFinite(pe?.percentile) ? pe.percentile : null;
  const nqPct = Number.isFinite(nqPe?.percentile) ? nqPe.percentile : null;
  const fearGreed = Number.isFinite(fg?.score) ? fg.score : null;
  const vixValue = vix?.status === 'fresh' && Number.isFinite(vix?.value) ? vix.value : null;
  const spScore  = spPct==null ? null : spPct>=85?2   : spPct>=70?1   : spPct>=45?0 : -1;
  const nqScore  = nqPct==null ? null : nqPct>=85?2 : nqPct>=70?1 : nqPct>=45?0 : -1;
  const fgScore  = fearGreed==null ? null : fearGreed>=75?2 : fearGreed>=55?1 : fearGreed>=45?0 : fearGreed>=25?-1 : -2;
  const vixScore = vixValue==null ? null : vixValue>=40?-2 : vixValue>=30?-1 : vixValue>=12?0 : 1;

  // 估值口径必须完整才能计算综合信号，避免用单一 PE 冒充“四因子”。
  const peAvg = spScore!==null && nqScore!==null ? (spScore+nqScore)/2 : null;

  const hasData = peAvg!==null && fgScore!==null && vixScore!==null;
  const total   = hasData ? Math.round(peAvg+fgScore+vixScore) : null;

  const signal = total===null ? null
    : total>=4 ? {label:"极度危险",   sub:"两大指数PE极端高估 + 情绪极度贪婪，历史上接近阶段顶部", color:C.red}
    : total>=2 ? {label:"偏高风险",   sub:"估值偏贵、情绪乐观，建议谨慎加仓",                    color:"#ff6b35"}
    : total>=0 ? {label:"中性偏谨慎", sub:"信号混合，维持正常仓位，注意止损",                    color:C.orange}
    : total>=-2? {label:"中性",       sub:"估值合理或恐慌情绪偏高，可正常操作",                  color:C.textMuted}
    :            {label:"潜在机会区", sub:"多项指标显示市场恐慌，历史上往往是左侧机会",            color:C.green};

  const barPct = total!==null ? Math.round((total+5)/10*100) : null;

  const scoreColor = s => s===null?C.textDim:s>=2?C.red:s>=1?"#ff6b35":s===0?C.textMuted:C.green;

  const indicators = [
    {name:"标普500 PE", score:spScore,
     desc:spScore===null?"--":spScore>=2?"极度高估":spScore>=1?"偏高":"合理/低估",
     detail:Number.isFinite(pe?.pe)?(spScore===null?`${pe.pe}x · 分位不可用`:`${spPct}%分位 · ${pe.pe}x`):""},
    {name:"纳指100 PE", score:nqScore,
     desc:nqScore===null?"--":nqScore>=2?"极度高估":nqScore>=1?"偏高":"合理/低估",
     detail:Number.isFinite(nqPe?.pe)?(nqScore===null?`QQQ代理 ${nqPe.pe}x · 分位不可用`:`${nqPct}%分位 · ${nqPe.pe}x`):""},
    {name:"恐慌贪婪",   score:fgScore,
     desc:fgScore===null?"--":fgScore>=2?"极度贪婪":fgScore>=1?"贪婪":fgScore<=(-1)?"恐慌":"中性",
     detail:fearGreed!=null?`${fearGreed}分`:""},
    {name:"VIX 波动",   score:vixScore,
     desc:vixScore===null?"--":vixScore<=(-2)?"极度恐慌":vixScore<=(-1)?"高度恐慌":vixScore>=1?"过度平静":"正常",
     detail:vixValue!=null?`${vixValue}`:""},
  ];

  return (
    <Card style={{
      padding:isMobile?"20px 18px":"24px 28px",
      marginBottom:isMobile?20:28,
      display:"flex", flexDirection:"column",
    }}>
      {/* 标题行 */}
      <div style={{display:"flex", alignItems:"center", gap:12, marginBottom:20, flexWrap:"wrap"}}>
        <div style={{fontSize:14, fontWeight:700, color:C.text}}>综合市场温度</div>
        <div style={{fontSize:11, color:C.textDim}}>仅在标普/纳指同口径分位、恐慌贪婪与 VIX 全部可用时计算</div>
      </div>

      {/* 上：信号标题居中 + 温度条 */}
      <div style={{textAlign:"center", marginBottom:20}}>
        {signal ? (
          <>
            <div style={{fontSize:30, fontWeight:800, color:signal.color, letterSpacing:-0.5, marginBottom:4}}>
              {signal.label}
            </div>
            <div style={{fontSize:12, color:C.textMuted, marginBottom:16, lineHeight:1.5}}>
              {signal.sub}
            </div>
            <div style={{height:8, background:C.borderLight, borderRadius:4, overflow:"visible", position:"relative", marginBottom:6}}>
              <div style={{position:"absolute", left:0, top:0, height:"100%", borderRadius:4,
                width:`${barPct??0}%`,
                background:"linear-gradient(90deg,#1a9e4a,#c4570a 50%,#d93025)",
                transition:"width 0.8s ease"}}/>
              {barPct!=null&&<div style={{position:"absolute", top:-2, height:12, width:4, borderRadius:2,
                background:signal.color, left:`calc(${barPct}% - 2px)`,
                transition:"left 0.8s ease", boxShadow:`0 0 8px ${signal.color}`}}/>}
            </div>
            <div style={{display:"flex", justifyContent:"space-between", fontSize:10, color:C.textDim}}>
              <span>机会区</span><span>中性</span><span>危险区</span>
            </div>
          </>
        ) : (
          <div style={{color:C.textDim, fontSize:14}}>估值口径不完整，暂不生成综合信号</div>
        )}
      </div>

      {/* 下：四因子 2列网格，flex:1 撑满剩余高度 */}
      <div style={{
        flex:1,
        display:"grid",
        gridTemplateColumns:isMobile?"1fr":"1fr 1fr",
        gridTemplateRows:"1fr 1fr",
        gap:8,
      }}>
        {indicators.map(ind=>(
          <div key={ind.name} style={{
            display:"flex", alignItems:"center", justifyContent:"space-between",
            padding:"10px 14px", background:C.bgAlt, borderRadius:10,
          }}>
            <div style={{fontSize:13, color:C.textMuted, fontWeight:500, flexShrink:0}}>{ind.name}</div>
            <div style={{display:"flex", alignItems:"center", gap:6}}>
              {ind.detail&&<span style={{fontSize:11, color:C.textDim}}>{ind.detail}</span>}
              <span style={{fontSize:13, fontWeight:700, color:scoreColor(ind.score)}}>{ind.desc}</span>
              <div style={{width:8, height:8, borderRadius:"50%", background:scoreColor(ind.score), flexShrink:0}}/>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Mini bar for table ───────────────────────────────────────────────────────
function MiniBar({value, max, color}) {
  const pct = Math.min(Math.abs(value)/max*100,100);
  return (
    <div style={{display:"flex",alignItems:"center",gap:5,justifyContent:"flex-end"}}>
      <div style={{width:48,height:4,borderRadius:2,background:C.borderLight,overflow:"hidden",flexShrink:0}}>
        <div style={{width:`${pct}%`,height:"100%",background:color,borderRadius:2,transition:"width 0.6s ease"}}/>
      </div>
      <span style={{color,fontWeight:700,minWidth:52,textAlign:"right"}}>{value>0?"+":""}{value}%</span>
    </div>
  );
}

// ─── Badges ───────────────────────────────────────────────────────────────────
const StatusBadge = ({status,dailyLimit}) => {
  const normalized = normalizeSubscriptionStatus(status,dailyLimit);
  const canonical = status==="limited" ? "limited"
    : normalized.isLimited ? "limited"
    : normalized.status;
  const styles = {
    open:{color:C.green,bg:C.greenBg,label:"开放申购"},
    limited:{color:C.orange,bg:C.orangeBg,label:"限额申购"},
    suspended:{color:C.red,bg:C.redBg,label:"暂停申购"},
    unknown:{color:C.textDim,bg:C.borderLight,label:"待确认"},
  };
  const item=styles[canonical]||styles.unknown;
  return (
    <span style={{display:"inline-flex",alignItems:"center",gap:4,padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600,background:item.bg,color:item.color,border:`1px solid ${item.color}22`}}>
      <span style={{width:5,height:5,borderRadius:"50%",background:item.color,animation:canonical==="open"?"statusPulse 2s infinite":"none"}}/>
      {item.label}
    </span>
  );
};

function PremiumBadge({value, status, alignment, row}) {
  const model=row?etfPremiumView(row,{warningAt:1,dangerAt:3}):premiumDisplayModel(value,{warningAt:1,dangerAt:3,status,alignment});
  if(model.alignment==="misaligned") return <span title={model.dateNote} style={{color:C.textDim}}>日期错位</span>;
  if(!model.available || (row && !referenceReading(row).available)){
    return <span style={{display:"inline-flex",padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600,background:C.borderLight,color:C.textDim}}>{model.label==="待确认"?"待确认":"暂不可用"}</span>;
  }
  const danger = model.canAlert && model.severity==="danger";
  const mid=model.canAlert && model.severity==="warning";
  const discount=model.kind==="discount";
  const muted=model.severity==="misaligned"||model.severity==="stale"||model.severity==="unavailable";
  const color = danger?C.red:mid?C.orange:discount?C.cyan:muted?C.textDim:C.green;
  const bg    = danger?C.redBg:mid?C.orangeBg:discount?`${C.cyan}14`:muted?C.borderLight:C.greenBg;
  const label = danger?"极高":mid?"注意":discount?"折价":model.kind==="par"?"平价":muted?model.label:"正常";
  return (
    <span data-etf-reading={row && premiumQuality(row) ? 'valid' : undefined} title={model.dateNote||undefined} style={{display:"inline-flex",alignItems:"center",gap:4,padding:"3px 10px",borderRadius:20,fontSize:12,fontWeight:700,background:bg,color,border:`1px solid ${color}30`,animation:danger?"premiumAlert 1.8s ease infinite":"none"}}>
      {formatPercent(model.value,{digits:2,showPlus:model.value>0})} <span style={{fontSize:10,opacity:0.8}}>{label}</span>
    </span>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
function SectionHeader({title,subtitle,count,color=C.accent,timestamp,sortable}) {
  return (
    <div style={{marginBottom:24}}>
      <div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap",minWidth:0}}>
        <div style={{width:3,height:20,borderRadius:2,background:`linear-gradient(180deg,${color},${color}60)`,flexShrink:0}}/>
        <h2 style={{fontSize:20,fontWeight:800,color:C.text,margin:0,letterSpacing:-0.4,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{title}</h2>
        {count!=null&&<span style={{background:color+"18",color,padding:"2px 10px",borderRadius:20,fontSize:12,fontWeight:700,flexShrink:0}}>{count}只</span>}
        {timestamp&&<span style={{fontSize:11,color:C.textDim,flexShrink:0}}>行情更新：{timestamp}</span>}
      </div>
      {(subtitle||sortable)&&(
        <p style={{fontSize:13,color:C.textDim,margin:"7px 0 0 15px",display:"flex",alignItems:"center",gap:8}}>
          {subtitle}
          {sortable&&<span style={{color:C.textDim}}>· 如何排序：点击列标题，再次点击切换升序／降序</span>}
        </p>
      )}
    </div>
  );
}

function DataStatusBanner({dataset,label="数据"}){
  if(!dataset||![DATASET_STATE.ERROR,DATASET_STATE.EMPTY].includes(dataset.status)) return null;
  const tone=dataset.status===DATASET_STATE.ERROR?{bg:C.redBg,color:C.red,border:`${C.red}30`}
    :{bg:C.borderLight,color:C.textMuted,border:C.border};
  const text=dataset.status===DATASET_STATE.ERROR?`${label}暂时无法加载`:`${label}暂无可用数据`;
  return <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"10px 13px",margin:"0 0 16px",borderRadius:10,background:tone.bg,color:tone.color,border:`1px solid ${tone.border}`,fontSize:12}}>
    <span>{text}</span>
  </div>;
}

// ─── ColTip ───────────────────────────────────────────────────────────────────
function ColTip({tip,label}) {
  const [pos,setPos] = useState(null);
  const ref = useRef(null);
  useEffect(()=>{
    if(!pos) return;
    const handler=(e)=>{ if(ref.current&&!ref.current.contains(e.target)) setPos(null); };
    document.addEventListener("mousedown",handler);
    return()=>document.removeEventListener("mousedown",handler);
  },[pos]);
  const show = !!pos;
  const toggle = e => {
    e.stopPropagation();
    if(pos){setPos(null);return;}
    const r = ref.current.getBoundingClientRect();
    setPos({top: r.bottom+6, left: r.left});
  };
  return (
    <span ref={ref} style={{position:"relative",display:"inline-flex"}}
      onClick={toggle}>
      {label
        ? <span style={{fontSize:10,color:show?C.accent:C.textDim,fontWeight:600,cursor:"pointer",letterSpacing:0.3,transition:"color 0.15s",textTransform:"none",borderBottom:`1px dashed ${show?C.accent:C.textDim}`}}>{label}</span>
        : <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:14,height:14,borderRadius:"50%",background:show?C.accent:C.borderLight,color:show?"#fff":C.textDim,fontSize:9,fontWeight:700,cursor:"pointer",flexShrink:0,transition:"background 0.15s"}}>?</span>
      }
      {pos&&<div style={{position:"fixed",top:pos.top,left:pos.left,background:"#1a1a2e",color:"#e8e8f0",fontSize:12,lineHeight:1.6,padding:"8px 12px",borderRadius:8,whiteSpace:"normal",width:200,zIndex:9999,boxShadow:"0 4px 20px rgba(0,0,0,0.25)",pointerEvents:"none"}}>
        {tip}
      </div>}
    </span>
  );
}

function EtfPremiumReading({ row }) {
  const view = etfPremiumView(row, { warningAt: 1, dangerAt: 3 });
  const reading=referenceReading(row);
  const value = reading.available ? formatPercent(view.value, { digits: 2, showPlus: true }) : '—';
  const tone = !reading.available ? undefined : view.kind === 'premium' ? 'caution' : view.kind === 'discount' ? 'positive' : undefined;
  const referenceLabel = view.source === 'iopv' ? 'IOPV' : '净值';
  return <MarketTableReading validEtf={reading.available} value={value} label={reading.label} tone={tone} dates={[[ '价格', view.quoteAsOf ], [ referenceLabel, view.referenceAsOf ]]}/>;
}

// ─── Data Table ───────────────────────────────────────────────────────────────
function DataTable({columns,data,sortKey,sortDir,onSort}) {
  const widths={_act:90,code:70,name:148,code_c:76,fee_rate:68,scale:70,max_drawdown_1y:88,rolling_1y:88,day_change:82,market_change_pct:82,track_error:68,daily_limit:78,subscription_status:88,tracking_index:132,premium:106,turnover_cny_100m:88,nav:84,_estimate:116};
  const compactLabels={fee_rate:'费率',rolling_1y:'1年收益',max_drawdown_1y:'1年回撤',day_change:'日涨跌',market_change_pct:'场内涨跌',track_error:'误差',daily_limit:'额度',subscription_status:'状态',nav:'净值',_estimate:'估算',turnover_cny_100m:'成交(亿)'};
  const tableWidth=columns.reduce((n,col)=>n+(widths[col.key]||100),0);
  return (
    <div className="wt-data-table" role="region" aria-label="基金数据，可横向滚动" tabIndex={0} style={{'--pm-table-width':`${tableWidth}px`,overflowX:"auto",borderRadius:14,border:`1px solid ${C.border}`,background:C.card,boxShadow:"0 2px 16px rgba(0,0,0,0.06)"}}>
      <table style={{width:"100%",minWidth:'calc(var(--pm-table-width) * var(--wt-etf-table-scale, 1))',borderCollapse:"collapse",fontSize:13}}><colgroup>{columns.map(col=><col key={col.key} style={{width:`calc(${widths[col.key]||100}px * var(--wt-etf-table-scale, 1))`}}/>)}</colgroup>
        <thead>
          <tr>
            {columns.map((col)=>(
              <th key={col.key} data-column={col.key} aria-label={col.label} title={col.label} tabIndex={col.sortable!==false?0:undefined} aria-sort={sortKey===col.key?(sortDir==="asc"?"ascending":"descending"):undefined} onKeyDown={e=>{if(col.sortable!==false&&(e.key==="Enter"||e.key===" ")){e.preventDefault();onSort?.(col.key,e);}}} onClick={e=>col.sortable!==false&&onSort?.(col.key,e)}
                style={{padding:"10px 10px",textAlign:col.align||"left",color:sortKey===col.key?C.accent:C.textDim,fontWeight:600,fontSize:11,letterSpacing:0.6,textTransform:"uppercase",whiteSpace:"nowrap",borderBottom:`1px solid ${C.border}`,background:"#fafafa",cursor:col.sortable!==false?"pointer":"default",userSelect:"none",position:"sticky",top:0,zIndex:1,transition:"color 0.15s"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:4}}>
                  {compactLabels[col.key]||col.label}
                  {col.tip&&<ColTip tip={col.tip}/>}
                  {col.sortable!==false&&(sortKey===col.key?<span style={{marginLeft:2}}>{sortDir==="asc"?"↑":"↓"}</span>:<span style={{marginLeft:2,opacity:0.25}}>↕</span>)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row,i)=>(
            <TableRow key={row.code} row={row} columns={columns} i={i}/>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TableRow({row,columns,i}) {
  const [h,hProps] = useHover();
  return (
    <tr {...hProps} className="table-row" style={{
      background:h?"#f0f5ff":i%2===0?"#ffffff":"#f9fbfe",
      transition:"background 0.15s",
      borderLeft:h?`3px solid ${C.accent}`:"3px solid transparent",
    }}>
      {columns.map(col=>(
        <td key={col.key} data-column={col.key} title={col.key==="name"?row.name:undefined} style={{padding:"10px 10px",whiteSpace:"nowrap",borderBottom:`1px solid ${C.border}30`,textAlign:col.align||"left",color:C.text}}>
          {col.render?col.render(row[col.key],row):row[col.key]}
        </td>
      ))}
    </tr>
  );
}

// ─── Tip Box ──────────────────────────────────────────────────────────────────
// ─── Search Bar ───────────────────────────────────────────────────────────────
function SearchBar({value, onChange, onCompositionEnd, color=C.accent}) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{marginBottom:16,position:"relative"}}>
      <div style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",pointerEvents:"none",color:focused?color:C.textDim,transition:"color 0.2s"}}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
      </div>
      <input
        value={value}
        onChange={e=>onChange(e.target.value,e)}
        onCompositionEnd={onCompositionEnd}
        onFocus={()=>setFocused(true)}
        onBlur={()=>setFocused(false)}
        placeholder="搜索基金名称或代码..."
        style={{
          width:"100%", boxSizing:"border-box",
          padding:"10px 40px 10px 40px",
          fontSize:14, color:C.text,
          background:C.surface,
          border:`1.5px solid ${focused?color:C.border}`,
          borderRadius:10, outline:"none",
          boxShadow: focused?`0 0 0 3px ${color}12`:"none",
          transition:"border-color 0.2s, box-shadow 0.2s",
        }}
      />
      {value&&(
        <button onClick={()=>onChange("")}
          style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:C.textDim,padding:2,display:"flex",alignItems:"center"}}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      )}
    </div>
  );
}

function EmptyResult({query}) {
  return (
    <div style={{textAlign:"center",padding:"48px 0",color:C.textDim}}>
      <div style={{fontSize:32,marginBottom:12}}>🔍</div>
      <div style={{fontSize:15,fontWeight:600,color:C.textMuted,marginBottom:6}}>未找到匹配结果</div>
      <div style={{fontSize:13}}>没有找到包含「{query}」的基金，请尝试其他关键词</div>
    </div>
  );
}


// ─── A/C 类说明框 ─────────────────────────────────────────────────────────────
function AcInfoBox() {
  const [open,setOpen]=useState(false);
  return (
    <div className="pm-ac-info" style={{marginTop:12,borderRadius:12,border:`1px solid ${C.borderLight}`,overflow:"hidden",fontSize:13}}>
      <div onClick={()=>setOpen(o=>!o)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 16px",cursor:"pointer",background:C.cardBg,userSelect:"none"}}>
        <span style={{color:C.textMuted,fontWeight:600}}>💡 A类 vs C类 — 如何选择？</span>
        <span style={{color:C.textDim,fontSize:11,transition:"transform 0.2s",display:"inline-block",transform:open?"rotate(180deg)":"rotate(0deg)"}}>▼</span>
      </div>
      {open&&(
        <div style={{padding:"14px 20px",background:C.bg,lineHeight:2,color:C.textMuted}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead>
              <tr style={{borderBottom:`1px solid ${C.borderLight}`}}>
                <th style={{textAlign:"left",padding:"4px 8px",color:C.textDim,fontWeight:600}}>对比项</th>
                <th style={{textAlign:"center",padding:"4px 8px",color:C.accent,fontWeight:600}}>A 类</th>
                <th style={{textAlign:"center",padding:"4px 8px",color:C.cyan,fontWeight:600}}>C 类</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["申购费","有（0.1%~1.5%，持有越长越低）","无"],
                ["销售服务费","无","年化 0.2%~0.4%（每日计提）"],
                ["赎回费","短期持有有赎回费","短期持有有赎回费"],
                ["适合持有期","＞1 年（长期省费）","≤1 年（免申购费更灵活）"],
                ["临界点","通常约 1~2 年后 A 类总费更低","不频繁赎回时可选 C 类"],
              ].map(([k,a,c],i)=>(
                <tr key={i} style={{borderBottom:`1px solid ${C.borderLight}22`,background:i%2===0?"transparent":C.cardBg+"66"}}>
                  <td style={{padding:"5px 8px",color:C.textDim,fontWeight:500}}>{k}</td>
                  <td style={{padding:"5px 8px",textAlign:"center",color:C.text}}>{a}</td>
                  <td style={{padding:"5px 8px",textAlign:"center",color:C.text}}>{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{marginTop:10,fontSize:11,color:C.textDim}}>
            同一基金 A/C 类底层持仓完全相同，仅收费结构不同。
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Custom Tooltip ───────────────────────────────────────────────────────────
function ChartTooltip({active,payload,label,unit="%"}) {
  if(!active||!payload?.length) return null;
  return (
    <div style={{background:"rgba(255,255,255,0.96)",border:`1px solid ${C.border}`,borderRadius:12,padding:"10px 14px",fontSize:12,boxShadow:"0 8px 24px rgba(0,0,0,0.12)"}}>
      <div style={{color:C.textDim,marginBottom:6,fontWeight:600}}>{label}</div>
      {payload.map((p,i)=>(
        <div key={i} style={{display:"flex",alignItems:"center",gap:8,marginBottom:2}}>
          <span style={{width:8,height:8,borderRadius:2,background:p.color,display:"inline-block"}}/>
          <span style={{color:C.textMuted}}>{p.name}</span>
          <span style={{fontWeight:700,color:C.text,marginLeft:"auto",paddingLeft:12}}>{p.value>0?"+":""}{p.value}{unit}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Disclaimer Modal ─────────────────────────────────────────────────────────
// ─── Daily Briefing Modal ─────────────────────────────────────────────────────
function TelegramGroupChatModal({onClose,automatic=false}) {
  const closeRef = useRef(onClose);
  useEffect(()=>{closeRef.current=onClose;},[onClose]);
  useEffect(() => {
    let requested = false;
    const show = () => {
      if (requested || !window.WiseCommunityPopup) return;
      requested = true;
      if (automatic) {
        if (!window.WiseCommunityPopup.openAutomatic()) closeRef.current();
      } else window.dispatchEvent(new Event("wise-community:request"));
    };
    const closed = () => closeRef.current();
    window.addEventListener("wise-community:ready", show);
    window.addEventListener("wise-community:closed", closed);
    const timer = window.setTimeout(show, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("wise-community:ready", show);
      window.removeEventListener("wise-community:closed", closed);
      window.dispatchEvent(new Event("wise-community:close"));
    };
  }, [automatic]);
  return null;
}
function GroupChatModal(props) { return <TelegramGroupChatModal {...props}/>; }

function GalaxyCard({compact=false}) {
  const [showWx, setShowWx] = useState(false);
  const fees = [
    {label:"ETF / LOF",  value:"万0.5，1毛起",  highlight:true,  note:"免五"},
    {label:"股票",        value:"万0.86，5元起",  highlight:false, note:"50万↑万0.8"},
    {label:"可转债",      value:"万0.5",          highlight:false, note:"沪0.1元/深0.2元起"},
    {label:"北交所",      value:"万2",            highlight:false, note:""},
    {label:"港股通",      value:"万0.8",          highlight:false, note:"不免五"},
    {label:"国债逆回购",  value:"1折",            highlight:false, note:"500万以上0.1折"},
    {label:"LOF申购/赎回",value:"1折 / 5折",      highlight:false, note:""},
  ];
  return (
    <>
    {compact?<Card style={{padding:"22px 24px"}}><div className="er-broker-resource"><h3>场内 ETF · 证券账户资料</h3><p>开户前分别核对账户资格、产品权限与费用表。</p><ul><li>ETF / LOF：佣金比例与单笔最低收费</li><li>股票与其他品种：分别确认交易及代收费用</li><li>转账、托管、账户管理与适用优惠条件</li><li>跨境 ETF：核对价格、参考净值与交易规则</li><li>具体费率以实际签署的账户方案为准</li></ul><button className="pm-button" onClick={()=>setShowWx(true)}>查看联系信息 →</button></div></Card>:<Card style={{padding:"22px 24px",border:`1.5px solid #e8400020`,position:"relative",overflow:"hidden"}}>
      {/* 编辑推荐 badge */}
      <div style={{position:"absolute",top:0,right:0,background:"linear-gradient(135deg,#e84000,#ff6a00)",color:"#fff",fontSize:10,fontWeight:700,padding:"4px 12px",borderBottomLeftRadius:10,letterSpacing:0.5}}>
        编辑推荐
      </div>

      {/* 头部 */}
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
        <div style={{width:36,height:36,borderRadius:10,background:"#e8400015",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>🏦</div>
        <div>
          <div style={{fontSize:14,fontWeight:700,color:C.text}}>场内ETF · A股账户</div>
          <div style={{fontSize:11,color:C.textDim}}>人民币买入 · 无需外汇额度 · 银河证券</div>
        </div>
      </div>

      {/* 永久免五 横幅 */}
      <div style={{background:"linear-gradient(135deg,#e8400012,#ff6a0008)",border:"1.5px solid #e8400030",borderRadius:12,padding:"12px 16px",marginBottom:14,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
        <div>
          <div style={{fontSize:20,fontWeight:900,color:"#e84000",letterSpacing:-0.5}}>永久免五</div>
          <div style={{fontSize:11,color:C.textMuted,marginTop:2}}>入金 1.5 万放 2 个月，ETF 永久免五</div>
        </div>
        <button onClick={()=>setShowWx(true)}
          style={{flexShrink:0,padding:"9px 18px",borderRadius:20,border:"none",background:"linear-gradient(135deg,#e84000,#ff6a00)",color:"#fff",fontSize:13,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap",boxShadow:"0 4px 12px #e8400040"}}>
          立即领取 →
        </button>
      </div>

      {/* 费率表 */}
      <div style={{display:"flex",flexDirection:"column",gap:0,marginBottom:14,borderRadius:10,overflow:"hidden",border:`1px solid ${C.border}`}}>
        {fees.map((f,i)=>(
          <div key={f.label} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"7px 12px",background:f.highlight?"#e8400008":i%2===0?C.bg:C.bgAlt,borderBottom:i<fees.length-1?`1px solid ${C.border}30`:"none"}}>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              {f.highlight&&<span style={{fontSize:9,fontWeight:700,color:"#e84000",background:"#e8400015",padding:"1px 5px",borderRadius:4}}>免五</span>}
              <span style={{fontSize:12,color:f.highlight?C.text:C.textMuted,fontWeight:f.highlight?700:400}}>{f.label}</span>
            </div>
            <div style={{textAlign:"right"}}>
              <span style={{fontSize:12,fontWeight:700,color:f.highlight?"#e84000":C.text}}>{f.value}</span>
              {f.note&&<span style={{fontSize:10,color:C.textDim,marginLeft:4}}>({f.note})</span>}
            </div>
          </div>
        ))}
      </div>

      <div style={{padding:"9px 12px",borderRadius:10,background:C.accent+"10",border:`1px solid ${C.accent}25`,fontSize:11,color:C.textDim}}>
        ⚠️ 建议关注溢价率，本站「场内 ETF」页面可核对价格日与净值日
      </div>
    </Card>}

    {/* 微信弹窗：用 portal 挂到 body，避免父级 transform 影响 fixed 定位 */}
    {showWx && createPortal(
      <div onClick={()=>setShowWx(false)}
        style={{position:"fixed",inset:0,zIndex:9999,background:"rgba(0,0,0,0.55)",backdropFilter:"blur(8px)",WebkitBackdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
        <div onClick={e=>e.stopPropagation()}
          style={{background:"#fff",borderRadius:20,padding:"20px 20px 16px",maxWidth:280,width:"100%",boxShadow:"0 24px 80px rgba(0,0,0,0.25)",display:"flex",flexDirection:"column",alignItems:"center",gap:8,animation:"fadeInUp 0.25s ease both"}}>
          <div style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <div style={{fontSize:14,fontWeight:800,color:"#1d1d1f"}}>添加微信，获取开户支持</div>
            <button onClick={()=>setShowWx(false)}
              style={{background:"none",border:"none",fontSize:18,color:"#999",cursor:"pointer",lineHeight:1,padding:0}}>✕</button>
          </div>
          <div style={{fontSize:11,color:"#6e6e73",textAlign:"center",lineHeight:1.5}}>
            扫码添加，发送「银河证券」获取专属费率
          </div>
          <div style={{borderRadius:12,overflow:"hidden",border:"1px solid #e5e5ea",width:240,flexShrink:0}}>
            <img src="/WX.jpg" alt="微信二维码"
              style={{width:"100%",height:"auto",display:"block"}}
              onError={e=>{e.currentTarget.parentElement.style.display="none";}}/>
          </div>
          <div style={{fontSize:11,color:"#aaa",textAlign:"center"}}>长按或扫码识别</div>
        </div>
      </div>,
      document.body
    )}
    </>
  );
}

function DisclaimerModal({onClose}) {
  return (
    <div role="dialog" aria-modal="true" aria-label="投资风险声明" data-state="open" style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,0.45)",backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
      <div style={{background:"#fff",borderRadius:20,padding:"36px 32px",maxWidth:460,width:"100%",boxShadow:"0 24px 80px rgba(0,0,0,0.22)",animation:"fadeInUp 0.35s ease both"}}>
        <div style={{fontSize:28,marginBottom:14,textAlign:"center"}}>⚠️</div>
        <h3 style={{fontSize:19,fontWeight:800,color:"#1d1d1f",margin:"0 0 12px",letterSpacing:-0.4,textAlign:"center"}}>投资风险声明</h3>
        <p style={{fontSize:14,color:"#6e6e73",lineHeight:1.9,margin:"0 0 24px"}}>
          本平台所展示的数据、分析及内容仅供<strong style={{color:"#1d1d1f"}}>信息参考</strong>，
          <strong style={{color:"#d93025"}}>不构成任何投资建议</strong>。投资有风险，入市须谨慎。
          QDII 基金及场内 ETF 涉及汇率风险、额度限制等因素，请在充分了解产品特征和风险后，
          结合个人风险承受能力，做出<strong style={{color:"#1d1d1f"}}>独立投资决策</strong>。
        </p>
        <button onClick={onClose}
          style={{width:"100%",padding:"13px 0",borderRadius:10,border:"none",background:"linear-gradient(135deg,#0071e3,#005bbf)",color:"#fff",fontSize:15,fontWeight:700,cursor:"pointer",letterSpacing:0.2}}>
          我已了解，继续浏览
        </button>
      </div>
    </div>
  );
}

// ─── Skeleton Table ────────────────────────────────────────────────────────────
function SkeletonTable({rows=7,cols=7}) {
  const widths=[0.5,2.5,0.7,0.7,1,0.7,0.7];
  return (
    <div style={{borderRadius:14,border:"1px solid #e0e0e5",background:"#fff",overflow:"hidden",boxShadow:"0 2px 16px rgba(0,0,0,0.06)"}}>
      <div style={{height:44,background:"#fafafa",borderBottom:"1px solid #e0e0e5",display:"flex",alignItems:"center",gap:16,padding:"0 16px"}}>
        {Array.from({length:cols}).map((_,j)=>(
          <div key={j} style={{height:10,borderRadius:4,background:"#ebebf0",flex:widths[j]||1,animation:"skeletonPulse 1.4s ease infinite",animationDelay:`${j*0.06}s`}}/>
        ))}
      </div>
      {Array.from({length:rows}).map((_,i)=>(
        <div key={i} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 10px",borderBottom:i<rows-1?"1px solid #e0e0e530":"",background:i%2?"#fafafa":"#fff"}}>
          {Array.from({length:cols}).map((_,j)=>(
            <div key={j} style={{height:12,borderRadius:4,background:"#f0f0f5",flex:widths[j]||1,animation:"skeletonPulse 1.4s ease infinite",animationDelay:`${i*0.04+j*0.06}s`}}/>
          ))}
        </div>
      ))}
    </div>
  );
}

// ─── Status Filter Bar ────────────────────────────────────────────────────────
function QualityFilterBar({value, onChange, color}) {
  const opts=[{id:"fee",label:"费率≤0.8%"},{id:"track",label:"跟踪误差≤2%"},{id:"scale",label:"规模≥10亿"}];
  const selected=new Set(value||[]);
  return (
    <div className="pm-quality-filters" style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap"}}>
      {opts.map(o=>{
        const active=selected.has(o.id);
        return (
          <button key={o.id} type="button" onClick={()=>onChange(o.id)}
            style={{padding:"5px 14px",borderRadius:20,border:`1.5px solid ${active?color:"#e0e0e5"}`,background:active?color+"14":"none",color:active?color:"#6e6e73",fontSize:12,fontWeight:active?700:400,cursor:"pointer",transition:"all 0.18s",lineHeight:1.5}}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function StatusFilterBar({value, onChange, color}) {
  const opts=[{id:"all",label:"全部"},{id:"open",label:"开放"},{id:"limited",label:"限额"},{id:"suspended",label:"暂停"},{id:"unknown",label:"待确认"}];
  return (
    <div className="pm-status-filters" style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap"}}>
      {opts.map(o=>(
        <button key={o.id} aria-pressed={value===o.id} onClick={()=>onChange(o.id)}
          style={{padding:"5px 14px",borderRadius:20,border:`1.5px solid ${value===o.id?color:"#e0e0e5"}`,background:value===o.id?color+"14":"none",color:value===o.id?color:"#6e6e73",fontSize:12,fontWeight:value===o.id?700:400,cursor:"pointer",transition:"all 0.18s",lineHeight:1.5}}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── Back To Top Button ───────────────────────────────────────────────────────
function BackToTop({visible, offset=32}) {
  return (
    <button onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}
      style={{position:"fixed",bottom:offset,right:32,width:40,height:40,borderRadius:"50%",
        border:"none",background:C.accent,color:"#fff",fontSize:18,cursor:"pointer",
        boxShadow:"0 4px 16px rgba(0,122,255,0.35)",zIndex:200,
        opacity:visible?1:0,pointerEvents:visible?"auto":"none",
        transition:"opacity 0.25s ease",display:"flex",alignItems:"center",justifyContent:"center"}}>
      ↑
    </button>
  );
}

// ─── FX Analysis Card ────────────────────────────────────────────────────────
// ─── 负收益年原因 ──────────────────────────────────────────────────────────────
const CRASH_REASONS = {
  1990: { title:"海湾战争 + 储贷危机",       tag:"经济衰退", color:"#e8a020",
    desc:"伊拉克入侵科威特引发海湾战争，油价急升推高通胀，美国陷入衰退。美国储贷协会危机持续冲击金融体系，联储被迫大幅加息。" },
  2000: { title:"科网泡沫破裂（第一年）",     tag:"泡沫崩溃", color:"#d93025",
    desc:"互联网泡沫从2000年3月纳指高点开始崩溃，大量.com公司估值严重虚高。纳指跌近37%，科技股受创远重于大盘。" },
  2001: { title:"9·11恐袭 + 科网泡沫持续",   tag:"黑天鹅", color:"#d93025",
    desc:"9月11日恐袭震惊全球，纽交所停市4天。科网泡沫继续破裂，安然公司财务丑闻爆发，市场信心持续低迷。" },
  2002: { title:"科网泡沫尾声 + 会计丑闻",   tag:"连续熊市", color:"#d93025",
    desc:"安然、世通等巨型会计造假案接连曝光，《萨班斯-奥克斯利法案》应运而生。纳指三年累计跌幅超80%，为有史以来最惨熊市之一。" },
  2008: { title:"全球金融危机",               tag:"系统性危机", color:"#d93025",
    desc:"次贷危机引爆全球金融海啸。雷曼兄弟9月宣告破产，贝尔斯登被收购，AIG获政府紧急救助2000亿，全球信贷市场几近冻结。" },
  2018: { title:"美联储加息 + 中美贸易战",   tag:"政策收紧", color:"#e8a020",
    desc:"美联储全年4次加息，联邦基金利率升至2.5%。中美贸易摩擦升级互加关税，科技股四季度暴跌，纳指Q4单季跌逾17%。" },
  2022: { title:"史上最快加息周期 + 通胀危机", tag:"利率冲击", color:"#d93025",
    desc:"美国通胀触及40年高点（CPI 9.1%），美联储全年7次加息合计425bp，10年期美债从1.5%飙至4%+。高估值成长股和纳指科技股遭毁灭性重估。" },
};

// 自定义 Bar shape — 必须定义在组件外，避免每次渲染创建新引用
function NasdaqBar(props) {
  const { x, y, width, height, value } = props;
  const fill = value >= 0 ? C.accent : C.red;
  const h = Math.abs(height);
  const yPos = value >= 0 ? y : y + height;
  return <rect x={x} y={yPos} width={Math.max(width,1)} height={h} fill={fill} rx={2} opacity={0.85}/>;
}
function Sp500Bar(props) {
  const { x, y, width, height, value } = props;
  const fill = value >= 0 ? C.cyan : "#e8704a";
  const h = Math.abs(height);
  const yPos = value >= 0 ? y : y + height;
  return <rect x={x} y={yPos} width={Math.max(width,1)} height={h} fill={fill} rx={2} opacity={0.85}/>;
}

// ─── Index History Card ───────────────────────────────────────────────────────
function IndexHistoryCard() {
  const [mode, setMode] = useState("compare"); // "nasdaq" | "sp500" | "compare"
  const [selectedYear, setSelectedYear] = useState(null);

  // 构建年度数据数组
  const annualRows = useMemo(() => {
    const years = Object.keys(INDEX_ANNUAL.nasdaq).map(Number).sort((a,b)=>a-b);
    return years.map(y => ({
      year: String(y),
      nasdaq: INDEX_ANNUAL.nasdaq[y],
      sp500:  INDEX_ANNUAL.sp500[y],
    }));
  }, []);

  // 累计增长曲线（以100为起点，1989年末=100）
  const cumulativeRows = useMemo(() => {
    const years = Object.keys(INDEX_ANNUAL.nasdaq).map(Number).sort((a,b)=>a-b);
    return years.reduce((acc,y)=>{
      const nasdaq=+(acc.nasdaq*(1+INDEX_ANNUAL.nasdaq[y]/100)).toFixed(1);
      const sp500=+(acc.sp500*(1+INDEX_ANNUAL.sp500[y]/100)).toFixed(1);
      return {nasdaq,sp500,rows:[...acc.rows,{year:String(y),nasdaq,sp500}]};
    },{nasdaq:100,sp500:100,rows:[]}).rows;
  }, []);

  const cagrEntries = Object.entries(INDEX_CAGR.nasdaq).map(([label, nq], i) => ({
    label,
    nasdaq: nq,
    sp500: Object.values(INDEX_CAGR.sp500)[i],
  }));

  const handleBarClick = useCallback((data) => {
    if (!data?.payload) return;
    const yr = parseInt(data.payload.year);
    if (CRASH_REASONS[yr]) setSelectedYear(prev => prev === yr ? null : yr);
  }, []);

  const tabs = [{id:"compare",label:"对比"},{id:"nasdaq",label:"纳指100"},{id:"sp500",label:"标普500"}];

  return (
    <Reveal delay={0.06}>
      <Card style={{padding:"24px 26px",marginBottom:28}}>
        {/* Header */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20,flexWrap:"wrap",gap:12}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:4}}>纳指100 vs 标普500 · 历年回报（1990-2025）</div>
            <div style={{fontSize:12,color:C.textDim}}>纳指100价格口径 · 标普500总回报含股息 · 来源：Slickcharts</div>
          </div>
          <div style={{display:"flex",gap:6}}>
            {tabs.map(t=>(
              <button key={t.id} onClick={()=>setMode(t.id)}
                style={{padding:"5px 12px",borderRadius:8,border:`1.5px solid ${mode===t.id?C.accent:C.border}`,background:mode===t.id?C.accent+"12":"none",color:mode===t.id?C.accent:C.textMuted,fontSize:12,fontWeight:mode===t.id?700:400,cursor:"pointer",transition:"all 0.18s"}}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bar chart */}
        <DeferredChart height={300}>
          {chartComponents => {
            const { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Bar, Legend } = chartComponents;
            return (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={annualRows} barGap={2} barCategoryGap="18%" margin={{top:16,right:8,left:0,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                  <XAxis dataKey="year" tick={{fill:C.textDim,fontSize:10}} axisLine={false} tickLine={false}
                    tickFormatter={v=>v.slice(2)} interval={1}/>
                  <YAxis tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false} unit="%" domain={[-50,110]}/>
                  <ReferenceLine y={0} stroke={C.border} strokeWidth={1.5}/>
                  <Tooltip content={<ChartTooltip unit="%"/>} cursor={{fill:"rgba(0,0,0,0.04)",rx:3}}/>
                  {(mode==="compare"||mode==="nasdaq")&&
                    <Bar dataKey="nasdaq" name="纳指100" shape={<NasdaqBar/>} onClick={handleBarClick} style={{cursor:"pointer"}}/>}
                  {(mode==="compare"||mode==="sp500")&&
                    <Bar dataKey="sp500"  name="标普500" shape={<Sp500Bar/>} onClick={handleBarClick} style={{cursor:"pointer"}}/>}
                  {mode==="compare"&&<Legend wrapperStyle={{fontSize:11,paddingTop:10}}/>}
                </BarChart>
              </ResponsiveContainer>
            );
          }}
        </DeferredChart>

        {/* 点击负收益年显示原因面板 */}
        {selectedYear && CRASH_REASONS[selectedYear] && (()=>{
          const r = CRASH_REASONS[selectedYear];
          const nq = INDEX_ANNUAL.nasdaq[selectedYear];
          const sp = INDEX_ANNUAL.sp500[selectedYear];
          return (
            <div style={{margin:"16px 0 0",padding:"18px 22px",borderRadius:14,background:r.color+"0c",border:`1.5px solid ${r.color}30`,position:"relative",animation:"fadeSlideIn 0.22s ease"}}>
              <button onClick={()=>setSelectedYear(null)}
                style={{position:"absolute",top:12,right:14,background:"none",border:"none",fontSize:18,color:C.textDim,cursor:"pointer",lineHeight:1}}>×</button>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
                <span style={{fontSize:20,fontWeight:800,color:r.color}}>{selectedYear}</span>
                <span style={{padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:700,background:r.color+"18",color:r.color}}>{r.tag}</span>
                <span style={{fontSize:15,fontWeight:700,color:C.text}}>{r.title}</span>
              </div>
              <p style={{fontSize:13,color:C.textMuted,lineHeight:1.7,margin:"0 0 14px"}}>{r.desc}</p>
              <div style={{display:"flex",gap:20}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span style={{width:10,height:10,borderRadius:2,background:C.accent,display:"inline-block"}}/>
                  <span style={{fontSize:12,color:C.textDim}}>纳指100</span>
                  <span style={{fontSize:15,fontWeight:800,color:nq<0?C.red:C.green}}>{nq>0?"+":""}{nq}%</span>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span style={{width:10,height:10,borderRadius:2,background:C.cyan,display:"inline-block"}}/>
                  <span style={{fontSize:12,color:C.textDim}}>标普500</span>
                  <span style={{fontSize:15,fontWeight:800,color:sp<0?C.red:C.green}}>{sp>0?"+":""}{sp}%</span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* 提示文字：有负收益年时提示可点击 */}
        <div style={{textAlign:"center",marginTop:8,fontSize:11,color:C.textDim}}>
          点击红色柱（负收益年）查看原因
        </div>

        {/* 累计增长曲线 */}
        {(()=>{
          const NQ_COLOR = "#6366f1"; // 靛紫 — 纳指
          const SP_COLOR = "#10b981"; // 翠绿 — 标普
          const last = cumulativeRows[cumulativeRows.length-1];
          return (
            <div style={{marginTop:28,paddingTop:24,borderTop:`1px solid ${C.borderLight}`}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:16}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700,color:C.text,marginBottom:3}}>累计增长曲线（1990–2025）</div>
                  <div style={{fontSize:12,color:C.textDim}}>以100为起点 · 对数坐标轴 · 36年持有结果：
                    {(mode==="compare"||mode==="nasdaq")&&<span style={{color:NQ_COLOR,fontWeight:700}}> 纳指×{(last.nasdaq/100).toFixed(0)}</span>}
                    {mode==="compare"&&<span style={{color:C.textDim}}> vs</span>}
                    {(mode==="compare"||mode==="sp500")&&<span style={{color:SP_COLOR,fontWeight:700}}> 标普×{(last.sp500/100).toFixed(0)}</span>}
                  </div>
                </div>
                <div style={{display:"flex",gap:16,fontSize:12}}>
                  {(mode==="compare"||mode==="nasdaq")&&(
                    <span style={{display:"flex",alignItems:"center",gap:5}}>
                      <span style={{width:24,height:3,borderRadius:2,background:NQ_COLOR,display:"inline-block"}}/>
                      <span style={{color:C.textMuted}}>纳指100</span>
                    </span>
                  )}
                  {(mode==="compare"||mode==="sp500")&&(
                    <span style={{display:"flex",alignItems:"center",gap:5}}>
                      <span style={{width:24,height:3,borderRadius:2,background:SP_COLOR,display:"inline-block"}}/>
                      <span style={{color:C.textMuted}}>标普500</span>
                    </span>
                  )}
                </div>
              </div>
              <DeferredChart height={280}>
                {chartComponents => {
                  const { ResponsiveContainer, AreaChart, CartesianGrid, XAxis, YAxis, Tooltip, Area } = chartComponents;
                  return (
                    <ResponsiveContainer width="100%" height={280}>
                      <AreaChart data={cumulativeRows} margin={{top:8,right:8,left:0,bottom:0}}>
                        <defs>
                          <linearGradient id="cumulNQ" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%"  stopColor={NQ_COLOR} stopOpacity={0.22}/>
                            <stop offset="100%" stopColor={NQ_COLOR} stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="cumulSP" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%"  stopColor={SP_COLOR} stopOpacity={0.18}/>
                            <stop offset="100%" stopColor={SP_COLOR} stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                        <XAxis dataKey="year" tick={{fill:C.textDim,fontSize:10}} axisLine={false} tickLine={false}
                          tickFormatter={v=>v.slice(2)} interval={3}/>
                        <YAxis scale="log" domain={["auto","auto"]} allowDataOverflow
                          tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false}
                          tickFormatter={v=>v>=1000?`${(v/1000).toFixed(0)}k`:String(v)}
                          ticks={[100,200,500,1000,2000,5000,10000]}/>
                        <Tooltip content={({active,payload,label})=>{
                          if(!active||!payload?.length) return null;
                          return (
                            <div style={{background:"rgba(255,255,255,0.97)",border:`1px solid ${C.border}`,borderRadius:12,padding:"10px 14px",fontSize:12,boxShadow:"0 8px 24px rgba(0,0,0,0.12)"}}>
                              <div style={{color:C.textDim,marginBottom:6,fontWeight:600}}>{label}年</div>
                              {payload.map((p,i)=>(
                                <div key={i} style={{display:"flex",alignItems:"center",gap:8,marginBottom:3}}>
                                  <span style={{width:8,height:8,borderRadius:"50%",background:p.color,display:"inline-block"}}/>
                                  <span style={{color:C.textMuted}}>{p.name}</span>
                                  <span style={{fontWeight:700,color:p.color,marginLeft:"auto",paddingLeft:12}}>
                                    {p.value?.toLocaleString()}
                                    <span style={{fontSize:10,color:C.textDim,fontWeight:400}}> ×{(p.value/100).toFixed(1)}</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        }}/>
                        {(mode==="compare"||mode==="nasdaq")&&
                          <Area type="monotone" dataKey="nasdaq" name="纳指100" stroke={NQ_COLOR} fill="url(#cumulNQ)" strokeWidth={2.5} dot={false}/>}
                        {(mode==="compare"||mode==="sp500")&&
                          <Area type="monotone" dataKey="sp500"  name="标普500" stroke={SP_COLOR} fill="url(#cumulSP)" strokeWidth={2.5} dot={false}/>}
                      </AreaChart>
                    </ResponsiveContainer>
                  );
                }}
              </DeferredChart>
            </div>
          );
        })()}

        {/* CAGR cards */}
        <div style={{display:"flex",gap:12,marginTop:20,flexWrap:"wrap"}}>
          {cagrEntries.map(({label,nasdaq,sp500},i)=>{
            const colors=[C.accent,C.green,"#e8a020",C.purple];
            const col=colors[i];
            const periods=["36年 (1990-2025)","15年 (2011-2025)","10年 (2016-2025)","5年 (2021-2025)"];
            return (
              <div key={label} style={{flex:1,minWidth:140,borderRadius:14,border:`1px solid ${col}22`,background:col+"08",padding:"16px 18px"}}>
                <div style={{fontSize:11,color:C.textDim,marginBottom:8,whiteSpace:"nowrap"}}>{periods[i]}</div>
                {(mode==="compare"||mode==="nasdaq")&&(
                  <div style={{marginBottom:mode==="compare"?6:0}}>
                    {mode==="compare"&&<div style={{fontSize:10,color:C.textDim,marginBottom:2}}>纳指100</div>}
                    <div style={{fontSize:24,fontWeight:800,color:col,letterSpacing:-0.5}}>{nasdaq}%</div>
                    <div style={{fontSize:10,color:C.textDim,marginTop:2}}>年化复合收益</div>
                  </div>
                )}
                {(mode==="compare"||mode==="sp500")&&(
                  <div style={{marginTop:mode==="compare"?4:0}}>
                    {mode==="compare"&&<div style={{fontSize:10,color:C.textDim,marginBottom:2}}>标普500</div>}
                    <div style={{fontSize:mode==="compare"?16:24,fontWeight:mode==="compare"?600:800,color:mode==="compare"?C.textMuted:col,letterSpacing:-0.5}}>{sp500}%</div>
                    {mode==="sp500"&&<div style={{fontSize:10,color:C.textDim,marginTop:2}}>年化复合收益</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </Reveal>
  );
}

function FXAnalysisCard() {
  const [strategy,setStrategy]=useState("nasdaq");
  const [rawData,setRawData]=useState(null);
  const [apiLoading,setApiLoading]=useState(true);

  useEffect(()=>{
    (async()=>{
      try{
        const r=await fetch(`${API_BASE}/fx-index-history`);
        if(r.ok){const d=await r.json();if(d.data?.length>10)setRawData(d.data);}
      }catch{/* 后端不可用时使用年度参考数据 */}
      setApiLoading(false);
    })();
  },[]);

  // Monthly cumulative returns computed from raw close prices
  const monthlyData=useMemo(()=>{
    if(!rawData||rawData.length<2) return null;
    const key=strategy==="nasdaq"?"ndx_close":"spx_close";
    let usdV=1,cnyV=1;
    const result=[];
    for(let i=1;i<rawData.length;i++){
      const prev=rawData[i-1],curr=rawData[i];
      if(!prev[key]||!curr[key]||!prev.usdcny||!curr.usdcny) continue;
      const indexReturn=curr[key]/prev[key]-1;
      const fxFactor=curr.usdcny/prev.usdcny;
      usdV*=(1+indexReturn);
      cnyV*=(1+indexReturn)*fxFactor;
      result.push({month:curr.month,usd:+(usdV*100).toFixed(1),cny:+(cnyV*100).toFixed(1),fx:+curr.usdcny.toFixed(4)});
    }
    return result.length>0?result:null;
  },[rawData,strategy]);

  // Annual fallback when backend unavailable
  const annualData=useMemo(()=>{
    if(monthlyData) return null;
    const ret=INDEX_ANNUAL[strategy];
    let usdV=1,cnyV=1;
    return Object.entries(FX_ANNUAL).map(([y,[startFX,endFX]])=>{
      const yr=parseInt(y);
      usdV*=(1+(ret[yr]||0)/100);
      cnyV*=(1+(ret[yr]||0)/100)*(endFX/startFX);
      return {month:y,usd:+(usdV*100).toFixed(1),cny:+(cnyV*100).toFixed(1),fx:+endFX.toFixed(4)};
    });
  },[strategy,monthlyData]);

  const data=useMemo(()=>monthlyData||annualData||[],[monthlyData,annualData]);
  const isMonthly=!!monthlyData;
  const last=data[data.length-1]||{usd:100,cny:100,fx:7.3};
  const usdGain=+(last.usd-100).toFixed(1);
  const cnyGain=+(last.cny-100).toFixed(1);
  const fxContrib=+(cnyGain-usdGain).toFixed(1);
  const color1=strategy==="nasdaq"?C.accent:C.cyan;

  // Only show tick labels for January of each year (monthly mode)
  const yearTicks=useMemo(()=>{
    if(!isMonthly) return undefined;
    return data.filter(d=>d.month?.slice(5,7)==="01").map(d=>d.month);
  },[data,isMonthly]);

  return (
    <Reveal delay={0.12}>
      <Card style={{padding:"24px 26px",marginBottom:36}}>
        {/* Header */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20,flexWrap:"wrap",gap:12}}>
          <div>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
              <div style={{fontSize:15,fontWeight:700,color:C.text}}>汇率影响剥离分析</div>
              <span style={{padding:"2px 8px",borderRadius:10,background:C.orangeBg,color:C.orange,fontSize:11,fontWeight:600}}>USD/CNY</span>
              {isMonthly&&<span style={{padding:"2px 8px",borderRadius:10,background:C.accentBg,color:C.accent,fontSize:11,fontWeight:600}}>月度粒度</span>}
              {!isMonthly&&!apiLoading&&<span style={{padding:"2px 8px",borderRadius:10,background:C.bg,color:C.textDim,fontSize:11}}>年度数据（后端离线）</span>}
            </div>
            <div style={{fontSize:12,color:C.textDim}}>人民币持有者 vs 美元持有者 · 2015年起累计，以100为基准 · 间距即为汇率净贡献</div>
          </div>
          <div style={{display:"flex",gap:8}}>
            {[{id:"nasdaq",label:"纳指100",color:C.accent},{id:"sp500",label:"标普500",color:C.cyan}].map(s=>(
              <button key={s.id} onClick={()=>setStrategy(s.id)}
                style={{padding:"5px 12px",borderRadius:8,border:`1.5px solid ${strategy===s.id?s.color:C.border}`,background:strategy===s.id?s.color+"12":"none",color:strategy===s.id?s.color:C.textMuted,fontSize:12,fontWeight:strategy===s.id?700:400,cursor:"pointer",transition:"all 0.18s"}}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary stats */}
        <div style={{display:"flex",gap:0,marginBottom:22,background:C.bg,borderRadius:14,overflow:"hidden",border:`1px solid ${C.border}`}}>
          {[
            {label:"美元累计涨幅",value:`+${usdGain}%`,sub:"纯美元口径",color:color1},
            {label:"人民币累计涨幅",value:`${cnyGain>=0?"+":""}${cnyGain}%`,sub:"含汇率折算",color:C.green},
            {label:"汇率累计贡献",value:`${fxContrib>0?"+":""}${fxContrib}%`,sub:fxContrib>0?"人民币贬值增厚收益":"人民币升值侵蚀收益",color:fxContrib>0?C.orange:C.red},
            {label:"当前 USD/CNY",value:last.fx,sub:isMonthly?"最新月度汇率":"年末汇率",color:C.textMuted},
          ].map((s,i)=>(
            <div key={s.label} style={{flex:1,padding:"16px 20px",borderRight:i<3?`1px solid ${C.border}`:"none",textAlign:"center"}}>
              <div style={{fontSize:11,color:C.textDim,marginBottom:6}}>{s.label}</div>
              <div style={{fontSize:22,fontWeight:800,color:s.color,letterSpacing:-0.5}}>{s.value}</div>
              <div style={{fontSize:11,color:C.textDim,marginTop:4}}>{s.sub}</div>
            </div>
          ))}
        </div>

        {/* Chart or loading */}
        {apiLoading&&!data.length?(
          <div style={{height:280,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:13}}>
            正在加载月度历史数据…
          </div>
        ):(
          <DeferredChart height={280}>
            {chartComponents => {
              const { ResponsiveContainer, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ReferenceLine, Area, Line } = chartComponents;
              return (
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={data} margin={{top:8,right:54,left:4,bottom:0}}>
                    <defs>
                      <linearGradient id="fxCnyGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor={C.green}  stopOpacity={0.18}/>
                        <stop offset="95%" stopColor={C.green}  stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="fxUsdGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor={color1}   stopOpacity={0.2}/>
                        <stop offset="95%" stopColor={color1}   stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                    <XAxis dataKey="month" tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false}
                      ticks={yearTicks}
                      tickFormatter={v=>isMonthly?v?.slice(0,4):v}/>
                    <YAxis yAxisId="ret" tick={{fill:C.textDim,fontSize:10}} axisLine={false} tickLine={false}
                      tickFormatter={v=>`${v}`} domain={["auto","auto"]} width={38}
                      label={{value:"基准=100",angle:-90,position:"insideLeft",fill:C.textDim,fontSize:10,dy:30}}/>
                    <YAxis yAxisId="fx" orientation="right" tick={{fill:C.orange,fontSize:10}} axisLine={false} tickLine={false}
                      domain={[5.8,7.8]} tickFormatter={v=>`¥${v.toFixed(1)}`} width={46}/>
                    <Tooltip
                      formatter={(v,name)=>{
                        if(name==="USD/CNY汇率") return [`¥${v}`,name];
                        return [`${v}（基准100）`,name];
                      }}
                      labelFormatter={v=>isMonthly?v:v+"年"}
                      contentStyle={{borderRadius:10,fontSize:12,border:`1px solid ${C.border}`,boxShadow:"0 4px 20px rgba(0,0,0,0.08)"}}/>
                    <Legend wrapperStyle={{fontSize:11,paddingTop:10}}/>
                    <ReferenceLine yAxisId="ret" y={100} stroke={C.border} strokeDasharray="3 3"/>
                    <Area yAxisId="ret" type="monotone" dataKey="cny" name="人民币口径" stroke={C.green} fill="url(#fxCnyGrad)" strokeWidth={2.5} dot={false}/>
                    <Area yAxisId="ret" type="monotone" dataKey="usd" name="美元口径" stroke={color1} fill="url(#fxUsdGrad)" strokeWidth={2} dot={false}/>
                    <Line yAxisId="fx" type="monotone" dataKey="fx" name="USD/CNY汇率" stroke={C.orange} strokeWidth={1.5} dot={false} strokeDasharray="5 3"/>
                  </ComposedChart>
                </ResponsiveContainer>
              );
            }}
          </DeferredChart>
        )}

        {/* Insight text */}
        <div style={{marginTop:16,display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          <div style={{padding:"12px 16px",borderRadius:10,background:C.accentBg,border:`1px solid ${C.accent}18`,fontSize:12,color:C.textMuted,lineHeight:1.8}}>
            <strong style={{color:C.accent}}>绿线 {">"} 蓝线：</strong>
            人民币贬值期（汇率↑），在国内持有QDII的你比纯美元持有者<strong style={{color:C.text}}>多赚</strong>了这段"缺口"——因为净值折算回人民币时会自然增厚。
          </div>
          <div style={{padding:"12px 16px",borderRadius:10,background:C.orangeBg,border:`1px solid ${C.orange}18`,fontSize:12,color:C.textMuted,lineHeight:1.8}}>
            <strong style={{color:C.orange}}>绿线 {"<"} 蓝线：</strong>
            人民币升值期（汇率↓），如2017、2020–2021年，CNY口径收益低于美元口径，汇率会<strong style={{color:C.text}}>侵蚀</strong>部分收益，需特别留意。
          </div>
        </div>
      </Card>
    </Reveal>
  );
}

// ─── Watchlist Empty State ────────────────────────────────────────────────────
function WatchlistEmpty({onGo}) {
  return (
    <div style={{textAlign:"center",padding:"80px 0",color:C.textDim}}>
      <div style={{fontSize:52,marginBottom:16,opacity:0.4}}>☆</div>
      <div style={{fontSize:17,fontWeight:600,color:C.textMuted,marginBottom:8}}>暂无自选基金</div>
      <div style={{fontSize:14,marginBottom:28}}>在各板块点击 ☆ 图标，将感兴趣的基金加入自选列表</div>
      <button onClick={onGo}
        style={{padding:"10px 28px",borderRadius:20,border:`1.5px solid ${C.accent}`,background:C.accent+"12",color:C.accent,fontSize:14,fontWeight:600,cursor:"pointer",transition:"all 0.2s"}}>
        去挑选基金 →
      </button>
    </div>
  );
}

// ─── Compare Bar (floating) ───────────────────────────────────────────────────
function CompareBar({list,onOpen,onRemove,onClear}) {
  if(list.length===0) return null;
  return (
    <div style={{position:"fixed",bottom:0,left:0,right:0,zIndex:150,background:"rgba(255,255,255,0.96)",backdropFilter:"blur(20px)",WebkitBackdropFilter:"blur(20px)",borderTop:`1px solid ${C.border}`,boxShadow:"0 -4px 24px rgba(0,0,0,0.09)",padding:"12px 40px",display:"flex",alignItems:"center",gap:12,flexWrap:"wrap",animation:"slideUp 0.3s ease both"}}>
      <span style={{fontSize:12,color:C.textDim,flexShrink:0,fontWeight:600}}>对比 {list.length}/4</span>
      <div style={{display:"flex",gap:8,flex:1,flexWrap:"wrap"}}>
        {list.map(f=>(
          <div key={f.code} style={{display:"flex",alignItems:"center",gap:6,padding:"4px 8px 4px 12px",borderRadius:20,background:C.accentBg,border:`1.5px solid ${C.accent}40`,fontSize:13}}>
            <span style={{fontFamily:"monospace",fontWeight:700,color:C.accent,fontSize:12}}>{f.code}</span>
            <span style={{fontSize:12,color:C.textMuted,maxWidth:100,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{f.name.replace(/\(.*\)/,"").slice(0,8)}</span>
            <button onClick={()=>onRemove(f.code)} style={{background:"none",border:"none",cursor:"pointer",color:C.textDim,padding:"0 2px",fontSize:14,lineHeight:1,display:"flex",alignItems:"center"}}>×</button>
          </div>
        ))}
      </div>
      <button onClick={onClear} style={{padding:"7px 14px",borderRadius:18,border:`1.5px solid ${C.border}`,background:"none",color:C.textMuted,fontSize:13,cursor:"pointer",flexShrink:0}}>清除</button>
      <button onClick={onOpen} disabled={list.length<2}
        style={{padding:"8px 22px",borderRadius:18,border:"none",background:list.length>=2?`linear-gradient(135deg,${C.accent},${C.accentDim})`:"#e0e0e5",color:list.length>=2?"#fff":C.textDim,fontSize:13,fontWeight:700,cursor:list.length>=2?"pointer":"default",flexShrink:0,transition:"all 0.2s"}}>
        开始对比 {list.length>=2?`(${list.length})`:""} →
      </button>
    </div>
  );
}

// ─── Compare Modal ────────────────────────────────────────────────────────────
// ─── Admin Page ───────────────────────────────────────────────────────────────

// ─── Admin Page ───────────────────────────────────────────────────────────────
export function AdminPage() {
  return (
    <div style={{minHeight:"100vh",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'SF Pro Display',-apple-system,sans-serif"}}>
      <div style={{width:"100%",maxWidth:520,padding:"0 24px"}}>
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{fontSize:36,marginBottom:12}}>⚙️</div>
          <h1 style={{fontSize:22,fontWeight:800,color:C.text,margin:"0 0 6px",letterSpacing:-0.5}}>WISE<span style={{color:C.accent}}>TICKS</span> 数据管理</h1>
          <p style={{color:C.textDim,fontSize:13,margin:0}}>数据刷新由服务端定时任务统一执行</p>
        </div>
        <Card style={{padding:28,marginBottom:20}}>
          <div style={{fontSize:13,color:C.textMuted,marginBottom:20,lineHeight:1.9}}>
            <div>· 更新场外基金净值、涨幅、申购状态</div>
            <div>· 更新场内 ETF 行情与溢价率</div>
            <div>· 管理任务需要服务端密钥，浏览器页面不能直接触发</div>
          </div>
          <button disabled
            style={{width:"100%",padding:"13px 0",borderRadius:10,border:"none",background:C.borderLight,color:C.textDim,fontSize:15,fontWeight:700,cursor:"not-allowed",letterSpacing:0.3}}>
            仅限服务端定时刷新
          </button>
        </Card>
        <div style={{background:C.accentBg,border:`1px solid ${C.accent}22`,borderRadius:12,padding:"12px 16px",fontSize:13,color:C.textMuted,lineHeight:1.7}}>
          如需立即刷新，请由运维人员在受保护的服务端 cron 入口执行。这样可避免把管理密钥暴露在前端。
        </div>
        <div style={{textAlign:"center",marginTop:20}}>
          <a href="/" style={{color:C.accent,fontSize:13,textDecoration:"none"}}>← 返回主站</a>
        </div>
      </div>
      <style>{`*{box-sizing:border-box}`}</style>
    </div>
  );
}

// ─── Guide Tab ────────────────────────────────────────────────────────────────
// 数据来源：stockanalysis.com · QQQ 截至 2026-04-16，VOO 截至 2026-03-31
const INVEST_METHODS = [
  {
    id:"qdii",
    label:"场外QDII",
    sublabel:"支付宝/天天基金",
    icon:"📱",
    color:"#ff9a00",
    ndx:{product:"纳指100场外联接基金",fee:"以基金最新公告为准",limit:"以当日申购状态为准",premium:"按基金净值申购",minBuy:"以销售平台为准"},
    spx:{product:"标普500场外联接基金",fee:"以基金最新公告为准",limit:"以当日申购状态为准",premium:"按基金净值申购",minBuy:"以销售平台为准"},
    pros:["可在常用基金销售平台操作","通常不需要股票账户","按公布净值确认份额"],
    cons:["申购额度可能动态调整","净值确认和到账存在时差","不同产品费率结构不同"],
    cta:{label:"查看场外基金页",url:null,tip:"请在上方基金表核对最新限额、状态与费率"},
  },
  {
    id:"exchange",
    label:"场内ETF",
    sublabel:"A股证券账户交易",
    icon:"🏦",
    color:"#3d82ff",
    ndx:{product:"纳指100场内ETF",fee:"以基金最新公告为准",limit:"交易时段内按市场成交",premium:"需关注实时溢折价",minBuy:"以券商交易规则为准"},
    spx:{product:"标普500场内ETF",fee:"以基金最新公告为准",limit:"交易时段内按市场成交",premium:"需关注实时溢折价",minBuy:"以券商交易规则为准"},
    pros:["人民币场内交易","交易时段内可按市场价格成交","可通过国内证券账户操作"],
    cons:["溢折价会随行情变化","成交价格可能偏离参考净值","需开通证券账户"],
    cta:{label:"查看场内ETF页",url:null,tip:"请在上方 ETF 表核对最新溢价率、规模与费率"},
  },
  {
    id:"us",
    label:"美股直购",
    sublabel:"QQQ / VOO",
    icon:"🚀",
    color:"#26c258",
    ndx:{product:"纳指100美国市场ETF",fee:"以发行人最新公告为准",limit:"按券商和市场规则交易",premium:"存在正常市场价差",minBuy:"以券商碎股规则为准"},
    spx:{product:"标普500美国市场ETF",fee:"以发行人最新公告为准",limit:"按券商和市场规则交易",premium:"存在正常市场价差",minBuy:"以券商碎股规则为准"},
    pros:["直接持有美国市场ETF","交易流动性通常较好","产品选择较多"],
    cons:["需开海外券商账户","需使用外汇额度（年5万美元）","需了解基本英文操作"],
    cta:{label:"开通复星证券",url:"https://www.fxiaoke.com",tip:"支持港股+美股，适合内地用户"},
  },
];

// 生成费率损耗数据：初始10000，毛收益10%，25年
function _buildFeeDragData(upfront, annualFee) {
  const gross = 0.10;
  const data = [];
  for (let y = 0; y <= 25; y++) {
    const val = Math.round(10000 * (1 - upfront) * Math.pow(1 + gross - annualFee, y));
    data.push(val);
  }
  return data;
}
// ── DCA 模拟：首投10万 + 每月5000，持续20年，假设毛收益10%/年
// 场外QDII：5%备付金不参与投资（监管要求流动性储备），年费0.60%
// 场内ETF ：每笔买入溢价1.5%即时损耗，年费0.72%
// QQQ     ：全额投入，年费0.20%
// VOO     ：全额投入，年费0.03%
const DCA_STRATEGIES = {
  nasdaq: [
    {name:"场外QDII", key:"qdii", investRatio:0.95, annualFee:0.006,  premiumPerBuy:0,     color:"#ff9a00",
     note:"5%备付金不投入 + 0.60%/年管理费"},
    {name:"场内ETF",  key:"etf",  investRatio:1.0,  annualFee:0.0072, premiumPerBuy:0.015, color:"#3d82ff",
     note:"每笔买入溢价1.5%损耗 + 0.72%/年管理费"},
    {name:"QQQ",      key:"qqq",  investRatio:1.0,  annualFee:0.002,  premiumPerBuy:0,     color:"#26c258",
     note:"全额投入 + 0.20%/年管理费"},
  ],
  sp500: [
    {name:"场外QDII", key:"qdii", investRatio:0.95, annualFee:0.007,  premiumPerBuy:0,     color:"#ff9a00",
     note:"5%备付金不投入 + 0.70%/年管理费"},
    {name:"场内ETF",  key:"etf",  investRatio:1.0,  annualFee:0.008,  premiumPerBuy:0.015, color:"#3d82ff",
     note:"每笔买入溢价1.5%损耗 + 0.80%/年管理费"},
    {name:"VOO",      key:"voo",  investRatio:1.0,  annualFee:0.0003, premiumPerBuy:0,     color:"#14c8b4",
     note:"全额投入 + 0.03%/年管理费"},
  ],
};

const LUMP_SUM        = 100000; // 首投10万
const MONTHLY         = 5000;   // 每月定投5000
const GROSS_RATE      = { nasdaq: 0.13, sp500: 0.10 }; // 纳指13%，标普10%
const DCA_YEARS       = 20;

// 逐月模拟DCA，返回每年末资产值（含第0年=初始投入后）
function simulateDCA(strategy, grossRate) {
  const monthlyGross = Math.pow(1 + grossRate, 1/12) - 1;
  const monthlyFee   = strategy.annualFee / 12;
  const net          = monthlyGross - monthlyFee;
  // 首投：备付金比例 + 溢价损耗
  let value = LUMP_SUM * strategy.investRatio * (1 - strategy.premiumPerBuy);
  const result = [{ yr: 0, val: Math.round(value) }];
  for (let m = 1; m <= DCA_YEARS * 12; m++) {
    const contrib = MONTHLY * strategy.investRatio * (1 - strategy.premiumPerBuy);
    value = value * (1 + net) + contrib;
    if (m % 12 === 0) result.push({ yr: m / 12, val: Math.round(value) });
  }
  return result;
}

// 预计算所有策略的年度数据，合并为图表rows
const DCA_CHART_DATA = (() => {
  const rows = Array.from({length: DCA_YEARS + 1}, (_, y) => ({
    year: y === 0 ? "首投" : `${y}年`,
  }));
  ["nasdaq","sp500"].forEach(idx => {
    DCA_STRATEGIES[idx].forEach(s => {
      const series = simulateDCA(s, GROSS_RATE[idx]);
      series.forEach(({yr, val}) => { rows[yr][`${idx}_${s.key}`] = val; });
    });
  });
  // 实际投入本金参考线
  rows.forEach((r, y) => {
    r.invested = Math.round(LUMP_SUM + MONTHLY * 12 * y);
  });
  return rows;
})();

// 总投入本金
const TOTAL_INVESTED = LUMP_SUM + MONTHLY * 12 * DCA_YEARS;

function FeeDragChart({index}) {
  const strategies = DCA_STRATEGIES[index];
  const title    = index === "nasdaq" ? "纳指100 · 定投20年资产对比" : "标普500 · 定投20年资产对比";
  const usLabel  = strategies[2].name;
  const fmtW     = v => `${(v / 10000).toFixed(1)}万`;

  const finalY   = DCA_YEARS;
  const best     = DCA_CHART_DATA[finalY][`${index}_${strategies[2].key}`];
  const worst    = DCA_CHART_DATA[finalY][`${index}_${strategies[0].key}`];
  const mid      = DCA_CHART_DATA[finalY][`${index}_${strategies[1].key}`];
  const diff     = best - worst;
  const diffPct  = Math.round(diff / worst * 100);

  return (
    <Card style={{padding:"22px 24px"}}>
      <div style={{fontSize:14,fontWeight:700,color:C.text,marginBottom:2}}>{title}</div>
      <div style={{fontSize:11,color:C.textDim,marginBottom:14}}>
        首投 10万 + 每月定投 5,000元 · 持续20年 · 假设毛收益 {index==="nasdaq"?"13%":"10%"}/年
      </div>

      {/* 20年末终值卡片 */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:16}}>
        {strategies.map(s => {
          const val = DCA_CHART_DATA[finalY][`${index}_${s.key}`];
          const isBest = s.key === strategies[2].key;
          return (
            <div key={s.key} style={{padding:"10px 12px",borderRadius:10,
              background: isBest ? s.color+"18" : s.color+"0c",
              border:`1px solid ${s.color}${isBest?"50":"25"}`}}>
              <div style={{fontSize:11,fontWeight:700,color:s.color,marginBottom:2}}>{s.name}</div>
              <div style={{fontSize:18,fontWeight:800,color:s.color,letterSpacing:-0.5}}>{fmtW(val)}</div>
              <div style={{fontSize:9,color:C.textDim,marginTop:2}}>20年后</div>
            </div>
          );
        })}
      </div>

      {/* 成本说明 */}
      <div style={{display:"flex",flexDirection:"column",gap:4,marginBottom:14}}>
        {strategies.map(s => (
          <div key={s.key} style={{display:"flex",alignItems:"center",gap:6,fontSize:10,color:C.textMuted}}>
            <div style={{width:10,height:3,borderRadius:2,background:s.color,flexShrink:0}}/>
            <span style={{fontWeight:600,color:s.color}}>{s.name}</span>
            <span>{s.note}</span>
          </div>
        ))}
      </div>

      <DeferredChart height={220}>
        {chartComponents => {
          const { ResponsiveContainer, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Line } = chartComponents;
          return (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={DCA_CHART_DATA} margin={{top:4,right:8,left:4,bottom:0}}>
                <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                <XAxis dataKey="year" tick={{fill:C.textDim,fontSize:9}} axisLine={false} tickLine={false}
                  ticks={["首投","5年","10年","15年","20年"]}/>
                <YAxis tick={{fill:C.textDim,fontSize:9}} axisLine={false} tickLine={false}
                  tickFormatter={v=>`${(v/10000).toFixed(0)}万`} width={36}/>
                <Tooltip
                  formatter={(v, n) => [`¥${v.toLocaleString()}`, n === "已投本金" ? n : n]}
                  contentStyle={{background:C.card,border:`1px solid ${C.border}`,borderRadius:8,fontSize:11}}/>
                <Legend wrapperStyle={{fontSize:10,paddingTop:8}}/>
                {/* 已投本金参考线 */}
                <Line dataKey="invested" name="已投本金" stroke={C.borderLight} strokeWidth={1.5}
                  strokeDasharray="4 3" dot={false} legendType="plainline"/>
                {strategies.map(s => (
                  <Line key={s.key} type="monotone" dataKey={`${index}_${s.key}`}
                    name={s.name} stroke={s.color} strokeWidth={2.5} dot={false}
                    activeDot={{r:4, fill:s.color}}/>
                ))}
              </LineChart>
            </ResponsiveContainer>
          );
        }}
      </DeferredChart>

      {/* 差距总结 */}
      <div style={{marginTop:12,padding:"12px 14px",borderRadius:10,
        background:`linear-gradient(135deg,${strategies[2].color}0a,${strategies[2].color}18)`,
        border:`1px solid ${strategies[2].color}30`}}>
        <div style={{fontSize:12,fontWeight:700,color:C.text,marginBottom:4}}>
          20年后 {usLabel} 比场外QDII 多赚
          <span style={{color:strategies[2].color,fontSize:16,marginLeft:6}}>
            ¥{diff.toLocaleString()}
          </span>
          <span style={{color:C.textMuted,fontSize:11,marginLeft:4}}>（多 {diffPct}%）</span>
        </div>
        <div style={{fontSize:11,color:C.textMuted}}>
          总投入本金 {fmtW(TOTAL_INVESTED)} · 场外QDII到手 {fmtW(worst)} · 场内ETF到手 {fmtW(mid)}
        </div>
      </div>
    </Card>
  );
}

function GuideTab({isMobile,resourcesOnly=false}) {
  const [activeMethod, setActiveMethod] = useState("us");
  return (
    <div>
      {!resourcesOnly&&<>
      <SectionHeader title="三种投资方式对比" subtitle="场外QDII · 场内ETF · 美股直购" color={C.green}/>

      {/* Method selector */}
      <div style={{display:"flex",gap:10,marginBottom:20,flexWrap:"wrap"}}>
        {INVEST_METHODS.map(m=>(
          <button key={m.id} onClick={()=>setActiveMethod(m.id)}
            style={{padding:"8px 18px",borderRadius:20,border:`1px solid ${activeMethod===m.id?m.color:C.border}`,
              background:activeMethod===m.id?m.color+"18":"transparent",
              color:activeMethod===m.id?m.color:C.textMuted,
              fontSize:13,fontWeight:activeMethod===m.id?700:400,cursor:"pointer",transition:"all 0.2s"}}>
            {m.icon} {m.label}
          </button>
        ))}
      </div>

      {/* Comparison cards */}
      <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"repeat(3,1fr)",gap:isMobile?12:16,marginBottom:isMobile?24:36,alignItems:"start"}}>
        {INVEST_METHODS.map(m=>{
          const isActive = activeMethod === m.id;
          return (
            <Card key={m.id} onClick={()=>setActiveMethod(m.id)} style={{
              padding:"20px 22px",cursor:"pointer",
              border:`1px solid ${isActive?m.color+"80":C.border}`,
              background:isActive?m.color+"08":C.card,
              transition:"transform 0.25s cubic-bezier(0.34,1.56,0.64,1), box-shadow 0.25s ease, opacity 0.25s ease",
              transform: isActive?"translateY(-10px) scale(1.03)":"scale(0.97)",
              boxShadow: isActive?`0 12px 32px ${m.color}25`:"none",
              zIndex: isActive?1:0,
              position:"relative",
            }}>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
                <span style={{fontSize:22}}>{m.icon}</span>
                <div>
                  <div style={{fontSize:16,fontWeight:700,color:isActive?m.color:C.text}}>{m.label}</div>
                  <div style={{fontSize:12,fontWeight:500,color:C.textMuted}}>{m.sublabel}</div>
                </div>
                {isActive&&<div style={{marginLeft:"auto",width:8,height:8,borderRadius:"50%",background:m.color}}/>}
              </div>
              {/* NDX row */}
              <div style={{marginBottom:12}}>
                <div style={{fontSize:11,color:C.accent,fontWeight:700,marginBottom:5}}>纳指100</div>
                <div style={{fontSize:13,fontWeight:700,color:C.text,marginBottom:4}}>{m.ndx.product}</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  <span style={{fontSize:11,padding:"3px 8px",borderRadius:6,background:C.bgAlt,color:C.text,fontWeight:600}}>费率 {m.ndx.fee}</span>
                  <span style={{fontSize:11,padding:"3px 8px",borderRadius:6,background:C.bgAlt,color:C.text,fontWeight:600}}>起购 {m.ndx.minBuy}</span>
                </div>
              </div>
              {/* SPX row */}
              <div style={{borderTop:`1px solid ${C.border}`,paddingTop:12,marginBottom:14}}>
                <div style={{fontSize:11,color:C.cyan,fontWeight:700,marginBottom:5}}>标普500</div>
                <div style={{fontSize:13,fontWeight:700,color:C.text,marginBottom:4}}>{m.spx.product}</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  <span style={{fontSize:11,padding:"3px 8px",borderRadius:6,background:C.bgAlt,color:C.text,fontWeight:600}}>费率 {m.spx.fee}</span>
                  <span style={{fontSize:11,padding:"3px 8px",borderRadius:6,background:C.bgAlt,color:C.text,fontWeight:600}}>起购 {m.spx.minBuy}</span>
                </div>
              </div>
              {/* Pros/Cons */}
              <div style={{display:"flex",flexDirection:"column",gap:5,marginBottom:16}}>
                {m.pros.map((p,i)=>(
                  <div key={i} style={{display:"flex",alignItems:"flex-start",gap:6,fontSize:12,color:C.text,fontWeight:500}}>
                    <span style={{color:C.green,marginTop:1,flexShrink:0,fontWeight:700}}>✓</span>{p}
                  </div>
                ))}
                {m.cons.map((p,i)=>(
                  <div key={i} style={{display:"flex",alignItems:"flex-start",gap:6,fontSize:12,color:C.textMuted,fontWeight:500}}>
                    <span style={{color:"#ff6b6b",marginTop:1,flexShrink:0,fontWeight:700}}>✗</span>{p}
                  </div>
                ))}
              </div>
              {/* CTA */}
              <div style={{padding:"12px 14px",borderRadius:10,background:m.color+"15",border:`1px solid ${m.color}40`}}>
                <div style={{fontSize:13,fontWeight:700,color:m.color,marginBottom:3}}>{m.cta.label}</div>
                <div style={{fontSize:11,fontWeight:500,color:C.text}}>{m.cta.tip}</div>
              </div>
            </Card>
          );
        })}
      </div>

      </>}
      {/* Broker resources retain tutorials without repeating the route cards. */}
      <SectionHeader title={resourcesOnly?"教程与账户资料":"开户引导"} subtitle={resourcesOnly?"先核对资格与收费，再参考操作步骤":"选择适合你的投资渠道"} color={C.accent}/>
      <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr 1fr",gap:isMobile?12:20,marginBottom:isMobile?24:40}}>
        <Card style={{padding:"22px 24px",border:`1px solid ${C.green}30`}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
            <div style={{width:36,height:36,borderRadius:10,background:C.green+"18",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>🚀</div>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:C.text}}>美股直购 · QQQ / VOO</div>
              <div style={{fontSize:11,color:C.textDim}}>直接交易海外市场ETF · 规则以券商为准</div>
            </div>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:7,marginBottom:16}}>
            {[
              {icon:"📋","text":"先核对居住地、身份与最新开户资格"},
              {icon:"📜","text":"阅读佣金、平台费、托管与转账费用表"},
              {icon:"🧾", "text":"确认税务表格、分红与账户报表规则"},
              {icon:"🏦","text":"按账户资格及资金用途规定核对入金路径"},
              {icon:"💱","text":"汇率、价差与入金费用纳入总成本"},
            ].map((t,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:8,fontSize:12,fontWeight:500,color:C.text}}>
                <span style={{fontSize:14,width:20,textAlign:"center",flexShrink:0}}>{t.icon}</span>{t.text}
              </div>
            ))}
          </div>
          <a href="https://www.wise-invest.org/articles/cross-border/fosun-securities-account" target="_blank" rel="noopener noreferrer"
            style={{display:"flex",alignItems:"center",justifyContent:"space-between",
              padding:"12px 16px",borderRadius:10,
              background:`linear-gradient(135deg,${C.green}15,${C.green}25)`,
              border:`1px solid ${C.green}50`,textDecoration:"none",cursor:"pointer",
              transition:"all 0.2s"}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:16}}>📖</span>
              <div>
                <div style={{fontSize:13,fontWeight:700,color:C.green}}>复星证券开户教程</div>
                <div style={{fontSize:11,color:C.textMuted,marginTop:1}}>参考图文步骤，资格与材料以当前规则为准</div>
              </div>
            </div>
            <span style={{fontSize:12,fontWeight:700,color:C.green,whiteSpace:"nowrap",marginLeft:12}}>查看教程 →</span>
          </a>
        </Card>
        <GalaxyCard compact={resourcesOnly}/>
      </div>

      <div style={{padding:"14px 18px",borderRadius:12,background:C.bgAlt,border:`1px solid ${C.border}`,fontSize:11,color:C.textDim,lineHeight:1.7,marginBottom:8}}>
        ⚠️ 以上信息仅供参考，不构成投资建议。ETF 持仓权重随市场波动实时变化，实际费率以各产品最新公告为准。投资有风险，请在充分了解产品特征后谨慎决策。
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function MainApp({ localAuthBypass }) {
  const {pathname}=useSyncExternalStore(pageVisits.subscribe,pageVisits.getSnapshot);
  const {user,loading:authChecking,login,logout,isLocalPreview}=useAuth();
  const getInitialTab = () => {
    const path = window.location.pathname.replace(/^\//, "").replace(/\/+$/, "");
    const valid = ["guide","nasdaq","sp500","etf","active","watchlist","onchain"];
    return valid.includes(path) ? path : "overview";
  };
  const [activeTab,setActiveTab]=useState(getInitialTab);
  const [sortKey,setSortKey]=useState(()=>window.location.pathname==='/etf'&&new URLSearchParams(window.location.search).get('sort')==='premium'?'premium':null);
  const [sortDir,setSortDir]=useState(()=>new URLSearchParams(window.location.search).get('direction')==='asc'?'asc':'desc');
  const [etfIndex,setEtfIndex]=useState('all');
  const [search,setSearch]=useState(()=>new URLSearchParams(window.location.search).get('q')||'');
  const [statusFilter,setStatusFilter]=useState("all");
  const [qualityFilters,setQualityFilters]=useState([]);
  const [selETF,setSelETF]=useState("513100");
  const lastHistoryChoice = useRef(null);
  useEffect(() => { lastHistoryChoice.current = null; }, [activeTab]);
  const chooseHistory = (code, source, event) => {
    if (event.isTrusted && lastHistoryChoice.current !== code) {
      lastHistoryChoice.current = code;
      trackEtf('etf_history_view', source);
    }
    setSelETF(code);
  };
  const [,setScrolled]=useState(false);
  const [showBackToTop,setShowBackToTop]=useState(false);
  const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
  const [showDisclaimer,setShowDisclaimer]=useState(()=>{
    if(localAuthBypass)return false;
    if(typeof window!=="undefined"&&window.innerWidth<=768){
      localStorage.setItem("etf-disclaimer","1");
      return false;
    }
    return !localStorage.getItem("etf-disclaimer");
  });
  const [showBriefing,setShowBriefing]=useState(false);
  // Current campaign owns automatic promotion; community remains a manual action.
  const [favorites,setFavorites]=useState(()=>JSON.parse(localStorage.getItem("etf-favorites")||"[]"));
  const [showUserCenter,setShowUserCenter]=useState(false);
  const [userCenterView,setUserCenterView]=useState('overview');
  const openUserCenter=(view='overview')=>{if(!user){login(currentReturnTo());return;}setUserCenterView(view);setShowUserCenter(true);};
  useEffect(()=>{
    const sync=()=>{try{const value=JSON.parse(localStorage.getItem('etf-favorites')||'[]');if(Array.isArray(value))setFavorites(value);}catch{/* Keep existing favorites if storage cannot be read. */}};
    window.addEventListener('wiseticks:favorites-changed',sync);
    return()=>window.removeEventListener('wiseticks:favorites-changed',sync);
  },[]);
  const [datasets,setDatasets]=useState({
    nasdaq:{status:DATASET_STATE.LOADING,data:[],source:null,asOf:null,error:null},
    sp500:{status:DATASET_STATE.LOADING,data:[],source:null,asOf:null,error:null},
    active:{status:DATASET_STATE.LOADING,data:[],source:null,asOf:null,error:null},
    etfs:{status:DATASET_STATE.LOADING,data:[],source:null,asOf:null,error:null},
    monthly:{status:DATASET_STATE.LOADING,data:[],source:null,asOf:null,error:null},
  });
  const [fxQuote,setFxQuote]=useState(null);
  const usdcny=fxQuote?.value ?? null;
  const [sentimentDataset,setSentimentDataset]=useState({status:DATASET_STATE.LOADING,data:null,source:null,asOf:null,error:null});
  const sentiment=sentimentDataset.data;
  const sentimentRequestRef=useRef(0);
  const [startupReady,setStartupReady]=useState(false);
  const monitoring=useMonitoringSnapshots({enabled:startupReady,market:sentiment});
  const [previewProduct,setPreviewProduct]=useState(null);
  const [columnSettings,setColumnSettings]=useState(false);
  const [hiddenColumns,setHiddenColumns]=useState([]);
  const [peHistory,setPeHistory]=useState({sp500:[],nasdaq100:[]});
  const [aiInsight,setAiInsight]=useState(null);
  const [aiLoading,setAiLoading]=useState(false);
  const [compareList,setCompareList]=useState([]);
  const [showCompare,setShowCompare]=useState(false);
  const trackRead=useReadingEvents();
  const [seenCloses,setSeenCloses]=useState({});
  const openComparison=event=>{
    if(showCompare || compareList.length<2) return;
    setShowCompare(true);
    if(compareInstruments(compareList)) trackRead(event,'etf_compare_view');
  };

  useEffect(()=>{
    const meta=(pathname==="/indices"?INDEX_OVERVIEW_SEO:null)||MAIN_TAB_SEO[activeTab]||HOME_SEO;
    const path=activeTab==="watchlist"?"/watchlist":meta.path;
    document.title=activeTab==="watchlist"?"我的自选 - WiseTicks":meta.title;
    const upsert=(selector,tag,attrs)=>{
      let node=document.head.querySelector(selector);
      if(!node){node=document.createElement(tag);document.head.appendChild(node);}
      Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,value));
    };
    upsert('meta[name="description"]','meta',{name:"description",content:activeTab==="watchlist"?"WiseTicks本地自选基金列表。":meta.description});
    upsert('meta[property="og:title"]','meta',{property:"og:title",content:document.title});
    upsert('meta[property="og:description"]','meta',{property:"og:description",content:activeTab==="watchlist"?"WiseTicks本地自选基金列表。":meta.description});
    upsert('meta[property="og:url"]','meta',{property:"og:url",content:`${SITE_ORIGIN}${path}`});
    const privateShell=["/login","/qdii","/admin"].includes(window.location.pathname.replace(/\/$/, "") || "/");
    upsert('meta[name="robots"]','meta',{name:"robots",content:activeTab==="watchlist"||privateShell?"noindex,follow":"index,follow"});
    upsert('link[rel="canonical"]','link',{rel:"canonical",href:`${SITE_ORIGIN}${path}`});
  },[activeTab,pathname]);

  const windowWidth = useWindowWidth();
  const isMobile = windowWidth <= 768;
  const isMobileEtfList = useMobileMarketTable();
  const [showFullEtfTable, setShowFullEtfTable] = useState(false);
  const compactEtfTable = isMobileEtfList && !showFullEtfTable;

  const [nasdaq,setNasdaq]=useState([]);
  const [sp500, setSp500 ]=useState([]);
  const [active,setActive]=useState([]);
  const [etfs,  setEtfs  ]=useState([]);
  const [monthlyReturns,setMonthlyReturns]=useState([]);
  const [monthlyMtd,setMonthlyMtd]=useState(null);

  const loadSentiment=useCallback(async({showLoading=true}={})=>{
    const requestId=++sentimentRequestRef.current;
    if(showLoading){
      setSentimentDataset(prev=>({...prev,status:DATASET_STATE.LOADING,error:null}));
    }
    try{
      const payload=await apiFetch("/market-sentiment");
      const next=normalizeObjectDataset(payload,{fields:MARKET_SENTIMENT_FIELDS});
      if(requestId!==sentimentRequestRef.current) return next.status;
      setSentimentDataset(prev=>{
        if(!next.data&&prev.data){
          return {...prev,status:DATASET_STATE.STALE,source:next.source||prev.source,asOf:prev.asOf,error:"本次市场数据返回为空，继续使用上次有效快照"};
        }
        return next;
      });
      return next.status;
    }catch(error){
      if(requestId!==sentimentRequestRef.current) return DATASET_STATE.ERROR;
      setSentimentDataset(prev=>prev.data
        ? {...prev,status:DATASET_STATE.STALE,error:error.message}
        : {status:DATASET_STATE.ERROR,data:null,source:null,asOf:null,error:error.message});
      return DATASET_STATE.ERROR;
    }
  },[]);

  useEffect(()=>{
    const h=()=>{setScrolled(window.scrollY>8);setShowBackToTop(window.scrollY>400);};
    window.addEventListener("scroll",h,{passive:true});
    return()=>window.removeEventListener("scroll",h);
  },[]);

  useEffect(()=>{
    const onPop=()=>{
      const path=window.location.pathname.replace(/^\//,"").replace(/\/+$/,"");
      const valid=["guide","nasdaq","sp500","etf","active","watchlist","onchain"];
      setEtfIndex('all');
      setActiveTab(valid.includes(path)?path:"overview");
      const query=new URLSearchParams(window.location.search);
      setSortKey(path==='etf'&&query.get('sort')==='premium'?'premium':null);setSortDir(query.get('direction')==='asc'?'asc':'desc');setSearch(query.get('q')||'');setStatusFilter("all");setQualityFilters([]);
    };
    window.addEventListener("popstate",onPop);
    window.addEventListener(PAGE_NAVIGATION_EVENT,onPop);
    return()=>{window.removeEventListener("popstate",onPop);window.removeEventListener(PAGE_NAVIGATION_EVENT,onPop);};
  },[]);

  useEffect(()=>{
    let cancelled=false;
    const etfConfig = ["etfs","/etfs",setEtfs];
    const fundConfigs = [
      ["nasdaq","/funds/nasdaq_passive",setNasdaq],
      ["sp500","/funds/sp500_passive",setSp500],
      ["active","/funds/us_active",setActive],
    ];
    const directEtfEntry = window.location.pathname.replace(/\/$/, "") === "/etf";
    const configs = directEtfEntry ? fundConfigs : [...fundConfigs, etfConfig];
    const loadList=async([key,path,setter])=>{
      try{
        const payload=await apiFetch(path);
        if(cancelled) return;
        const envelope=normalizeApiEnvelope(payload);
        const data=Array.isArray(envelope.data)?envelope.data:[];
        setter(data);
        const explicit=payload?.status;
        const status=explicit==="stale"?DATASET_STATE.STALE
          :explicit==="partial"?DATASET_STATE.PARTIAL
          :deriveDatasetState({data,partial:envelope.partial,error:envelope.error});
        setDatasets(prev=>({...prev,[key]:{status,data,source:envelope.source,asOf:envelope.asOf,error:envelope.error}}));
        return envelope.asOf;
      }catch(error){
        if(cancelled) return;
        setter([]);
        setDatasets(prev=>({...prev,[key]:{status:DATASET_STATE.ERROR,data:[],source:null,asOf:null,error:error.message}}));
        return null;
      }
    };

    const loadMonthly=async()=>{
      try{
        const payload=await apiFetch("/monthly-returns");
        if(cancelled) return;
        const body=payload?.data||{};
        const rows=Array.isArray(body.months)?body.months:[];
        setMonthlyReturns(rows);
        setMonthlyMtd(body.mtd||null);
        const status=payload?.status==="stale"?DATASET_STATE.STALE
          :body.status==="partial"?DATASET_STATE.PARTIAL
          :deriveDatasetState({data:rows});
        setDatasets(prev=>({...prev,monthly:{status,data:rows,source:payload?.source||body.source||"unknown",asOf:body.as_of||null,error:null}}));
      }catch(error){
        if(cancelled) return;
        setMonthlyReturns([]);setMonthlyMtd(null);
        setDatasets(prev=>({...prev,monthly:{status:DATASET_STATE.ERROR,data:[],source:null,asOf:null,error:error.message}}));
      }
    };

    const runStartupQueue=async()=>{
      setStartupReady(false);

      // 直接进入 ETF 列表时先读取当前页面的数据，保留 provider 串行。
      if(directEtfEntry) await loadList(etfConfig);
      if(cancelled) return;
      const initialSentimentStatus=await loadSentiment();
      if(cancelled) return;
      for(const config of configs){
        await loadList(config);
        if(cancelled) return;
      }

      // 冷启动时 partial/empty 可能是 provider 被占用；列表完成后只补试一次。
      if(initialSentimentStatus===DATASET_STATE.PARTIAL||initialSentimentStatus===DATASET_STATE.EMPTY){
        await loadSentiment({showLoading:false});
        if(cancelled) return;
      }

      await loadMonthly();
      if(cancelled) return;
      try{
        const history=await apiFetch("/pe-history");
        if(!cancelled&&history?.data)setPeHistory(history.data);
      }catch{/* 历史参考失败不清空当前快照 */}

      if(cancelled) return;
      setAiLoading(true);
      try{
        const insight=await apiFetch("/market-ai-insight");
        if(!cancelled&&insight?.data?.insights?.length)setAiInsight(insight.data);
      }catch{/* 由规则引擎降级 */}
      finally{if(!cancelled)setAiLoading(false);}

      if(!cancelled)setStartupReady(true);
    };

    runStartupQueue();
    return()=>{cancelled=true;};
  },[loadSentiment]);

  useEffect(()=>{
    const controller=new AbortController();
    apiFetch("/fx/usdcny",{signal:controller.signal})
      .then(({data,status,as_of})=>{
        if(controller.signal.aborted || !Number.isFinite(data?.value)) return;
        setFxQuote({...data,value:data.value.toFixed(4),status,as_of:data.as_of||as_of});
      })
      .catch(()=>{if(!controller.signal.aborted)setFxQuote(null);});
    return()=>controller.abort();
  },[]);

  const handleSort = (k, event) => {
    if (activeTab === 'etf' && event?.isTrusted) trackEtf('etf_sort');
    if(sortKey===k) setSortDir(d=>d==="asc"?"desc":"asc");
    else{setSortKey(k);setSortDir(["subscription_status","fee_rate","track_error"].includes(k)?"asc":"desc");}
  };
  const parseDailyLimit = row => {
    if(Number.isFinite(row?.daily_limit_cny)) return row.daily_limit_cny;
    const model=normalizeSubscriptionStatus(row);
    if(model.isUnlimited) return Number.MAX_SAFE_INTEGER;
    return Number.isFinite(model.limitAmount)?model.limitAmount:null;
  };
  const sortData = (data, kind="fund") => {
    if(kind==="etf" && (!sortKey || sortKey==="premium")) return premiumOrder(data, sortKey ? sortDir : null);
    if(!sortKey) return kind==="fund" ? defaultSameIndexFundOrder(data) : data;
    const selector=sortKey==="daily_limit"?parseDailyLimit
      :sortKey==="subscription_status"?row=>fundPurchaseAvailabilityRank(row)
      :row=>row?.[sortKey];
    return [...data].sort(nullLastComparator(selector,sortDir));
  };
  const _PROTECTED_TABS = ["qdii"];
  const switchTab = id=>{
    if(authChecking)return;
    if(shouldRequireAuth({isProtected:_PROTECTED_TABS.includes(id),hasUser:Boolean(user),localBypass:localAuthBypass})){
      login(id === "overview" ? "/" : `/${id}`);
      return;
    }
    setEtfIndex('all');
    setActiveTab(id);
    setSortKey(null);setSearch("");setStatusFilter("all");setQualityFilters([]);
    navigateWithinSite(id === "overview" ? "/" : `/${id}`);
    window.scrollTo({top:0,behavior:"smooth"});
  };

  const [premHist, setPremHist] = useState([]);
  const [premHistLoading, setPremHistLoading] = useState(false);
  const [premHistMeta,setPremHistMeta]=useState({status:"loading",source:null,asOf:null});
  const showsPremiumHistory = pathname === "/indices" || pathname === "/etf";
  useEffect(()=>{
    if(!startupReady || !showsPremiumHistory)return;
    const controller=new AbortController();
    setPremHistLoading(true);
    setPremHist([]);
    setPremHistMeta({status:"loading",source:null,asOf:null});
    Promise.all([
      import('./product/close-archive.js'),
      apiFetch(`/premium_history/${selETF}`,{signal:controller.signal}).catch(()=>null),
    ]).then(([{rankedHistory},payload])=>{
      if(controller.signal.aborted) return;
      const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
      const {rows,meta}=rankedHistory(selETF,today,payload);
      if(rows.length) setSeenCloses(prev=>({...prev,[selETF]:rows}));
      setPremHist(rows);
      setPremHistMeta(meta);
    }).catch(error=>{
      if(!controller.signal.aborted && error.name!=="AbortError")setPremHistMeta({status:"error",source:null,asOf:null});
    }).finally(()=>{if(!controller.signal.aborted)setPremHistLoading(false);});
    return()=>controller.abort();
  },[selETF,showsPremiumHistory,startupReady]);
  const toggleQualityFilter = id => {
    setQualityFilters(prev=>prev.includes(id)?prev.filter(item=>item!==id):[...prev,id]);
  };
  const filterData = (data,applyStatus=true) => {
    let filtered = data;
    if(search.trim()){
      const q=search.trim().toLowerCase();
      filtered=filtered.filter(f=>(f.name||"").toLowerCase().includes(q)||(f.code||"").toLowerCase().includes(q));
    }
    if(applyStatus&&statusFilter==="open") filtered=filtered.filter(f=>normalizeSubscriptionStatus(f).status==="open");
    if(applyStatus&&statusFilter==="limited") filtered=filtered.filter(f=>normalizeSubscriptionStatus(f).isLimited);
    if(applyStatus&&statusFilter==="suspended") filtered=filtered.filter(f=>normalizeSubscriptionStatus(f).isSuspended);
    if(applyStatus&&statusFilter==="unknown") filtered=filtered.filter(f=>normalizeSubscriptionStatus(f).status==="unknown");
    if(qualityFilters.length) filtered=filtered.filter(f=>fundMatchesQualityFilters(f, qualityFilters));
    return filtered;
  };
  const toggleFavorite = code=>{
    setFavorites(prev=>{
      const next=prev.includes(code)?prev.filter(c=>c!==code):[...prev,code];
      localStorage.setItem("etf-favorites",JSON.stringify(next));
      return next;
    });
  };
  const toggleCompare = row=>{
    setCompareList(prev=>{
      if(prev.some(f=>f.code===row.code)) return prev.filter(f=>f.code!==row.code);
      if(prev.length>=4) return prev;
      const cat=nasdaq.some(f=>f.code===row.code)?"纳指被动"
        :sp500.some(f=>f.code===row.code)?"标普500"
        :active.some(f=>f.code===row.code)?"美股主动":"场内ETF";
      return [...prev,{...row,_cat:cat}];
    });
  };

  // API 分类端点已经是完整日快照，Web 不再叠加 legacy live_data。
  const riskRows=({nasdaq,sp500,active,etf:etfs})[activeTab]||[];
  const risks=useRiskSnapshots(startupReady?riskRows.map(row=>row.code):[]);
  const withRisk=rows=>rows.map(row=>({...row,max_drawdown_1y:risks[row.code]?.data?.max_drawdown_1y??null,_risk:risks[row.code]}));
  const nasdaqM = withRisk(nasdaq);
  const sp500M  = withRisk(sp500);
  const activeM = withRisk(active);
  const etfsM   = withRisk(etfs);
  const etfResults = activeTab === 'etf' ? etfsM.filter(row =>
    (etfIndex === 'all' || isCoreIndexProduct(row, etfIndex)) && matchesProductText(row, search)) : [];
  const etfSelection = (index, text) => JSON.stringify([index, text.trim()]);
  const etfActive = activeTab === 'etf';
  useEtfActivity(etfActive, compareList);
  const outcome = etfActive ? etfOutcome(datasets.etfs.status, etfs.length, etfResults) : null;
  const recordEtfResult = useQueryResult('etf', 'premium', etfActive ? etfSelection(etfIndex, search) : null,
    outcome === 'etf_result_fresh', outcome);

  const totalFunds=nasdaqM.length+sp500M.length+activeM.length+etfsM.length;
  const openFunds=[...nasdaqM,...sp500M,...activeM].filter(f=>normalizeSubscriptionStatus(f).canSubscribe).length;
  const activeRollingStats=finiteAverage(activeM,"rolling_1y");
  const validPremiums=etfsM.filter(e=>e.premium_status==="fresh"&&premiumQuality(e)==="fresh"&&Number.isFinite(e.premium));
  const highestPremium=validPremiums.length
    ? [...validPremiums].sort(nullLastComparator("premium","desc"))[0]
    : null;
  const uniqueActive=[...new Map(
    activeM
      .filter(f=>f.share_class!=="C"&&Number.isFinite(f.rolling_1y))
      .map(f=>[f.master_code||f.code,f])
  ).values()];
  const topPerf=[...uniqueActive].sort(nullLastComparator("rolling_1y","desc")).slice(0,5);

  const rollingValues=[...nasdaqM,...sp500M,...activeM,...etfsM].map(f=>f.rolling_1y).filter(Number.isFinite);
  const maxRolling=rollingValues.length?Math.max(...rollingValues.map(Math.abs)):50;

  const actionsCol=(accent)=>({key:"_act",label:"操作",sortable:false,align:"center",render:(_,row)=>{
    const isFav=favorites.includes(row.code);
    const inCmp=compareList.some(f=>f.code===row.code);
    const cmpFull=compareList.length>=4&&!inCmp;
    const detailType=row.product_type==="etf"||Object.prototype.hasOwnProperty.call(row,"premium")?"etf":"fund";
    return (
      <div style={{display:"flex",gap:4,justifyContent:"center",alignItems:"center",whiteSpace:"nowrap"}}>
        <button onClick={e=>{e.stopPropagation();toggleFavorite(row.code);}}
          aria-label={isFav?"取消自选":"加入自选"} title={isFav?"取消自选":"加入自选"}
          style={{background:"none",border:"none",cursor:"pointer",padding:"2px 3px",fontSize:15,lineHeight:1,color:isFav?C.orange:C.textDim,transition:"transform 0.2s,color 0.2s",transform:isFav?"scale(1.15)":"scale(1)"}}>
          {isFav?"★":"☆"}
        </button>
        <button onClick={e=>{e.stopPropagation();if(!cmpFull||inCmp)toggleCompare(row);}}
          aria-label={inCmp?"取消对比":"加入对比"} title={inCmp?"取消对比":cmpFull?"最多4只":"加入对比"}
          style={{background:inCmp?accent+"15":"none",border:`1px solid ${inCmp?accent+"60":C.borderLight}`,borderRadius:5,cursor:cmpFull&&!inCmp?"not-allowed":"pointer",padding:"2px 6px",fontSize:11,lineHeight:1.5,color:inCmp?accent:C.textDim,fontWeight:inCmp?700:400,transition:"all 0.18s",opacity:cmpFull&&!inCmp?0.35:1}}>
          {inCmp?"⊖":"⊕"}
        </button>
        <a href={`/${detailType}/${row.code}`} onClick={e=>e.stopPropagation()} title="查看产品详情"
          style={{border:`1px solid ${accent}35`,borderRadius:5,padding:"2px 6px",fontSize:11,lineHeight:1.5,color:accent,textDecoration:"none",fontWeight:600}}>
          详情
        </a>
      </div>
    );
  }});

  const productHref = row => {
    const detailType=row.product_type==="etf"||Object.prototype.hasOwnProperty.call(row,"premium")?"etf":"fund";
    return `/${detailType}/${row.code}`;
  };

  const renderDayChange = v => {
    if(v==null) return <span style={{color:C.textDim,fontSize:11}}>—</span>;
    const n=parseFloat(v);
    const color = n>0?C.green : n<0?C.red:C.textDim;
    return <span style={{color,fontWeight:700,fontSize:12}}>{n>0?"+":""}{n.toFixed(2)}%</span>;
  };
  const renderRolling1y = v => {
    if(v==null) return <span style={{color:C.textDim,fontSize:11}}>—</span>;
    const n=parseFloat(v);
    return <MiniBar value={n} max={Math.max(maxRolling,50)} color={n>0?C.green:C.red}/>;
  };

  const extraProductCols=[
    {key:'nav',label:'最新净值',tip:'基金公司最新公布的单位净值；日期见悬停提示。场内价格与官方净值分开展示。',align:'right',render:(value,row)=><span title={`净值日 ${row.nav_as_of||row.nav_date||'待更新'}`} style={{fontWeight:700}}>{Number.isFinite(value)?value.toFixed(4):'—'}</span>},
    {key:'_estimate',label:'参考估算',sortable:false,tip:'点击查看持仓、行情、贡献及原始时间。基金估算和指数参考分别标明；旧快照不作为今日实时估值。',align:'right',render:(_,row)=>{const product=PRODUCTS_BY_CODE.get(row.code)||row;return <EstimateCell estimate={estimateForProduct(product,monitoring)} onOpen={()=>setPreviewProduct({type:product.product_type||'fund',code:row.code})}/>;}},
  ];
  const passiveCols=[
    actionsCol(C.accent),
    {key:"code",   label:"代码",    render:(v,row)=><a href={productHref(row)} style={{fontFamily:"monospace",color:C.accent,fontWeight:700,fontSize:12,textDecoration:"none"}}>{v}</a>},
    {key:"name",   label:"基金名称", render:(v,row)=><a href={productHref(row)} style={{fontSize:12,color:C.text,textDecoration:"none",fontWeight:600}}>{v}</a>},
    {key:"code_c", label:"C类代码", sortable:false, tip:"同基金的C类份额：无申购费，有年化0.2%~0.4%销售服务费。持有≤1年选C类可省申购费，持有＞1年A类总费更低。",align:"center",
     render:v=>v?<span style={{fontFamily:"monospace",fontSize:11,color:C.cyan,background:C.cyan+"18",padding:"2px 7px",borderRadius:4,fontWeight:700,letterSpacing:"0.5px"}}>{v}</span>:<span style={{color:C.textDim,fontSize:11}}>—</span>},
    {key:"fee_rate",label:"运作费率",tip:"管理费+托管费（年化），不含申购赎回费，越低越好",align:"right",render:v=>v!=null?<span style={{color:v>1?C.orange:C.textMuted,fontWeight:v>1?600:400}}>{v}%</span>:"—"},
    {key:"scale",  label:"规模(亿)",tip:"最新报告期基金净资产，低频更新",align:"right",render:(v,row)=><span title={row.scale_as_of?`截至 ${row.scale_as_of}`:"未提供报告期"} style={{fontWeight:600}}>{v!=null?v:"—"}</span>},
    {key:"rolling_1y",label:"近一年滚动",tip:"截至最新净值日的近一年滚动收益，每日更新",align:"right",render:(_,row)=>renderRolling1y(row.rolling_1y)},
    {key:"max_drawdown_1y",label:"近一年回撤",tip:"最近365天累计净值最大峰谷跌幅；与滚动收益不同。历史净值不足一年或不完整时不计算，日期与口径见数值提示。",align:"right",render:(v,row)=><span title={drawdownTitle(row._risk)} style={{fontWeight:Number.isFinite(v)?700:400,color:Number.isFinite(v)?C.red:C.textDim,fontSize:12}}>{Number.isFinite(v)?`${v.toFixed(2)}%`:'待更新'}{Number.isFinite(v)&&row._risk?.status==='stale'&&<small style={{fontSize:9,marginLeft:3}}>历史</small>}</span>},
    {key:"day_change",label:"昨日涨跌",tip:"绿色=上涨，红色=下跌",align:"right",render:(_,row)=>renderDayChange(row.day_change)},
    {key:"track_error",label:"跟踪误差",tip:"基金产品页披露的年化跟踪误差；每日检查",align:"right",render:(v,row)=>v!=null?<span title={row.track_error_as_of?`披露截至 ${row.track_error_as_of}`:""} style={{color:v>2?C.orange:C.textDim}}>{v}%</span>:"—"},
    {key:"daily_limit",label:"申购上限",tip:"东方财富基金接口的代销/平台展示口径，不是全部渠道，尤其不是直销额度",align:"right",render:v=><span style={{fontSize:12,color:C.textMuted}}>{v}</span>},
    {key:"subscription_status",label:"申购状态",tip:"开放、限额、暂停和待确认。默认排序不会把暂停或额度明显不足的产品排成可买首选",align:"center",render:(v,row)=><StatusBadge status={v||row.buy_status} dailyLimit={row.daily_limit}/>},
    ...extraProductCols,
  ];
  const activeCols=[
    actionsCol(C.purple),
    {key:"code",   label:"代码",    render:(v,row)=><a href={productHref(row)} style={{fontFamily:"monospace",color:C.purple,fontWeight:700,fontSize:12,textDecoration:"none"}}>{v}</a>},
    {key:"name",   label:"基金名称", render:(v,row)=><a href={productHref(row)} style={{fontSize:12,color:C.text,textDecoration:"none",fontWeight:600}}>{v}</a>},
    {key:"fee_rate",label:"运作费率",tip:"管理费+托管费（年化），主动型普遍偏高(~1.55%)",align:"right",render:v=>v!=null?`${v}%`:"—"},
    {key:"scale",  label:"规模(亿)",tip:"最新报告期基金净资产",align:"right",render:(v,row)=><span title={row.scale_as_of?`截至 ${row.scale_as_of}`:""} style={{fontWeight:600}}>{v!=null?v:"—"}</span>},
    {key:"rolling_1y",label:"近一年滚动",tip:"截至最新净值日的最近365天滚动涨幅，每日更新",align:"right",render:(_,row)=>renderRolling1y(row.rolling_1y)},
    {key:"max_drawdown_1y",label:"近一年回撤",tip:"最近365天累计净值最大峰谷跌幅；与滚动收益不同。历史净值不足一年或不完整时不计算，日期与口径见数值提示。",align:"right",render:(v,row)=><span title={drawdownTitle(row._risk)} style={{fontWeight:Number.isFinite(v)?700:400,color:Number.isFinite(v)?C.red:C.textDim,fontSize:12}}>{Number.isFinite(v)?`${v.toFixed(2)}%`:'待更新'}{Number.isFinite(v)&&row._risk?.status==='stale'&&<small style={{fontSize:9,marginLeft:3}}>历史</small>}</span>},
    {key:"day_change",label:"昨日涨跌",tip:"绿色=上涨，红色=下跌",align:"right",render:(_,row)=>renderDayChange(row.day_change)},
    {key:"daily_limit",label:"每日限额",tip:"东方财富基金接口的代销/平台展示口径，不是全部渠道，尤其不是直销额度",align:"right",render:v=><span style={{fontSize:12,color:C.textMuted}}>{v}</span>},
    {key:"subscription_status",label:"申购状态",tip:"开放、限额、暂停和待确认。默认排序不会把暂停或额度明显不足的产品排成可买首选",align:"center",render:(v,row)=><StatusBadge status={v||row.buy_status} dailyLimit={row.daily_limit}/>},
    ...extraProductCols,
  ];
  const etfCols=[
    actionsCol(C.cyan),
    {key:"code",  label:"代码",  render:(v,row)=><a href={productHref(row)} style={{fontFamily:"monospace",color:C.cyan,fontWeight:700,fontSize:12,textDecoration:"none"}}>{v}</a>},
    {key:"name",  label:"ETF名称",render:(v,row)=><a href={productHref(row)} style={{fontSize:12,color:C.text,textDecoration:"none",fontWeight:600}}>{v}</a>},
    {key:"tracking_index",label:"跟踪指数",render:v=><span style={{color:C.textMuted,fontSize:12}}>{v||"—"}</span>},
    {key:"scale", label:"规模(亿)",tip:"最新报告期基金净资产",align:"right",render:(v,row)=><span title={row.scale_as_of?`截至 ${row.scale_as_of}`:""} style={{fontWeight:600}}>{v!=null?v:"—"}</span>},
    {key:"rolling_1y",label:"近一年滚动",tip:"截至最新净值日的最近365天滚动涨幅，每日更新",align:"right",render:(_,row)=>renderRolling1y(row.rolling_1y)},
    {key:"max_drawdown_1y",label:"近一年回撤",tip:"最近365天累计净值最大峰谷跌幅；与滚动收益不同。历史净值不足一年或不完整时不计算，日期与口径见数值提示。",align:"right",render:(v,row)=><span title={drawdownTitle(row._risk)} style={{fontWeight:Number.isFinite(v)?700:400,color:Number.isFinite(v)?C.red:C.textDim,fontSize:12}}>{Number.isFinite(v)?`${v.toFixed(2)}%`:'待更新'}{Number.isFinite(v)&&row._risk?.status==='stale'&&<small style={{fontSize:9,marginLeft:3}}>历史</small>}</span>},
    {key:"market_change_pct",label:"场内涨跌",tip:"最新A股交易日场内价格涨跌",align:"right",render:(_,row)=>renderDayChange(row.market_change_pct??row.change_pct)},
    {key:"fee_rate",label:"运作费率",tip:"管理费+托管费（年化），以基金最新公告为准",align:"right",render:v=>v!=null?<span style={{color:v>=1.0?C.orange:C.textMuted,fontWeight:v>=1.0?600:400}}>{v}%</span>:"—"},
    {key:"track_error",label:"跟踪误差",tip:"年化跟踪误差，越小说明与指数越贴近",align:"right",render:v=>v!=null?<span style={{color:v>1.5?C.orange:C.textDim,fontWeight:v>1.5?600:400}}>{v}%</span>:"—"},
    {key:"premium",label:"溢价率",tip:"价格与净值跨日时为估算，不参与收盘历史分位。日期错位不参与排行。",align:"center",render:(v,row)=>{
      const r=referenceReading(row);
      const sameYear=r.quote.slice(0,4)===r.ref.slice(0,4);
      const date=d=>sameYear?d.slice(5):d;
      return <><PremiumBadge row={row}/>{r.quote && r.ref && <small title={r.dates} style={{display:'block',fontSize:12,color:C.textDim}}>
        {r.quote===r.ref ? r.basis+' '+r.quote : '价 '+date(r.quote)+' · 净 '+date(r.ref)}
      </small>}</>;
    }},
    {key:"turnover_cny_100m",label:"当日成交(亿)",tip:"最新A股交易日成交额（亿元）",align:"center",render:(v,row)=>v??row.volume??"—"},
    ...extraProductCols,
  ];

  // All original fields remain available on every width; scroll inside the table.
  const passiveColsF=passiveCols.filter(col=>!hiddenColumns.includes(col.key));
  const activeColsF=activeCols.filter(col=>!hiddenColumns.includes(col.key));
  const etfColsF=etfCols.filter(col=>!hiddenColumns.includes(col.key));

  const dismissDisclaimer = ()=>{
    localStorage.setItem("etf-disclaimer","1");
    setShowDisclaimer(false);
    window.dispatchEvent(new Event("wise-community:auto"));
  };

  return (
    <div style={{minHeight:"100vh",background:C.bg,color:C.text,fontFamily:"'SF Pro Display',-apple-system,BlinkMacSystemFont,sans-serif",overflowX:"hidden"}}>
      {showDisclaimer&&<DisclaimerModal onClose={dismissDisclaimer}/>}
      {showBriefing&&!showDisclaimer&&!mobileMenuOpen&&(
        COMMUNITY_MODE==="telegram"
          ? <TelegramGroupChatModal automatic={showBriefing === "automatic"} onClose={()=>setShowBriefing(false)}/>
          : <GroupChatModal automatic={showBriefing === "automatic"} onClose={()=>setShowBriefing(false)}/>
      )}
      {showUserCenter&&user&&(
        <UserCenter
          user={user}
          localPreview={isLocalPreview}
          initialTab={userCenterView}
          onClose={()=>setShowUserCenter(false)}
          onLogout={async()=>{if(await logout())setShowUserCenter(false);}}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          allFunds={{nasdaq:nasdaqM,sp500:sp500M,active:activeM,etfs:etfsM}}
        />
      )}

      {/* ── 全站升级弹窗（本地调试已注释，线上保留）── */}
      {/* <div style={{
        position:"fixed", left:0, right:0, top:72, bottom:0, zIndex:99,
        background:"rgba(0,0,0,0.55)", backdropFilter:"blur(8px)",
        display:"flex", alignItems:"center", justifyContent:"center",
      }}>
        <div style={{
          background:"#fff", borderRadius:20, padding:"36px 44px",
          textAlign:"center", boxShadow:"0 20px 60px rgba(0,0,0,0.25)",
          maxWidth:360, width:"90%",
        }}>
          <div style={{ fontSize:38, marginBottom:14 }}>🔧</div>
          <div style={{ fontSize:18, fontWeight:800, color:"#1e293b", marginBottom:8 }}>
            网站升级中
          </div>
          <div style={{ fontSize:14, color:"#64748b", lineHeight:1.8 }}>
            更多咨询请点击右上角加入群聊
          </div>
        </div>
      </div> */}

      {/* ── Header ── */}
      <header className="wt-retired-header" style={{position:"sticky",top:0,zIndex:100,padding:isMobile?"8px 12px":"10px 24px",pointerEvents:"none"}}>
        <div style={{
          maxWidth:1440,margin:"0 auto",
          background:"rgba(255,255,255,0.92)",
          backdropFilter:"blur(20px)",WebkitBackdropFilter:"blur(20px)",
          borderRadius:16,
          border:"1px solid rgba(0,0,0,0.07)",
          boxShadow:"0 4px 24px rgba(0,0,0,0.09), 0 1px 4px rgba(0,0,0,0.05)",
          height:52,
          display:"flex",alignItems:"center",
          padding:isMobile?"0 12px":"0 20px",
          gap:0,
          pointerEvents:"auto",
        }}>
          {/* Logo */}
          <a href="/" onClick={e=>{e.preventDefault();switchTab("overview");}} style={{textDecoration:"none",display:"flex",alignItems:"center",gap:8,flexShrink:0,marginRight:8}}>
            <img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="30" height="30" alt=""/>
            <WiseWordmark/>
          </a>

          <DesktopNavigation activeTab={activeTab} onNavigate={switchTab}/>

          {/* Spacer */}
          <div style={{flex:1}}/>

          {/* Right actions */}

          <div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
            {!isMobile&&<a href={VIP_JOIN_URL}
              style={{display:"flex",alignItems:"center",gap:5,height:30,padding:"0 12px",borderRadius:20,border:"1px solid #efd28a",background:"linear-gradient(135deg,#fff9eb,#fff1ca)",color:"#8f610d",fontSize:12,fontWeight:750,cursor:"pointer",transition:"all 0.18s",whiteSpace:"nowrap",textDecoration:"none"}}
              onMouseEnter={e=>{e.currentTarget.style.background="linear-gradient(135deg,#fff5d9,#ffe9ad)";e.currentTarget.style.borderColor="#e4bd55";e.currentTarget.style.transform="translateY(-1px)";}}
              onMouseLeave={e=>{e.currentTarget.style.background="linear-gradient(135deg,#fff9eb,#fff1ca)";e.currentTarget.style.borderColor="#efd28a";e.currentTarget.style.transform="none";}}>
              <span aria-hidden="true" style={{fontSize:13,color:"#d49720"}}>✦</span> 加入 VIP
            </a>}

            {!isMobile&&<button onClick={()=>{window.dispatchEvent(new Event("wise-community:opening"));setShowBriefing(true);}}
              style={{display:"flex",alignItems:"center",gap:5,padding:"4px 10px",borderRadius:20,border:`1px solid ${C.borderLight}`,background:"none",color:C.textMuted,fontSize:12,fontWeight:500,cursor:"pointer",transition:"all 0.18s",whiteSpace:"nowrap"}}
              onMouseEnter={e=>{e.currentTarget.style.background="#07c16014";e.currentTarget.style.color="#07c160";e.currentTarget.style.borderColor="#07c16044";}}
              onMouseLeave={e=>{e.currentTarget.style.background="none";e.currentTarget.style.color=C.textMuted;e.currentTarget.style.borderColor=C.borderLight;}}>
              <span style={{fontSize:13}}>💬</span> 加入群聊
            </button>}
            {isLocalPreview
              ? <button type="button" onClick={()=>setShowUserCenter(true)} title="打开本地个人中心预览"
                  style={{display:"flex",alignItems:"center",height:30,padding:"0 10px",border:`1px solid ${C.borderLight}`,borderRadius:16,color:C.textMuted,background:C.card,fontSize:12,fontWeight:600,whiteSpace:"nowrap",cursor:"pointer"}}>
                  本地免登录
                </button>
              : authChecking
                ? <span title="正在确认登录状态" aria-label="正在确认登录状态"
                    style={{width:32,height:32,display:"grid",placeItems:"center",border:`2px solid ${C.borderLight}`,borderRadius:"50%",color:C.textDim,fontSize:12}}>
                    ···
                  </span>
              : <button onClick={()=>user?setShowUserCenter(true):login(currentReturnTo())}
              style={{display:"flex",alignItems:"center",padding:0,border:`2px solid ${user?"#a5b4fc":C.borderLight}`,borderRadius:"50%",background:"none",cursor:"pointer",transition:"border-color 0.18s",width:32,height:32,overflow:"hidden",flexShrink:0}}
              onMouseEnter={e=>{e.currentTarget.style.borderColor=user?"#6366f1":"#94a3b8";}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor=user?"#a5b4fc":C.borderLight;}}>
              {user
                ? <UserAvatar user={user} size={28}/>
                : <span style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center"}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>
              }
              </button>}
            <button onClick={()=>{setShowBriefing(false);setMobileMenuOpen(o=>!o);}} className="hamburger-btn" aria-label={mobileMenuOpen?"关闭菜单":"打开菜单"} aria-expanded={mobileMenuOpen} aria-controls="site-mobile-menu"
              style={{display:"none",flexDirection:"column",gap:5,background:"none",border:"none",cursor:"pointer",padding:6}}>
              <span style={{display:"block",width:22,height:2,background:mobileMenuOpen?C.accent:C.textMuted,borderRadius:2,transition:"all 0.25s",transform:mobileMenuOpen?"rotate(45deg) translateY(7px)":"none"}}/>
              <span style={{display:"block",width:22,height:2,background:mobileMenuOpen?C.accent:C.textMuted,borderRadius:2,transition:"all 0.25s",opacity:mobileMenuOpen?0:1}}/>
              <span style={{display:"block",width:22,height:2,background:mobileMenuOpen?C.accent:C.textMuted,borderRadius:2,transition:"all 0.25s",transform:mobileMenuOpen?"rotate(-45deg) translateY(-7px)":"none"}}/>
            </button>
          </div>
        </div>
        {/* Mobile dropdown menu */}
        {mobileMenuOpen&&(
          <MobileNavigation activeTab={activeTab} onNavigate={switchTab} onClose={()=>setMobileMenuOpen(false)} onCommunity={()=>{window.dispatchEvent(new Event("wise-community:opening"));setShowBriefing(true);}}/>
        )}
      </header>

      {/* ── Content ── */}
      <main className="wt-legacy-main" style={{maxWidth:1440,margin:"0 auto",padding:isMobile?"16px 12px 80px":"36px 20px 100px"}}>
        <div key={activeTab} className="tab-content">

        {/* ════ WATCHLIST ════ */}
        {activeTab==="watchlist"&&(
          <>
            <SectionHeader title="我的自选" subtitle={favorites.length>0?`共 ${favorites.length} 只基金`:"还没有自选"} color={C.orange}/>
            {favorites.length===0 ? (
              <WatchlistEmpty onGo={()=>switchTab("nasdaq")}/>
            ) : (
              <>
                {nasdaq.filter(f=>favorites.includes(f.code)).length>0&&(
                  <Reveal delay={0}><div style={{marginBottom:28}}>
                    <SectionHeader title="纳指被动" color={C.accent}/>
                    <DataTable columns={passiveColsF} data={nasdaqM.filter(f=>favorites.includes(f.code))} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>
                  </div></Reveal>
                )}
                {sp500M.filter(f=>favorites.includes(f.code)).length>0&&(
                  <Reveal delay={0.05}><div style={{marginBottom:28}}>
                    <SectionHeader title="标普500被动" color={C.cyan}/>
                    <DataTable columns={passiveColsF} data={sp500M.filter(f=>favorites.includes(f.code))} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>
                  </div></Reveal>
                )}
                {activeM.filter(f=>favorites.includes(f.code)).length>0&&(
                  <Reveal delay={0.1}><div style={{marginBottom:28}}>
                    <SectionHeader title="美股主动" color={C.purple}/>
                    <DataTable columns={activeColsF} data={activeM.filter(f=>favorites.includes(f.code))} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>
                  </div></Reveal>
                )}
                {etfsM.filter(f=>favorites.includes(f.code)).length>0&&(
                  <Reveal delay={0.15}><div style={{marginBottom:28}}>
                    <SectionHeader title="场内ETF" color={C.orange}/>
                    <DataTable columns={etfColsF} data={etfsM.filter(f=>favorites.includes(f.code))} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>
                  </div></Reveal>
                )}
              </>
            )}
          </>
        )}

        {/* ════ OVERVIEW ════ */}
        {activeTab === "overview" && pathname === "/" && <h1 className="wt-sr-only">{HOME_SEO.heading}</h1>}
        {activeTab==="overview"&&window.location.pathname!=="/indices"&&<PlatformOverview
          sentiment={sentiment} datasets={datasets} funds={[...nasdaqM.map(row=>({...row,_category:'nasdaq'})),...sp500M.map(row=>({...row,_category:'sp500'})),...activeM.map(row=>({...row,_category:'active'}))]}
          etfs={etfsM} favorites={favorites} fxQuote={fxQuote}
          analysis={<MarketSentimentRow sentiment={sentiment} isMobile={isMobile}/>}
          holdings={<div className="wt-home-reference-grid"><ReferenceHoldingsCard indexKey="NDX"/><ReferenceHoldingsCard indexKey="SPX"/><ReferenceHoldingsCard indexKey="DJI"/></div>}
        />}
        {activeTab==="overview"&&window.location.pathname==="/indices"&&(
          <>
            <h1 className="wt-sr-only">{INDEX_OVERVIEW_SEO.heading}</h1>
            {[["nasdaq","纳指被动"],["sp500","标普被动"],["active","主动基金"],["etfs","场内ETF"]].map(([key,label])=>(
              <DataStatusBanner key={key} dataset={datasets[key]} label={label}/>
            ))}
            <DataStatusBanner dataset={sentimentDataset} label="市场概览与情绪"/>
            <a href="/learn/etf" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:18,marginBottom:isMobile?20:28,padding:isMobile?"16px 18px":"17px 24px",border:`1px solid ${C.border}`,borderRadius:12,background:C.card,color:C.text,textDecoration:"none"}}>
              <span style={{fontSize:isMobile?12:13,lineHeight:1.8}}><strong style={{color:C.accent}}>ETF 学习</strong><span style={{marginLeft:12}}>从 ETF 是什么，到纳指100与标普500，先弄清楚自己买的是什么。</span></span>
              <span style={{fontSize:12,color:C.accent,fontWeight:750,whiteSpace:"nowrap"}}>开始阅读 →</span>
            </a>
            {/* Stat row */}
            <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr 1fr":"repeat(5,1fr)",gap:isMobile?10:16,marginBottom:isMobile?20:36}}>
              {[
                {label:"纳指100",value:formatPercent(sentiment?.ndx_price?.returns?.yr1,{digits:2}),sub:`近一年${sentiment?.ndx_price?.as_of?` · ${sentiment.ndx_price.as_of}`:""}`,color:C.accent},
                {label:"标普500",value:formatPercent(sentiment?.spx_price?.returns?.yr1,{digits:2}),sub:`近一年${sentiment?.spx_price?.as_of?` · ${sentiment.spx_price.as_of}`:""}`,color:C.cyan},
                {label:"主动基金均值",value:formatPercent(activeRollingStats.average,{digits:1}),sub:`近一年 · ${activeRollingStats.sampleCount}/${activeRollingStats.totalCount}只`,color:C.purple},
                {label:"ETF最高溢价",value:highestPremium?formatPercent(highestPremium.premium,{digits:2}):"—",sub:highestPremium?`${highestPremium.code} · 相对最新净值`:"暂无有效样本",color:C.orange},
                {label:"监控总数",value:String(totalFunds),sub:`${openFunds}只场外可申购 · ${etfsM.length}只场内`,color:C.green},
              ].map((s,i)=><StatCard key={s.label} {...s} index={i}/>)}
            </div>

            {/* ── 市场情绪指标 ── */}
            <MarketSentimentRow sentiment={sentiment} isMobile={isMobile}/>

            {/* ── 综合市场温度 + 历史PE参考 ── */}
            <div style={{display:"grid", gridTemplateColumns:isMobile?"1fr":"1fr 1fr", gap:isMobile?12:20, marginBottom:isMobile?16:28}}>
              <MarketTemperature sentiment={sentiment} isMobile={isMobile}/>
              <PEHistoryReference pe={sentiment?.pe} nqPe={sentiment?.nasdaq_pe} isMobile={isMobile}/>
            </div>

            {/* Charts */}
            <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr 1fr",gap:isMobile?12:20,marginBottom:isMobile?16:28}}>
              <Reveal delay={0.05}>
                <Card style={{padding:"24px 26px"}}>
                  <div style={{fontSize:14,fontWeight:700,color:C.text,marginBottom:4}}>纳指 vs 标普 · 月度收益</div>
                  <div style={{fontSize:12,color:C.textDim,marginBottom:6}}>最近12个完整自然月 · 美元价格收益{datasets.monthly.asOf?` · 截至 ${datasets.monthly.asOf}`:""}</div>
                  {monthlyMtd?.status!=="unavailable"&&monthlyMtd&&<div style={{fontSize:11,color:C.orange,marginBottom:12}}>本月 MTD（未完结）：纳指 {formatPercent(monthlyMtd.nasdaq,{digits:2})} · 标普 {formatPercent(monthlyMtd.sp500,{digits:2})}</div>}
                  <DataStatusBanner dataset={datasets.monthly} label="月度收益"/>
                  {monthlyReturns.length===0?(
                    <div style={{height:220,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:13}}>暂无可用月度收益</div>
                  ):(
                    <DeferredChart height={220}>
                      {chartComponents => {
                        const { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, Legend, Bar } = chartComponents;
                        return (
                          <ResponsiveContainer width="100%" height={220}>
                            <BarChart data={monthlyReturns} barGap={3} barCategoryGap="25%">
                              <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                              <XAxis dataKey="month" tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false}/>
                              <YAxis tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false} unit="%"/>
                              <Tooltip content={<ChartTooltip/>}/>
                              <ReferenceLine y={0} stroke={C.border}/>
                              <Legend wrapperStyle={{fontSize:11,paddingTop:12}}/>
                              <Bar dataKey="nasdaq" name="纳斯达克100" fill={C.accent} radius={[4,4,0,0]}/>
                              <Bar dataKey="sp500"  name="标普500"    fill={C.cyan}   radius={[4,4,0,0]}/>
                            </BarChart>
                          </ResponsiveContainer>
                        );
                      }}
                    </DeferredChart>
                  )}
                </Card>
              </Reveal>

              <Reveal delay={0.1}>
                <Card style={{padding:"24px 26px"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
                    <div>
                      <div style={{fontSize:14,fontWeight:700,color:C.text}}>场内ETF溢价走势</div>
                      <div style={{fontSize:12,color:C.textDim,marginTop:2}}>同日收盘价与净值 · 最多 90 个交易日{premHistMeta.asOf?` · 截至 ${premHistMeta.asOf}`:""}</div>
                    </div>
                    <select value={selETF} onChange={e=>setSelETF(e.target.value)}
                      style={{background:C.bg,border:`1px solid ${C.border}`,color:C.text,borderRadius:8,padding:"5px 10px",fontSize:12,outline:"none",cursor:"pointer"}}>
                      {etfs.map(e=><option key={e.code} value={e.code}>{e.code} {e.name}</option>)}
                    </select>
                  </div>
                  {(premHistMeta.status==="stale"||premHistMeta.status==="partial")&&(
                    <div style={{fontSize:11,color:C.orange,margin:"6px 0 10px"}}>
                      历史存档，非实时折溢价。
                    </div>
                  )}
                  {premHistLoading?(
                    <div style={{height:220,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:13}}>
                      正在加载真实溢价率数据…
                    </div>
                  ):premHistMeta.status==="error"?(
                    <div style={{height:220,display:"flex",alignItems:"center",justifyContent:"center",color:C.red,fontSize:13}}>
                      历史溢价数据加载失败
                    </div>
                  ):premHist.length===0?(
                    <div style={{height:220,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:13}}>
                      暂无历史数据
                    </div>
                  ):(
                  <DeferredChart height={220}>
                    {chartComponents => {
                      const { ResponsiveContainer, AreaChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Area } = chartComponents;
                      return (
                        <ResponsiveContainer width="100%" height={220}>
                          <AreaChart data={premHist} margin={{top:16,right:0,left:0,bottom:0}}>
                            <defs>
                              <linearGradient id="premGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%"  stopColor={C.orange} stopOpacity={0.18}/>
                                <stop offset="95%" stopColor={C.orange} stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                            <XAxis dataKey="date" tickFormatter={date=>date.slice(5)} tick={{fill:C.textDim,fontSize:10}} axisLine={false} tickLine={false}/>
                            <YAxis tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false} unit="%"/>
                            <ReferenceLine y={1.5} stroke={C.orange} strokeDasharray="3 3" label={{value:"警戒线",fill:C.orange,fontSize:10,position:"right"}}/>
                            <Tooltip content={<ChartTooltip/>}/>
                            <Area type="monotone" dataKey="premium" name="溢价率" stroke={C.orange} fill="url(#premGrad)" strokeWidth={2} dot={false}/>
                          </AreaChart>
                        </ResponsiveContainer>
                      );
                    }}
                  </DeferredChart>
                  )}
                  {!premHistLoading && premHist.length>0 && <ClosingReading points={premHist} meta={premHistMeta} quote={etfs.find(e=>e.code===selETF)}/>}
                </Card>
              </Reveal>
            </div>

            {/* ── 指数实时点位 + 走势 ── */}
            <IndexPriceRow sentiment={sentiment} aiInsight={aiInsight} aiLoading={aiLoading} isMobile={isMobile}/>

            {/* Index History */}
            <IndexHistoryCard/>

            {/* ── 标普500 + 纳指100 PE历史走势图 ── */}
            <PEHistoryChart peHistory={peHistory} currentPE={sentiment?.pe?.pe} currentNQPE={sentiment?.nasdaq_pe?.pe} isMobile={isMobile}/>

            {/* FX Analysis */}
            <FXAnalysisCard/>

            {/* Top 5 */}            <Reveal delay={0.08}>
              <SectionHeader title="近一年涨幅 TOP 5 · 主动型" color={C.purple}/>
              <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr 1fr":"repeat(5,1fr)",gap:isMobile?10:16,marginBottom:36}}>
                {topPerf.map((f,i)=>(
                  <Card key={f.code} style={{padding:isMobile?"14px 16px":"20px 22px",position:"relative",overflow:"hidden"}}>
                    <div style={{position:"absolute",top:-10,right:-10,fontSize:80,fontWeight:900,color:C.accent+(i===0?"10":"07"),lineHeight:1,userSelect:"none"}}>
                      {i+1}
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:8}}>
                      {i===0&&<span style={{fontSize:10,background:C.accent+"18",color:C.accent,padding:"1px 7px",borderRadius:10,fontWeight:700}}>TOP</span>}
                      <span style={{fontSize:11,color:C.textDim,fontFamily:"monospace"}}>{f.code}</span>
                    </div>
                    <div style={{fontSize:13,fontWeight:600,color:C.text,marginBottom:14,lineHeight:1.4,paddingRight:40,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{f.name}</div>
                    <div style={{fontSize:28,fontWeight:800,color:f.rolling_1y>=0?C.green:C.red,letterSpacing:-0.5,marginBottom:6}}>{formatPercent(f.rolling_1y,{digits:2})}</div>
                    <div style={{height:3,borderRadius:2,background:C.borderLight,overflow:"hidden",marginBottom:8}}>
                      <div style={{height:"100%",width:`${Math.min(Math.abs(f.rolling_1y)/Math.max(maxRolling,1)*100,100)}%`,background:`linear-gradient(90deg,${f.rolling_1y>=0?C.green:C.red},${f.rolling_1y>=0?C.green:C.red}80)`,borderRadius:2}}/>
                    </div>
                    <div style={{fontSize:11,color:C.textDim}}>截至 {f.nav_date||"最新净值日"} · 规模 {f.scale??"—"}亿 · 限额 {f.daily_limit||"待确认"}</div>
                  </Card>
                ))}
              </div>
            </Reveal>

            {/* ETF warning */}
            <Reveal delay={0.1}>
              <SectionHeader title="场内ETF溢价预警" subtitle="价格与净值跨日时为估算。日期错位的记录不参与预警和排行。" color={C.orange}/>
              <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr 1fr":"repeat(4,1fr)",gap:isMobile?10:16}}>
                {premiumOrder(etfsM,"desc").map(e=>{
                  const view = etfPremiumView(e,{warningAt:1,dangerAt:3});
                  const prem = view.available&&view.alignment!=="misaligned"?view.value:null;
                  const barColor = view.canAlert&&prem>3?C.red:view.canAlert&&prem>2?"#ff6b35":view.canAlert&&prem>1?C.orange:C.green;
                  return (
                  <Card key={e.code} style={{padding:isMobile?"14px 16px":"18px 22px",borderColor:view.canAlert&&prem>3?`${C.red}40`:view.canAlert&&prem>2?`#ff6b3530`:C.border}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                      <div>
                        <div style={{fontSize:11,color:C.textDim,fontFamily:"monospace",marginBottom:4}}>{e.code}</div>
                        <div style={{fontSize:13,fontWeight:600,color:C.text}}>{e.name}</div>
                        <div style={{fontSize:11,color:C.textDim,marginTop:2}}>{e.tracking_index}</div>
                      </div>
                      <PremiumBadge row={e}/>
                    </div>
                    {/* Premium meter — 仅在溢价可用时展示 */}
                    {prem!=null&&<div style={{marginBottom:12}}>
                      <div style={{position:"relative",height:6,borderRadius:3,background:C.borderLight,overflow:"hidden"}}>
                        <div style={{height:"100%",width:`${Math.min(Math.max(prem/4*100,0),100)}%`,background:`linear-gradient(90deg,${C.green},${barColor})`,borderRadius:3,transition:"width 0.6s ease"}}/>
                      </div>
                      <div style={{display:"flex",justifyContent:"space-between",marginTop:3}}>
                        {["0%","1%","2%","3%","4%+"].map(t=><span key={t} style={{fontSize:9,color:C.textDim}}>{t}</span>)}
                      </div>
                    </div>}
                    <div style={{display:"flex",gap:14,flexWrap:"wrap"}}>
                      <div><div style={{fontSize:10,color:C.textDim,marginBottom:1}}>近1年</div><div style={{fontSize:13,fontWeight:700,color:(e.rolling_1y??0)>=0?C.green:C.red}}>{formatPercent(e.rolling_1y,{digits:2})}</div></div>
                      <div><div style={{fontSize:10,color:C.textDim,marginBottom:1}}>规模</div><div style={{fontSize:13,fontWeight:600}}>{e.scale??"—"}亿</div></div>
                      <div><div style={{fontSize:10,color:C.textDim,marginBottom:1}}>当日成交</div><div style={{fontSize:13,fontWeight:600}}>{e.turnover_cny_100m??e.volume??"—"}亿</div></div>
                      {e.fee_rate!=null&&<div><div style={{fontSize:10,color:C.textDim,marginBottom:1}}>费率</div><div style={{fontSize:13,fontWeight:600,color:C.textMuted}}>{e.fee_rate}%</div></div>}
                      {e.track_error!=null&&<div><div style={{fontSize:10,color:C.textDim,marginBottom:1}}>跟踪误差</div><div style={{fontSize:13,fontWeight:600,color:e.track_error>1?C.orange:C.textMuted}}>{e.track_error}%</div></div>}
                    </div>
                    <div style={{fontSize:10,color:C.textDim,marginTop:9,lineHeight:1.5}}>{view.basisLabel} · 价格 {view.quoteAsOf?String(view.quoteAsOf).slice(0,16).replace("T"," "):"待更新"} · 净值 {view.referenceAsOf||"待更新"}</div>
                  </Card>
                  );
                })}
              </div>
            </Reveal>
          </>
        )}

        {activeTab==="onchain"&&<DeferredPage compact><OnchainStocksPage/></DeferredPage>}

        {/* ════ NASDAQ ════ */}
        {activeTab==="nasdaq"&&(
          <Reveal>
            <FundListHeader title="纳斯达克100基金对比" kind="nasdaq" count={filterData(nasdaqM).length} timestamp={datasets.nasdaq.asOf} market={{...sentiment,fx:{rate:usdcny}}} onFavorites={()=>openUserCenter('favorites')} onCompare={openComparison} compareCount={compareList.length}/>
            <DataStatusBanner dataset={datasets.nasdaq} label="纳指被动基金"/>
            <FundListToolbar search={<SearchBar value={search} onChange={setSearch} color={C.accent}/>} status={<StatusFilterBar value={statusFilter} onChange={setStatusFilter} color={C.accent}/>} quality={<QualityFilterBar value={qualityFilters} onChange={toggleQualityFilter} color={C.accent}/>} onSettings={()=>setColumnSettings(true)}/>
            {datasets.nasdaq.status===DATASET_STATE.LOADING?<SkeletonTable rows={8} cols={9}/>:<><DataTable columns={passiveColsF} data={sortData(filterData(nasdaqM))} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>{filterData(nasdaqM).length===0&&<EmptyResult query={search}/>}</>}
            <FundListNotes/>
            <AcInfoBox/>
          </Reveal>
        )}

        {/* ════ SP500 ════ */}
        {activeTab==="sp500"&&(
          <Reveal>
            <FundListHeader title="标普500基金对比" kind="sp500" count={filterData(sp500M).length} timestamp={datasets.sp500.asOf} market={{...sentiment,fx:{rate:usdcny}}} onFavorites={()=>openUserCenter('favorites')} onCompare={openComparison} compareCount={compareList.length}/>
            <DataStatusBanner dataset={datasets.sp500} label="标普被动基金"/>
            <FundListToolbar search={<SearchBar value={search} onChange={setSearch} color={C.accent}/>} status={<StatusFilterBar value={statusFilter} onChange={setStatusFilter} color={C.accent}/>} quality={<QualityFilterBar value={qualityFilters} onChange={toggleQualityFilter} color={C.accent}/>} onSettings={()=>setColumnSettings(true)}/>
            {datasets.sp500.status===DATASET_STATE.LOADING?<SkeletonTable rows={8} cols={9}/>:<><DataTable columns={passiveColsF} data={sortData(filterData(sp500M))} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>{filterData(sp500M).length===0&&<EmptyResult query={search}/>}</>}
            <FundListNotes/>
            <AcInfoBox/>
          </Reveal>
        )}

        {/* ════ ACTIVE ════ */}
        {activeTab==="active"&&(
          <Reveal>
            <FundListHeader title="美股主动基金对比" kind="active" count={filterData(activeM).length} timestamp={datasets.active.asOf} market={{...sentiment,fx:{rate:usdcny}}} onFavorites={()=>openUserCenter('favorites')} onCompare={openComparison} compareCount={compareList.length}/>
            <DataStatusBanner dataset={datasets.active} label="主动基金"/>
            <FundListToolbar search={<SearchBar value={search} onChange={setSearch} color={C.accent}/>} status={<StatusFilterBar value={statusFilter} onChange={setStatusFilter} color={C.accent}/>} quality={<QualityFilterBar value={qualityFilters} onChange={toggleQualityFilter} color={C.accent}/>} onSettings={()=>setColumnSettings(true)}/>
            {datasets.active.status===DATASET_STATE.LOADING?<SkeletonTable rows={8} cols={8}/>:<><DataTable columns={activeColsF} data={sortData(filterData(activeM),"fund")} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>{filterData(activeM).length===0&&<EmptyResult query={search}/>}</>}
            <FundListNotes/>
          </Reveal>
        )}

        {activeTab==="guide"&&(
          <Reveal>
            <PurchasePath fundsByIndex={{NDX:nasdaqM,SPX:sp500M,DJI:[]}} etfs={etfsM} fundStatusByIndex={{NDX:datasets.nasdaq.status,SPX:datasets.sp500.status}} etfStatus={datasets.etfs.status}><GuideTab isMobile={isMobile} resourcesOnly/></PurchasePath>
          </Reveal>
        )}

        {/* ════ ETF ════ */}
        {activeTab==="etf"&&(
          <Reveal>
            <FundListHeader title="场内 ETF 对比" kind="etf" count={etfResults.length} timestamp={datasets.etfs.asOf} market={{...sentiment,fx:{rate:usdcny}}} onFavorites={()=>openUserCenter('favorites')} onCompare={openComparison} compareCount={compareList.length}/>
            <DataStatusBanner dataset={datasets.etfs} label="场内ETF"/>
            <FundListToolbar search={<SearchBar value={search} onCompositionEnd={event=>{
              const text = event.currentTarget.value;
              recordEtfResult('search', event.isTrusted && text.trim() && etfSelection(etfIndex, text));
            }} onChange={(text,event)=>{
              setSearch(text);
              recordEtfResult('search', event?.isTrusted && !event.nativeEvent.isComposing && text.trim() && etfSelection(etfIndex, text));
            }} color={C.accent}/>} status={
              <div className="pm-status-filters etf-index-filter" role="group" aria-label="跟踪指数">
                {[['all','全部'],['nasdaq','纳指 100'],['sp500','标普 500']].map(([id,label])=>
                  <button type="button" key={id} aria-pressed={etfIndex===id} onClick={event=>{
                    if (id === etfIndex) return;
                    setEtfIndex(id);
                    recordEtfResult('filter', event.isTrusted && etfSelection(id, search));
                  }}>{label}</button>)}
              </div>
            } onSettings={compactEtfTable?undefined:()=>setColumnSettings(true)} viewAction={isMobileEtfList&&<MarketTableViewButton compact={compactEtfTable} onClick={()=>setShowFullEtfTable(full=>!full)}/>}/>
            {datasets.etfs.status===DATASET_STATE.LOADING?<SkeletonTable rows={8} cols={compactEtfTable?2:8}/>:<>
              <PremiumRanks rows={etfResults} hrefFor={productHref} historical={datasets.etfs.status===DATASET_STATE.STALE}
                compareList={compareList} onCompare={toggleCompare} onHistory={(code,event)=>{
                  chooseHistory(code, 'rank', event);
                  document.getElementById('premium-history-picker')?.focus({preventScroll:true});
                  document.getElementById('premium-history-picker')?.parentElement.scrollIntoView({block:'start'});
                }}/>
              {compactEtfTable
                ? <MobileMarketTable rows={sortData(etfResults,"etf")} hrefFor={productHref} nameLabel="ETF" metricLabel="参考折溢价" metricKey="premium" sortKey={sortKey} sortDirection={sortDir} onSort={handleSort} renderReading={row=><EtfPremiumReading row={row}/>}/>
                : <DataTable columns={etfColsF} data={sortData(etfResults,"etf")} sortKey={sortKey} sortDir={sortDir} onSort={handleSort}/>}
              {etfResults.length===0&&<EmptyResult query={search}/>}
            </>}
            <Card style={{marginTop:24,padding:"24px 26px"}}>
              <div className="wt-history-head">
                <div>
                  <div style={{fontSize:15,fontWeight:700,color:C.text}}>收盘折溢价率（最多 90 个交易日）</div>
                  <div style={{fontSize:12,color:C.textDim,marginTop:2}}>同日收盘价 / 同日净值{premHistMeta.asOf?` · 截至 ${premHistMeta.asOf}`:""}{premHistMeta.source==='reference'?' · 参考快照':premHistMeta.status==='stale'?' · 历史存档':''}</div>
                </div>
                <select id="premium-history-picker" aria-label="历史折溢价产品" value={selETF} onChange={e=>chooseHistory(e.target.value,'list',e)}
                  style={{background:C.bg,border:`1px solid ${C.border}`,color:C.text,borderRadius:8,padding:"5px 12px",fontSize:12}}>
                  {etfs.map(e=><option key={e.code} value={e.code}>{e.code} {e.name}</option>)}
                </select>
              </div>
              {premHistLoading?(
                <div style={{height:280,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:13}}>
                  正在加载真实溢价率数据…
                </div>
              ):premHistMeta.status==="error"?(
                <div style={{height:280,display:"flex",alignItems:"center",justifyContent:"center",color:C.red,fontSize:13}}>
                  历史溢价数据加载失败
                </div>
              ):premHist.length===0?(
                <div style={{height:280,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontSize:13}}>
                  暂无历史数据
                </div>
              ):(
              <DeferredChart height={280}>
                {chartComponents => {
                  const { ResponsiveContainer, AreaChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Area } = chartComponents;
                  return (
                    <ResponsiveContainer width="100%" height={280}>
                      <AreaChart data={premHist} margin={{top:20,right:0,left:0,bottom:0}}>
                        <defs>
                          <linearGradient id="premGrad2" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor={C.orange} stopOpacity={0.2}/>
                            <stop offset="95%" stopColor={C.orange} stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" stroke={C.borderLight} vertical={false}/>
                        <XAxis dataKey="date" tickFormatter={date=>date.slice(5)} tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false}/>
                        <YAxis tick={{fill:C.textDim,fontSize:11}} axisLine={false} tickLine={false} unit="%" domain={["auto","auto"]}/>
                        <ReferenceLine y={1.5} stroke={C.orange} strokeDasharray="3 3" label={{value:"1.5%",fill:C.orange,fontSize:10,position:"right"}}/>
                        <ReferenceLine y={3} stroke={C.red} strokeDasharray="3 3" label={{value:"3%",fill:C.red,fontSize:10,position:"right"}}/>
                        <Tooltip content={<ChartTooltip/>}/>
                        <Area type="monotone" dataKey="premium" name="溢价率" stroke={C.orange} fill="url(#premGrad2)" strokeWidth={2} dot={{r:2,fill:C.orange,strokeWidth:0}}/>
                      </AreaChart>
                    </ResponsiveContainer>
                  );
                }}
              </DeferredChart>
              )}
              {!premHistLoading && premHist.length>0 && <ClosingReading points={premHist} meta={premHistMeta} quote={etfs.find(e=>e.code===selETF)}/>}
            </Card>
          </Reveal>
        )}

        </div>
      </main>

      {/* ── Compare Bar & Modal ── */}
      <CompareBar
        list={compareList}
        onOpen={openComparison}
        onRemove={code=>setCompareList(p=>p.filter(f=>f.code!==code))}
        onClear={()=>setCompareList([])}
      />
      {columnSettings&&<Dialog title="列表显示字段" className="pm-columns-dialog" onClose={()=>setColumnSettings(false)}><p>默认展示全部字段；调整仅影响当前列表显示。</p><div className="pm-columns-grid">{(activeTab==='active'?activeCols:activeTab==='etf'?etfCols:passiveCols).filter(col=>col.key!=='_act').map(col=><label key={col.key}><input type="checkbox" checked={!hiddenColumns.includes(col.key)} disabled={['code','name'].includes(col.key)} onChange={()=>setHiddenColumns(previous=>previous.includes(col.key)?previous.filter(key=>key!==col.key):[...previous,col.key])}/>{col.label}</label>)}</div><button className="pm-button" onClick={()=>setHiddenColumns([])}>恢复全部字段</button></Dialog>}
      {showCompare&&compareList.length>=2&&(
        <CompareModal list={compareList} seenCloses={seenCloses} onClose={()=>setShowCompare(false)}/>
      )}

      {["overview","guide","lazy"].includes(activeTab)&&(
        <BackToTop visible={showBackToTop} offset={compareList.length>0?84:32}/>
      )}

      {previewProduct&&<Suspense fallback={null}><ProductPreview type={previewProduct.type} code={previewProduct.code} onClose={()=>setPreviewProduct(null)}/></Suspense>}

      {/* ── Footer ── */}
      <footer className="wt-retired-footer" style={{background:"#fff",borderTop:`1px solid ${C.border}`}}>
        <div style={{maxWidth:1440,margin:"0 auto",padding:isMobile?"32px 16px 24px":"56px 40px 48px",display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr auto auto",gap:isMobile?"32px":"60px 80px"}}>
          <div style={{maxWidth:340}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
              <img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="32" height="32" alt=""/>
              <WiseWordmark/>
            </div>
            <p style={{fontSize:14,color:C.textMuted,lineHeight:1.85,marginBottom:10}}>
              中国投资者的美股ETF与QDII基金追踪平台，覆盖纳斯达克100、标普500被动指数及主动型QDII基金，提供费率对比、溢价监控与申购状态追踪。
            </p>
            <p style={{fontSize:12,color:C.textDim}}>wise-etf.com</p>
          </div>

          <div style={{minWidth:180}}>
            <div style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:20}}>快速导航</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"14px 24px"}}>
              {FOOTER_NAV_ITEMS.map(tab=>tab.href
                ? <a key={tab.id} href={tab.href} className="footer-link" style={{fontSize:14,color:C.textMuted,textDecoration:"none",lineHeight:"20px",height:20}}>{tab.label}</a>
                : <button key={tab.id} onClick={()=>switchTab(tab.id)} className="footer-link" style={{background:"none",border:"none",padding:0,fontSize:14,color:C.textMuted,cursor:"pointer",textAlign:"left",transition:"color 0.15s,transform 0.15s",lineHeight:"20px",height:20}}>{tab.label}</button>
              )}
            </div>
          </div>

          <div style={{minWidth:160}}>
            <div style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:20}}>其他</div>
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              {[
                {label:"投资主站",   href:withMainSiteAttribution("https://www.wise-invest.org/", typeof window === "undefined" ? "/" : currentReturnTo()),  icon:"🌐"},
                {label:"VIP",        href:"https://vip.wise-invest.org/",   icon:"👑"},
                {label:"CHAIN",      href:"https://chain.wise-invest.org/", icon:"📈"},
                {label:"CRYPTO",     href:"https://crypto.wise-invest.org/",icon:"◈"},
              ].map(l=>(
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer"
                  className="footer-link"
                  style={{fontSize:14,color:C.textMuted,textDecoration:"none",display:"flex",alignItems:"center",gap:8,transition:"color 0.15s,transform 0.15s",lineHeight:"20px",height:20}}>
                  <span style={{fontSize:14,lineHeight:"20px"}}>{l.icon}</span>{l.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div style={{borderTop:`1px solid ${C.border}`}}/>
        <div style={{maxWidth:1440,margin:"0 auto",padding:isMobile?"14px 16px":"18px 40px",display:"flex",justifyContent:"center",flexDirection:"column",alignItems:"center",gap:5}}>
          <div style={{fontSize:12,color:C.textDim}}>© 2026 wise-etf.com · All rights reserved</div>
          <div style={{fontSize:12,color:C.textDim}}>仅提供信息参考，不构成任何投资建议</div>
        </div>
      </footer>

      <style>{`
        *{box-sizing:border-box}

        /* Tab content */
        @keyframes fadeInUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
        .tab-content{animation:fadeInUp 0.4s cubic-bezier(0.25,0.46,0.45,0.94) both}

        /* StatCard stagger */
        @keyframes cardIn{from{opacity:0;transform:translateY(16px) scale(0.98)}to{opacity:1;transform:translateY(0) scale(1)}}
        .stat-card{animation:cardIn 0.45s cubic-bezier(0.25,0.46,0.45,0.94) both}

        /* Status pulse */
        @keyframes statusPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.5;transform:scale(1.4)}}

        /* Premium alert */
        @keyframes premiumAlert{0%,100%{opacity:1}60%{opacity:0.6}}

        /* Table */
        .table-row{transition:background 0.15s,border-left 0.15s}

        /* Footer links */
        .footer-link:hover{color:${C.text} !important;transform:translateX(3px)}

        /* Skeleton */
        @keyframes skeletonPulse{0%,100%{opacity:1}50%{opacity:0.45}}

        /* Compare bar slide up */
        @keyframes slideUp{from{transform:translateY(100%);opacity:0}to{transform:translateY(0);opacity:1}}

        /* Crash reason panel */
        @keyframes fadeSlideIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}

        /* Scrollbar */
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:${C.bg}}
        ::-webkit-scrollbar-thumb{background:${C.border};border-radius:3px}
        ::-webkit-scrollbar-thumb:hover{background:${C.textDim}}

        @media(max-width:900px){
          .wt-retired-header nav{flex:1;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}
          .wt-retired-header nav::-webkit-scrollbar{display:none}
          .wt-retired-header nav button,.wt-retired-header nav a{padding:0 11px;font-size:13px}
        }
        @media(max-width:600px){
          .wt-retired-header nav{display:none}
          .hamburger-btn{display:flex !important}
        }

        @media(max-width:768px){
          html,body{overflow-x:clip;max-width:100vw}
          /* 表格单元格紧凑 */
          .table-row td{padding:9px 10px !important;font-size:12px !important;white-space:nowrap}
          table thead th{padding:9px 10px !important;font-size:10px !important}
          /* StatCard 字号缩小 */
          .stat-card{padding:16px 14px !important;border-radius:14px !important}
          /* 卡片圆角收小 */
          .lift-card{border-radius:14px !important}
          /* 搜索框与筛选条换行 */
          .search-filter-row{flex-direction:column}
        }
      `}</style>
    </div>
  );
}
