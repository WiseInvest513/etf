import registry from '../../catalog/crypto-research.v1.json' with { type: 'json' };

export const CRYPTO_ASSET_PAGES = registry.assets;

export function getCryptoAssetPage(symbol) {
  return typeof symbol === 'string' ? CRYPTO_ASSET_PAGES.find(page => page.symbol === symbol.toUpperCase()) : undefined;
}

export function cryptoAssetPageFromPath(pathname) {
  return typeof pathname === 'string' ? CRYPTO_ASSET_PAGES.find(page => page.path === pathname.toLowerCase()) : undefined;
}

export function cryptoAssetFallback(page, navHtml, escape) {
  const asset = escape(page.symbol);
  const pair = `${asset}/USDT`;
  const peers = CRYPTO_ASSET_PAGES.filter(item => item.symbol !== page.symbol)
    .map(item => `<a href="${item.path}">${escape(item.heading)}</a>`).join('');
  return `${navHtml}<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p></section>
    <section><h2>${escape(page.name)}价格与市场观察</h2><p>${escape(page.context)}</p>
    <p>交互行情使用 Binance Spot ${pair} 现货数据，价格以 USDT 计。加载后显示 15 分钟、1 小时、4 小时和日线 K 线，标注北京时间检查时点及历史快照状态。</p>
    <dl><dt>均线位置</dt><dd>EMA10、EMA20、EMA50 和多周期对照中的 EMA200 由对应周期的历史价格计算。均线位置反映价格与历史趋势的关系。</dd><dt>量比与区间位置</dt><dd>最近已收盘 K 线的成交量与此前 20 根均量对比，每个周期有独立样本。区间位置使用近 20 根 K 线最高和最低价。</dd><dt>关键价格区域</dt><dd>根据已收盘 K 线的摆动点、枢轴点、区间回撤与估算成交密集区计算候选区域。成交分布由 OHLCV 估算；POC 表示估算量最多的价位。</dd></dl></section>
    <section><h2>${asset} 永续合约资金与持仓</h2><dl><dt>资金费率</dt><dd>OKX 和 Bybit 的 ${pair} 永续合约下次结算预估费率，正值由多方支付，负值由空方支付。</dd><dt>未平仓量（OI）</dt><dd>尚未平仓的合约规模，名义价值还受价格变化影响。不同交易所的名义价值与统计单位需分别核对。</dd><dt>24 小时清算</dt><dd>EquationNews 已覆盖场所的滚动 24 小时多单、空单清算统计，反映已经发生的强平。</dd></dl>
    <p>具体行情和衍生品数值随公开快照加载，保留各自的数据时点。页面标记数据延迟或缺失；价格区域与历史指标仅供参考，不构成投资建议。</p>
    <div class="links"><a href="https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints">Binance Spot 原始行情口径</a><a href="https://www.okx.com/docs-v5/en/#public-data-rest-api-get-funding-rate">OKX 资金费率口径</a><a href="https://bybit-exchange.github.io/docs/v5/market/tickers">Bybit 合约数据口径</a><a href="https://eqn.news/markets">EquationNews 市场数据</a></div></section>
    <section><h2>继续跟踪 ${asset}</h2><div class="links"><a href="/crypto?coin=${asset}">${asset} 相关快讯</a><a href="/crypto?query=${asset}%20ETF">${asset} ETF 动态</a><a href="/crypto?view=market">加密行情与币种对照</a>${peers}<a href="/tools?view=risk">风险预算计算</a><a href="/tools?view=reward">风险回报比</a><a href="/learn/crypto">加密资产学习</a></div></section>`;
}
