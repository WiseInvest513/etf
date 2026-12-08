import { useId } from 'react';
import { beijingTime, compactUsd } from './crypto-model.js';
import { freshAt } from './market-model.js';
import { useCryptoResource } from './useCryptoResource.js';
import { coinLiquidation, finiteNumber, fundingDirection, fundingText, interestText } from './derivatives-model.js';

const VENUES = [{ exchange: 'OKX', icon: '/crypto/exchanges/okx.jpeg' }, { exchange: 'Bybit', icon: '/crypto/exchanges/bybit.jpeg' }];

export default function AssetDerivatives({ symbol, liquidation, failed }) {
  const resource = useCryptoResource(`derivatives?symbol=${symbol}`);
  const heading = useId();
  const liq = coinLiquidation(liquidation, symbol);
  const rows = resource.data?.data?.rows || [];
  return <section className="cad-section cad-derivatives" aria-labelledby={heading} aria-busy={resource.loading}>
    <header><h3 id={heading}>资金费率与未平仓量</h3><span className="cad-note">USDT 永续</span></header>
    <div className="cad-contract-head" aria-hidden="true"><span>交易所</span><span>资金费率 · 预估</span><span>未平仓名义价值</span></div>
    {VENUES.map(venue => {
      const row = rows.find(item => item.exchange === venue.exchange);
      const fundingStale = row?.funding_stale || Boolean(resource.error) || !freshAt(row?.funding_as_of, 300);
      const oiStale = row?.oi_stale || Boolean(resource.error) || !freshAt(row?.oi_as_of, 300);
      return <article key={venue.exchange} className="cad-contract" aria-label={`${venue.exchange} ${symbol} USDT 永续合约`}>
        <div className="cad-venue"><img src={venue.icon} width="24" height="24" alt="" /><strong>{venue.exchange}</strong></div>
        <div className="cad-contract-value"><span className="cad-contract-mobile-label">资金费率 · 预估</span><strong>{fundingText(row?.funding_rate)}</strong><small>{finiteNumber(row?.interval_hours) ? `每 ${row.interval_hours} 小时` : '周期待确认'}{fundingStale && row?.funding_as_of ? ' · 延迟' : ''}</small><span>{fundingDirection(row?.funding_rate)}</span></div>
        <div className="cad-contract-value"><span className="cad-contract-mobile-label">未平仓名义价值</span><strong>{interestText(row?.open_interest)}{finiteNumber(row?.open_interest) && <small> {row.oi_currency}</small>}</strong><small>{finiteNumber(row?.oi_coin) ? `${interestText(row.oi_coin)} ${symbol}` : '持仓量待更新'}{oiStale && row?.oi_as_of ? ' · 延迟' : ''}</small><span>{row?.oi_basis || '等待公开数据'}</span></div>
        <p className="cad-contract-time">{row?.funding_as_of ? <>费率 {beijingTime(row.funding_as_of)} · 持仓 {beijingTime(row.oi_as_of)}<br />{fundingStale ? '原定结算' : '预计结算'} {row.funding_at ? beijingTime(row.funding_at) : '待确认'}（北京）</> : resource.loading ? '正在读取公开合约数据…' : '本交易所数据暂不可用'}{row?.fetch_failed && ' · 更新失败，保留快照'}</p>
      </article>;
    })}
    {resource.loading && <p className="cad-note" role="status">正在更新合约快照…</p>}
    {(resource.error || resource.data?.status === 'stale') && <div className="cad-news-status"><p className="cad-note" role="status">部分数据暂未更新，请以标注时点为准。</p><button className="cad-link" onClick={resource.refresh}>重试</button></div>}
    <div className="cad-liquidation-context">
      <div><span>{symbol} · 24h 清算</span><strong>{compactUsd(liq?.total_usd)}</strong></div>
      {liq ? <><p>多单 {compactUsd(liq.long_usd)}<span>空单 {compactUsd(liq.short_usd)}</span></p><p className="cad-note">EquationNews 已覆盖场所 · {beijingTime(liq.as_of)}（北京）{failed || !freshAt(liq.as_of, 900) ? ' · 延迟快照' : ''}</p></> : <p className="cad-note">当前快照未提供该币种的完整清算明细。</p>}
    </div>
    <details className="cad-derivatives-help"><summary>这些指标怎么看<span aria-hidden="true">＋</span></summary><dl>
      <div><dt>资金费率</dt><dd>永续合约多空双方定期支付的费用。正值由多方支付，负值由空方支付；这里是下次结算的预估，实际费率可能变化，不是年化收益率。</dd></div>
      <div><dt>未平仓量（OI）</dt><dd>尚未平仓的合约规模，包含多空双方。名义价值还受价格影响，不是新增资金或净流入，也不能单独判断多空方向。</dd></div>
      <div><dt>结合价格与清算</dt><dd>价格看涨跌，费率看持仓成本，OI 看未平仓规模，清算看已发生的强平。当前展示 OI 快照，尚不提供 OI 增减趋势或交易信号。</dd></div>
      <div><dt>统计范围</dt><dd>只展示这两家交易所的 {symbol} USDT 永续合约。OKX 为美元名义价值，Bybit 使用单边持仓价值、单位 USDT，不作美元等值换算；两项不相加为全市场。清算来自另一份已覆盖场所的滚动 24h 统计。</dd></div>
    </dl><div className="cad-derivative-sources"><a href="https://www.okx.com/docs-v5/en/#public-data-rest-api-get-funding-rate" target="_blank" rel="noopener noreferrer">OKX 数据口径 ↗</a><a href="https://bybit-exchange.github.io/docs/v5/market/tickers" target="_blank" rel="noopener noreferrer">Bybit 数据口径 ↗</a></div></details>
  </section>;
}
