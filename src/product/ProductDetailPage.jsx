import { referenceReading } from './premium-reference.js';
import { PeerReading } from './PremiumInsights.jsx';
import { trackEtf } from '../tools/tool-events.js';
import WiseWordmark from "../platform/WiseWordmark.jsx";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import catalog from "../../catalog/products.v1.json";
import {
  agencyChannel,
  buildProductDescription,
  categoryLabel,
  extractProductRows,
  findProductRow,
  mergeProductData,
  productApiPath,
  productRoute,
  subscriptionState,
} from "./product-detail-model.js";
import { productResearchFor } from "./product-research.js";
import { productSeoTitle, SITE_ORIGIN } from "../seo/seo-content.js";
import { productBreadcrumb, productCategoryPath } from "../seo/product-breadcrumb.js";
import { productEvidence } from "../seo/product-evidence.js";
import { beijingTime } from "../crypto/crypto-model.js";
import { etfPremiumView } from "../data/model.js";
import { emptyHistoryCopy, historyEventsFromPayload, splitHistoryChannels } from "../data/subscription-history.js";
import {useMonitoringSnapshots} from './useMonitoringSnapshots.js';
import {useRiskSnapshots,drawdownTitle} from './useRiskSnapshots.js';
import {benchmarkFor,estimateForProduct,holdingsForProduct} from './monitoring-model.js';
import {AssetPanel,HoldingsPanel,ProductSummary} from './ProductMonitoringPanels.jsx';
import "./product-detail.css";
import './product-monitoring.css';

const CloseHistoryPanel = lazy(() => import("./CloseHistoryPanel.jsx"));
const SubscriptionHistoryChart = lazy(() => import("./SubscriptionHistoryChart.jsx"));

const SHARE_IMAGE = `${SITE_ORIGIN}/@Wise%20%E6%8A%95%E8%B5%84%E6%9C%89%E6%9C%AF%20(2).png`;

const hasNumber = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

const number = (value, digits = 2) => {
  if (!hasNumber(value)) return "—";
  const parsed = Number(value);
  return parsed.toFixed(digits);
};

const signedPercent = (value) => {
  if (!hasNumber(value)) return "—";
  const parsed = Number(value);
  return `${parsed > 0 ? "+" : ""}${parsed.toFixed(2)}%`;
};

const metricTone = (value) => {
  if (!hasNumber(value)) return "neutral";
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed === 0) return "neutral";
  return parsed > 0 ? "up" : "down";
};

function upsertMeta(selector, attributes) {
  let node = document.head.querySelector(selector);
  if (!node) {
    node = document.createElement("meta");
    document.head.appendChild(node);
  }
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
}

function useProductMetadata(product, research) {
  useEffect(() => {
    if (!product || !research) return undefined;
    const { description } = research;
    const title = productSeoTitle(product);
    const url = `${SITE_ORIGIN}${productRoute(product)}`;
    document.title = title;
    upsertMeta('meta[name="description"]', { name: "description", content: description });
    upsertMeta('meta[property="og:title"]', { property: "og:title", content: title });
    upsertMeta('meta[property="og:description"]', { property: "og:description", content: description });
    upsertMeta('meta[property="og:type"]', { property: "og:type", content: "website" });
    upsertMeta('meta[property="og:url"]', { property: "og:url", content: url });
    upsertMeta('meta[property="og:image"]', { property: "og:image", content: SHARE_IMAGE });
    upsertMeta('meta[name="twitter:card"]', { name: "twitter:card", content: "summary_large_image" });
    upsertMeta('meta[name="twitter:title"]', { name: "twitter:title", content: title });
    upsertMeta('meta[name="twitter:description"]', { name: "twitter:description", content: description });
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = url;

    let structured = document.head.querySelector(`script[data-wise-product="${product.code}"]`);
    // Keep the prerendered page's board provenance on direct visits.
    // Client-only navigation has product documents but no build snapshot.
    if (!structured) {
      structured = document.createElement("script");
      structured.type = "application/ld+json";
      structured.dataset.wiseProduct = product.code;
      structured.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: title,
        description,
        url,
        isPartOf: { "@type": "WebSite", name: "WiseTicks", url: SITE_ORIGIN },
        breadcrumb: productBreadcrumb(product),
        ...productEvidence(product, research),
      });
      document.head.appendChild(structured);
    }
    return () => structured.remove();
  }, [product, research]);
}

function Metric({ label, value, note, tone = "neutral" }) {
  return (
    <div className="pd-metric">
      <span>{label}</span>
      <strong className={`pd-tone-${tone}`}>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function MobileEtfMarketSummary({ row, premium, loading }) {
  const iopv = premium.source === "iopv";
  const reading=referenceReading(row);
  const hasPremium = reading.available;
  const metricLabel = !hasPremium || premium.value === 0 ? "折溢价" : premium.value < 0 ? "折价率" : "溢价率";
  const historical = premium.kind === "stale" || premium.kind === "misaligned";
  const badge = reading.label;
  const quoteDate = hasNumber(row.market_price) ? row.quote_as_of : null;
  const navDate = hasNumber(row.nav) ? (row.nav_as_of || row.nav_date) : null;
  const differentDates = premium.quoteAsOf !== quoteDate || premium.referenceAsOf !== navDate;
  const showPremiumDates = hasPremium && (iopv || differentDates);
  const change = row.market_change_pct ?? row.change_pct;
  const asOf = (value) => value ? <time dateTime={value}>{beijingTime(value, { full: true })}</time> : "日期待确认";

  return (
    <div className="pd-mobile-market">
      <div className="pd-mobile-market-premium" data-state={historical ? "historical" : hasPremium ? "available" : "unavailable"}>
        <div className="pd-mobile-market-label">
          <span>{metricLabel}</span>
          {!loading && <span className="pd-mobile-market-badge">{badge}</span>}
        </div>
        <strong>{loading ? "读取中…" : hasPremium ? signedPercent(premium.value) : "暂不可用"}</strong>
        {showPremiumDates && (
          <p className="pd-mobile-market-note">
            价格 {asOf(premium.quoteAsOf)} · {iopv ? "IOPV" : "净值"} {asOf(premium.referenceAsOf)}
          </p>
        )}
        <p className="pd-mobile-market-note">
          {iopv ? "以已收录价格与份额参考净值对照" : "按所列价格和净值计算，非实时。分位仅用同日收盘数据。"}
        </p>
      </div>
      <dl className="pd-mobile-market-quotes">
        <div>
          <dt>场内价格</dt>
          <dd className="pd-mobile-market-value">{number(row.market_price, 4)}{hasNumber(row.market_price) && <small> 元</small>}</dd>
          <dd className="pd-mobile-market-note">{asOf(quoteDate)}</dd>
          {hasNumber(change) && <dd className={`pd-mobile-market-note pd-tone-${metricTone(change)}`}>涨跌 {signedPercent(change)}</dd>}
        </div>
        <div>
          <dt>公布净值</dt>
          <dd className="pd-mobile-market-value">{number(row.nav, 4)}{hasNumber(row.nav) && <small> 元</small>}</dd>
          <dd className="pd-mobile-market-note">{asOf(navDate)}</dd>
        </div>
      </dl>
    </div>
  );
}

function subscriptionModel(row) {
  const status = subscriptionState(row);
  if (status === "suspended") return { label: "暂停申购", tone: "down", note: "当前不接受申购" };
  if (status === "limited" || row?.daily_limit) return { label: "限额申购", tone: "warn", note: "额度可能随基金公告调整" };
  if (status === "open") return { label: "开放申购", tone: "up", note: "实际额度以销售渠道为准" };
  return { label: "待确认", tone: "neutral", note: "本次未获取到有效申购状态" };
}

export default function ProductDetailPage({ type, code, embedded=false, initialView='monitor' }) {
  const product = useMemo(
    () => catalog.products.find((item) => item.code === code && item.product_type === type),
    [code, type],
  );
  const [liveRow, setLiveRow] = useState(null);
  const [liveRows, setLiveRows] = useState([]);
  const [dataset, setDataset] = useState({ status: "loading", source: null, asOf: null, error: null });
  const [premiumHistory, setPremiumHistory] = useState({ points: [], status: "loading", source: null, asOf: null });
  const [storedLimits, setLimitHistory] = useState({ payload: null, status: "loading" });
  const [favorite, setFavorite] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("etf-favorites") || "[]");
      return Array.isArray(saved) && saved.includes(code);
    } catch {
      return false;
    }
  });
  const [shareState, setShareState] = useState("idle");
  const [view,setView]=useState(initialView);
  const riskSnapshots=useRiskSnapshots(product?[product.code]:[]);
  const risk=riskSnapshots[product?.code];
  const monitoring=useMonitoringSnapshots();
  const estimate=useMemo(()=>estimateForProduct(product,monitoring),[product,monitoring]);
  const holdings=useMemo(()=>holdingsForProduct(product,monitoring.valuations,{portfolios:monitoring.portfolios}),[product,monitoring.valuations,monitoring.portfolios]);
  const row = useMemo(() => mergeProductData(product, liveRow), [product, liveRow]);
  const related = useMemo(
    () => (product?.related_share_codes || []).map((relatedCode) => catalog.products.find((item) => item.code === relatedCode)).filter(Boolean),
    [product],
  );
  const isEtf = product?.product_type === "etf";
  const selectView = (next, event) => {
    if (event.isTrusted && isEtf && !embedded && next === 'performance' && view !== next) {
      trackEtf('etf_history_view','detail');
    }
    setView(next);
  };
  const research = useMemo(() => embedded ? null : productResearchFor(product, catalog.products), [embedded, product]);
  useEffect(() => {
    if (!research || window.location.hash !== "#product-research") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("product-research")?.scrollIntoView({ behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [research]);
  const alternatives = useMemo(() => {
    if (!product) return [];
    const liveMap = new Map(liveRows.map((item) => [item.code, item]));
    const category = product.categories.find((item) => item !== "funds");
    const candidates = catalog.products.filter((item) => {
      if (item.code === product.code || item.product_type !== product.product_type) return false;
      if (isEtf) return item.tracking_index === product.tracking_index;
      if (product.tracking_index) return item.tracking_index === product.tracking_index;
      return item.categories.includes(category);
    }).map((item) => mergeProductData(item, liveMap.get(item.code)));
    if (isEtf) {
      const ref=referenceReading(liveMap.get(product.code));
      const comparable=item=>{
        const other=referenceReading(item);
        return ref.available && other.available && ref.label===other.label && ref.quote===other.quote &&
          ref.ref===other.ref ? other.value : Infinity;
      };
      return candidates.sort((a,b)=>comparable(a)-comparable(b) || a.code.localeCompare(b.code)).slice(0,4);
    }
    return candidates.sort((a, b) => {
      const order = { open: 0, limited: 1, unknown: 2, suspended: 3 };
      return order[subscriptionState(a)] - order[subscriptionState(b)] || Number(a.fee_rate || Infinity) - Number(b.fee_rate || Infinity);
    }).slice(0, 4);
  }, [isEtf, liveRows, product]);
  useProductMetadata(product, research);

  useEffect(() => {
    if (!product) return undefined;
    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);
    const path = productApiPath(product);
    fetch(path, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        const found = findProductRow(payload, product.code);
        if (!found) throw new Error("产品不在当前数据快照中");
        setLiveRows(extractProductRows(payload));
        setLiveRow(found);
        setDataset({
          status: payload.status || found.data_status || "available",
          source: payload.source || found.source || null,
          asOf: payload.as_of || found.as_of || found.nav_date || found.quote_as_of || null,
          error: null,
        });
      })
      .catch((error) => {
        if (error.name !== "AbortError") setDataset({ status: "reference", source: "catalog", asOf: product.metadata_as_of, error: error.message });
        else if (timedOut) setDataset({ status: "reference", source: "catalog", asOf: product.metadata_as_of, error: "请求超时" });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [product]);

  useEffect(() => {
    if (!product || product.product_type !== "etf") return undefined;
    const controller = new AbortController();
    fetch(`/api/premium_history/${product.code}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        const points = Array.isArray(payload?.data) ? payload.data : [];
        setPremiumHistory({
          code:product.code, points,
          status: payload?.status || (points.length ? "fresh" : "empty"),
          source: payload?.source || null,
          asOf: payload?.as_of || null,
        });
      })
      .catch((error) => {
        if (error.name !== "AbortError") setPremiumHistory({ code:product.code, points: [], status: "error", source: null, asOf: null });
      });
    return () => controller.abort();
  }, [product]);

  useEffect(() => {
    if (!product || product.product_type === "etf") return undefined;
    const controller = new AbortController();
    fetch(`/api/subscription_history/${product.code}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        if (payload?.code && payload.code !== product.code) throw new Error("Unexpected product");
        setLimitHistory({ code:product.code,payload, status: payload?.status || (payload?.data?.length ? "available" : "empty") });
      })
      .catch((error) => {
        if (error.name !== "AbortError") setLimitHistory({ code:product.code,payload: null, status: "error" });
      });
    return () => controller.abort();
  }, [product]);

  if (!product) {
    return (
      <main className="pd-not-found">
        <div><span>404</span><h1>没有找到这个产品</h1><p>请检查基金或 ETF 代码是否正确。</p><a href="/">返回 WiseTicks</a></div>
      </main>
    );
  }

  const subscription = subscriptionModel(row);
  const agency = agencyChannel(row);
  const limitHistory=storedLimits.code===code ? storedLimits : {status:"loading"};
  const limitSplit = splitHistoryChannels(limitHistory.payload);
  const agencyEvents = historyEventsFromPayload(limitHistory.payload, { channel: "agency" });
  const premiumView = isEtf ? etfPremiumView(row, { warningAt: 1.5, dangerAt: 3 }) : null;
  const decision = isEtf
    ? !referenceReading(row).available
      ? { tone: "neutral", title: "溢价暂不可用", text: "先核对场内价格与基金净值日期，再决定是否交易。" }
      : !premiumView.canAlert
        ? { tone: "neutral", title: "当前溢价仅供参考", text: "净值或行情过旧时，不会把这个数字当成高溢价预警。" }
        : premiumView.severity === "danger"
        ? { tone: "down", title: "当前属于高溢价区间", text: "追价可能同时承担指数波动和溢价回落风险，建议先比较同指数产品。" }
        : premiumView.severity === "warning"
          ? { tone: "warn", title: "当前溢价需要留意", text: "购买前应比较其他场内ETF、场外额度以及两侧数据日期。" }
          : { tone: "up", title: "当前未进入高溢价区间", text: "仍需核对实时价格、净值日期、成交量和交易费用。" }
    : subscriptionState(row) === "suspended"
      ? { tone: "down", title: "当前显示暂停申购", text: "可以比较同类可申购基金、场内ETF或链上代币化现货。" }
      : subscriptionState(row) === "limited"
        ? { tone: "warn", title: `当前限额${row.daily_limit ? `：${row.daily_limit}` : ""}`, text: "额度不足时不必反复尝试，可以直接比较同类产品和其他购买路径。" }
        : subscriptionState(row) === "open"
          ? { tone: "up", title: "当前显示开放申购", text: "下单前仍需核对具体销售渠道的单笔与单日累计规则。" }
          : { tone: "neutral", title: "今日申购状态待确认", text: "接口未返回有效状态时，WiseTicks不会把旧额度冒充当前额度。" };
  const canonicalUrl = `${SITE_ORIGIN}${productRoute(product)}`;
  const toggleFavorite = () => {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem("etf-favorites") || "[]"); } catch { saved = []; }
    const next = favorite ? saved.filter((item) => item !== product.code) : [...new Set([...saved, product.code])];
    localStorage.setItem("etf-favorites", JSON.stringify(next));
    setFavorite(!favorite);
    window.dispatchEvent(new Event('wiseticks:favorites-changed'));
  };
  const share = async () => {
    const shareData = { title: `${product.name} · WiseTicks`, text: research?.description || buildProductDescription(product, row), url: canonicalUrl };
    try {
      if (navigator.share) await navigator.share(shareData);
      else await navigator.clipboard.writeText(canonicalUrl);
      setShareState("done");
      window.setTimeout(() => setShareState("idle"), 1800);
    } catch (error) {
      if (error?.name !== "AbortError") setShareState("error");
    }
  };
  const categoryPath = productCategoryPath(product);

  return (
    <div className={`pd-page pm-product-page ${embedded?"pm-embedded":""}`}>
      <header className="pd-nav">
        <a className="pd-brand" href="/" aria-label="返回 WiseTicks 首页"><img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="34" height="34" alt=""/><WiseWordmark/></a>
        <nav><a href={isEtf ? "/etf?sort=premium&direction=desc" : "/tools?view=query&kind=funds"}>{isEtf ? "今日溢价" : "今日额度"}</a><a href={categoryPath}>返回{categoryLabel(product)}</a><a href="/">全部数据</a></nav>
      </header>
      <main className="pd-main">
        {!embedded&&<div className="pm-page-tools"><a className="pm-back-link" href={categoryPath}>← 返回{isEtf?'ETF':'基金'}列表</a><div><button className="pm-button" onClick={toggleFavorite}>{favorite?'★ 已收藏':'☆ 加入自选'}</button><button className="pm-button" onClick={share}>{shareState==='done'?'✓ 链接已复制':shareState==='error'?'复制失败':'↗ 分享产品'}</button></div></div>}
        <ProductSummary product={product} row={row} estimate={estimate} subscription={subscription} embedded={embedded}
          holdingsDate={holdings.asOf} onHistory={() => setView("performance")}
          mobileMarket={isEtf && !embedded ? <MobileEtfMarketSummary row={row} premium={premiumView} loading={dataset.status === "loading"} /> : null} />
        <section className={`pd-status${research ? " pd-status-with-research" : ""}`} data-status={dataset.status}>
          <span className="pd-status-dot" />
          <div><b>{dataset.status === "loading" ? "正在读取每日快照" : dataset.status === "fresh" || dataset.status === "available" ? "每日数据已载入" : dataset.status === "partial" ? "部分数据暂缺" : "正在使用参考资料"}</b>
          <small>{dataset.asOf ? `数据截至 ${dataset.asOf}` : "等待有效数据日期"}{dataset.source ? ` · ${dataset.source==='cache'?'每日数据快照':dataset.source==='reference'?'参考资料':'公开数据'}` : ""}{dataset.error ? ` · ${dataset.error}` : ""}</small></div>
          {research && <a className="pd-research-shortcut" href="#product-research">查看产品解读 ↓</a>}
        </section>

        <div className="pm-tabs" role="tablist" aria-label="产品详情栏目">{[['monitor','📈','持仓与行情'],['assets','🥧','资产与资料'],['performance','📊','表现与历史'],['trading','💳','申购与交易']].map(([key,icon,label])=><button key={key} id={`pm-tab-${embedded?'preview':'page'}-${code}-${key}`} role="tab" tabIndex={view===key?0:-1} aria-controls={`pm-panel-${embedded?'preview':'page'}-${code}`} aria-selected={view===key} onClick={event=>{selectView(key,event);const dialog=event.currentTarget.closest('dialog');if(dialog)dialog.scrollTop=0;}} onKeyDown={event=>{const keys=['monitor','assets','performance','trading'];const index=keys.indexOf(view);const next=event.key==='ArrowRight'?(index+1)%4:event.key==='ArrowLeft'?(index+3)%4:event.key==='Home'?0:event.key==='End'?3:null;if(next!==null){event.preventDefault();selectView(keys[next],event);event.currentTarget.parentElement.children[next].focus({preventScroll:true});const dialog=event.currentTarget.closest('dialog');if(dialog)dialog.scrollTop=0;}}}><span aria-hidden="true">{icon}</span>{label}</button>)}</div>
        <div className="pm-tab-content" role="tabpanel" id={`pm-panel-${embedded?'preview':'page'}-${code}`} aria-labelledby={`pm-tab-${embedded?'preview':'page'}-${code}-${view}`}>
          {view==='monitor'&&<HoldingsPanel model={holdings} estimate={estimate} resource={monitoring} row={row}/>}
          {view==='assets'&&<AssetPanel product={product} row={row} model={holdings} related={related}/>}
        {view==='trading'&&(

        <section className={`pd-decision pd-decision-${decision.tone}`}>
          <div><span>当前判断</span><h2>{decision.title}</h2><p>{decision.text}</p></div>
          <a href={isEtf ? "/etf?sort=premium&direction=desc" : "/tools?view=query&kind=funds"}>查看完整{isEtf ? "溢价榜" : "额度清单"} →</a>
        </section>

        )}
        {view==='trading' && !isEtf && (
          <section className="pd-panel pd-history">
            <div className="pd-section-title"><span>限额是否变化</span><small>暂停、开放和缺档均留空，节假日记录不表示可交易{limitHistory.payload?.as_of ? ` · 截至 ${limitHistory.payload.as_of}` : ""}</small></div>
            {limitHistory.status === "loading" ? (
              <p className="pd-history-copy">正在读取已存档的限额变化…</p>
            ) : limitHistory.status === "error" ? (
              <p className="pd-history-copy">限额历史暂时读不到，本次先不画变化图。</p>
            ) : (
              <Suspense fallback={<p className="pd-history-copy" role="status">正在加载限额图表…</p>}>
                <SubscriptionHistoryChart
                  code={code}
                  caption="东方财富基金接口 · 代销单日限额（元）"
                  points={limitSplit.agency}
                  events={agencyEvents}
                  channel="agency"
                  emptyText={emptyHistoryCopy()}
                />
              </Suspense>
            )}
          </section>
        )}

        {view==='performance' && isEtf && (
          <section className="pd-panel pd-history">
            <Suspense fallback={<p className="pd-history-copy">正在加载历史图表…</p>}>
              <CloseHistoryPanel code={code} quote={liveRow?.code===code ? liveRow : null} history={premiumHistory.code===code ? premiumHistory : {status:'loading'}}/>
            </Suspense>
          </section>
        )}

        {view==='performance' && isEtf && <PeerReading rows={liveRows} code={code} status={dataset.status}/>}
        <a className="pm-learning-link" href="/tools/cost">计算申购费、佣金与溢价成本 →</a>

        {(view==='performance'||view==='trading')&&<section className={`pd-grid pm-legacy-grid pm-view-${view}`}>
          <div className="pd-panel pd-overview">
            <div className="pd-section-title"><span>核心数据</span><small>动态字段按页面标注日期展示</small></div>
            <div className="pd-metrics">
              <Metric label="近一年最大回撤" value={Number.isFinite(risk?.data?.max_drawdown_1y)?`${risk.data.max_drawdown_1y.toFixed(2)}%`:'待更新'} tone="down" note={drawdownTitle(risk)} />
              <Metric label="2025 全年" value={signedPercent(row.annual_return_2025)} tone={metricTone(row.annual_return_2025)} note={row.annual_return_2025_as_of ? `截至 ${row.annual_return_2025_as_of}` : "自然年度累计净值口径"} />
              <Metric label="近一年滚动" value={signedPercent(row.rolling_1y)} tone={metricTone(row.rolling_1y)} note={row.rolling_1y_as_of || row.nav_date || "等待最新净值"} />
              <Metric label={isEtf ? "场内涨跌" : "昨日涨跌"} value={signedPercent(isEtf ? row.market_change_pct ?? row.change_pct : row.day_change)} tone={metricTone(isEtf ? row.market_change_pct ?? row.change_pct : row.day_change)} note={isEtf ? row.quote_as_of || "最新交易日" : row.day_change_as_of || row.nav_date || "最新净值日"} />
              <Metric label="基金规模" value={hasNumber(row.scale) ? `${number(row.scale)} 亿元` : "—"} note={row.scale_as_of ? `报告期 ${row.scale_as_of}` : "低频更新"} />
              <Metric label="运作费率" value={hasNumber(row.fee_rate) ? `${number(row.fee_rate)}%` : "—"} note="管理费与托管费等，以公告为准" />
              <Metric label="跟踪误差" value={hasNumber(row.track_error) && Number(row.track_error) > 0 ? `${number(row.track_error)}%` : "—"} note={row.track_error_as_of ? `披露截至 ${row.track_error_as_of}` : "主动产品通常不适用"} />
            </div>
          </div>

          <aside className="pd-panel pd-route-card">
            <div className="pd-section-title"><span>{isEtf ? "交易信息" : "申购信息"}</span></div>
            {isEtf ? (
              <>
                <Metric label="场内价格" value={hasNumber(row.market_price) ? number(row.market_price, 4) : "—"} note={row.quote_as_of || "等待收盘快照"} />
                <Metric label="最新净值" value={hasNumber(row.nav) ? number(row.nav, 4) : "—"} note={row.nav_as_of || row.nav_date || "等待基金净值"} />
                <Metric label="当日成交" value={hasNumber(row.turnover_cny_100m ?? row.volume) ? `${number(row.turnover_cny_100m ?? row.volume)} 亿元` : "—"} note={row.quote_as_of || "日期待确认"} />
              </>
            ) : (
              <>
                <p className="pd-caliber">申购数字来自东方财富基金接口，属于代销或平台展示口径，不是全部渠道，尤其不能当成直销额度。额度可能滞后，下单前请以基金公告和实际购买渠道为准。</p>
                <Metric label="申购额度" value={agency?.daily_limit || row.daily_limit || subscription.label} tone={subscription.tone} note={agency?.as_of ? `观察日 ${agency.as_of} · ${agency?.source_label || "东方财富基金接口"}` : row.subscription_as_of ? `观察日 ${row.subscription_as_of} · 东方财富基金接口` : "等待有效观察日"} />
                <Metric label="最新净值" value={hasNumber(row.nav) ? number(row.nav, 4) : "—"} note={row.nav_date || "等待最新净值"} />
              </>
            )}
          </aside>
        </section>}

        </div>

        {research && (
          <section className="pd-panel pd-research" id="product-research" aria-labelledby="product-research-heading">
            <h2 id="product-research-heading">{research.title}</h2>
            <div className="pd-research-topics">
              {research.topics.map((topic) => (
                <article key={topic.title}>
                  <h3>{topic.title}</h3>
                  <p>{topic.text}</p>
                  {topic.links.length > 0 && <div className="pd-research-links">
                    {topic.links.map(({ label, href }) => (
                      <a href={href} key={href}>{label} <span aria-hidden="true">{href.startsWith("/") ? "→" : "↗"}</span></a>
                    ))}
                  </div>}
                </article>
              ))}
            </div>
          </section>
        )}
        <section className="pm-learn-product"><span>📚 继续了解这只产品</span><a href={benchmarkFor(product)?.key?`/etf/encyclopedia?index=${benchmarkFor(product).key}`:'/learn/etf'}>认识指数与ETF →</a><a href="/guide">比较购买方式 →</a><a href="/learn/etf">费用、份额与风险 →</a></section>
        {alternatives.length > 0 && <section className="pd-panel pd-alternatives">
          <div className="pd-section-title"><span>{isEtf ? "同指数 ETF 对比" : "同类产品选择"}</span><small>{isEtf?'同日期、同口径的产品优先，日期错位不比价':'优先展示申购状态明确、费率较低的产品'}</small></div>
          <div className="pd-alt-grid">{alternatives.map((item) => {
            const itemStatus = subscriptionModel(item);
            const reading = isEtf ? referenceReading(item) : null;
            return <a href={productRoute(item)} key={item.code}>
              <span>{item.code}</span><h3>{item.name}</h3>
              <div><b>{isEtf ? reading.available ? reading.label+' '+signedPercent(reading.value) : reading.label : itemStatus.label}</b><small>{isEtf ? `费率 ${hasNumber(item.fee_rate) ? `${number(item.fee_rate)}%` : "—"}` : item.daily_limit || `费率 ${hasNumber(item.fee_rate) ? `${number(item.fee_rate)}%` : "—"}`}</small></div>
              {reading?.quote && reading?.ref && <small>{reading.dates}</small>}
            </a>;
          })}</div>
        </section>}

        <footer className="pd-footer">
          <p>数据仅用于信息展示，不构成投资建议。申购额度、净值、场内价格和溢价率可能处于不同披露时点，交易前请以基金公告及销售渠道为准。</p>
          <div className="pd-footer-links"><a href="/tools/cost">计算买入成本</a><a href={isEtf ? "/etf?sort=premium&direction=desc" : "/tools?view=query&kind=funds"}>查看完整清单</a><a href="/onchain">了解链上购买路径</a><a href="/">更多 WiseTicks 数据</a></div>
        </footer>
      </main>
    </div>
  );
}
