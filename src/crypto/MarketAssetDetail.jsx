import { useId, useState } from 'react';
import { Arrow, BrandIcon, Dialog } from '../platform/PlatformUI.jsx';
import { formatPercent } from '../data/model.js';
import { beijingTime, compactUsd } from './crypto-model.js';
import { changeClass, freshAt, newsPath } from './market-model.js';
import { sparklinePath, supplyText, tokenPrice } from './market-table-model.js';
import { assetEventThread, assetNewsFilter, selectAssetNews } from './asset-detail-model.js';
import { useCryptoResource } from './useCryptoResource.js';
import { series } from '../tools/purchase-path-data.js';
import AssetDerivatives from './AssetDerivatives.jsx';
import { getCryptoAssetPage } from './crypto-seo.js';
import './asset-detail.css';

export function AssetTrend({ row }) {
  const path = sparklinePath(row.sparkline_7d);
  return path ? <svg className={`ca-trend ${changeClass(row.change_7d_pct)}`} viewBox="0 0 110 34" preserveAspectRatio="none" role="img" aria-label={`${row.symbol} 7日相对走势`}><title>7 日相对走势 · 采样数据</title><path d={path} fill="none" stroke="currentColor" strokeWidth="1.7" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" /></svg> : <span className="cm-muted">暂无走势数据</span>;
}

function AssetNews({ row, onNews }) {
  const filter = assetNewsFilter(row);
  const feed = useCryptoResource(newsPath(filter));
  const stories = selectAssetNews(feed.data?.data?.items, row);
  const [expanded, setExpanded] = useState(null);
  const thread = assetEventThread(stories, row.symbol);
  const stale = Boolean(feed.error) || feed.data?.status === 'stale';
  return <>
    <section className="cad-section" aria-label={`${row.symbol} 相关动态`} aria-busy={feed.loading}>
      <header><h3>相关动态</h3><button className="cad-link" onClick={() => onNews(filter.query || '', filter.coin || '')}>查看全部<Arrow /></button></header>
      <div className="cad-stories">{stories.slice(0, 2).map(story => <article className="cad-story" key={story.id}>
        <time dateTime={story.published_at} title={`${beijingTime(story.published_at, { full: true })} · 北京时间`}>{beijingTime(story.published_at)}</time>
        <div><button className="cad-story-title" aria-expanded={expanded === story.id} onClick={() => setExpanded(expanded === story.id ? null : story.id)}>{story.title}<span aria-hidden="true">{expanded === story.id ? '−' : '+'}</span></button>
          {expanded === story.id && <div className="cad-story-body"><p>{story.text || story.title}</p><div><span>{story.source}</span><a href={story.source_url || story.url} target="_blank" rel="noopener noreferrer">查看原文<Arrow external /></a></div></div>}
        </div>
      </article>)}</div>
      {!stories.length && <p className="cad-note" role="status">{feed.loading ? '正在读取已收录报道…' : feed.error ? '相关动态暂时无法读取。' : `暂未收录 ${row.symbol} 的相关报道。`}</p>}
      <div className="cad-news-status"><p className="cad-note" role="status">{stale ? '更新暂缓，保留原始报道时间。' : '已收录报道 · 北京时间'}{feed.data?.checked_at && <span title={beijingTime(feed.data.checked_at, { full: true })}> · 检查于 {beijingTime(feed.data.checked_at)}</span>}</p>{stale && <button className="cad-link" onClick={feed.refresh}>重试</button>}</div>
    </section>
    {thread && <section className="cad-section" aria-label="事件脉络">
      <header><h3>事件脉络</h3><span className="cad-note">报道对照</span></header>
      <p className="cad-topic">{thread.title}</p>
      <ol className="cad-timeline">{thread.steps.map(step => <li key={step.id}><time dateTime={step.story.published_at}>{beijingTime(step.story.published_at)}</time><a href={step.story.source_url || step.story.url} target="_blank" rel="noopener noreferrer">{step.label}<Arrow external /></a><p>{step.summary}</p></li>)}</ol>
      <div className="cad-thread-foot"><p className="cad-note">人工归组 · 报道中的身份说法尚待核实</p><button className="cad-link" onClick={() => onNews(thread.query)}>检索后续<Arrow /></button></div>
    </section>}
  </>;
}

function AssetCompare({ row, peer, id }) {
  return <section className="cad-section cad-compare" id={id} aria-label={`${row.symbol} 与 ${peer.symbol} 对照`}>
    <header><h3>同一口径看表现</h3><span className="cad-note">USD</span></header>
    <table><thead><tr><th scope="col">指标</th><th scope="col">{row.symbol}</th><th scope="col">{peer.symbol}</th></tr></thead><tbody>
      {[['24h 涨跌', 'change_24h_pct', formatPercent], ['7d 涨跌', 'change_7d_pct', formatPercent], ['市值', 'market_cap_usd', compactUsd]].map(([label, field, format]) => <tr key={field}><th scope="row">{label}</th>{[row, peer].map(asset => <td key={asset.id} className={field.startsWith('change_') ? changeClass(asset[field]) : undefined}>{format(asset[field])}</td>)}</tr>)}
    </tbody></table>
    <p className="cad-note">{row.symbol} {beijingTime(row.as_of)} · {peer.symbol} {beijingTime(peer.as_of)}{[row, peer].some(asset => !freshAt(asset.as_of, 300)) ? ' · 延迟快照' : ''}</p>
  </section>;
}

export default function MarketAssetDetail({ row, rows = [], liquidation, failed = false, onClose, onNews }) {
  const [compare, setCompare] = useState(false);
  const compareId = useId();
  const peer = rows.find(asset => asset.symbol === (row.symbol === 'BTC' ? 'ETH' : 'BTC') && asset.group === 0);
  const major = ['BTC', 'ETH'].includes(row.symbol);
  const analysisPage = getCryptoAssetPage(row.symbol);
  const openNews = (query, coin) => { onClose(); onNews(query, coin); };
  const supplyShare = row.max_supply > 0 && row.circulating_supply >= 0 && row.circulating_supply != null && row.circulating_supply <= row.max_supply ? row.circulating_supply / row.max_supply * 100 : null;
  return <Dialog className="ca-dialog" title={<span className="cad-identity">{major && <BrandIcon symbol={row.symbol} />}<span>{row.symbol}<small>{row.name}</small></span></span>} onClose={onClose}>
    <div className="cad-body">
      <section className="cad-quote" aria-label="价格与行情">
        <div className="cad-price-line"><p className="cm-main-value">{tokenPrice(row.price_usd)}</p><span className={changeClass(row.change_24h_pct)}>{formatPercent(row.change_24h_pct)}<small>24h</small></span></div>
        <div className="cad-trend-label"><span>近 7 日相对走势</span><span>采样数据</span></div>
        <div className="ca-detail-trend"><AssetTrend row={row} /></div>
        <dl className="cm-stats cm-stats-three">{[['1h', 'change_1h_pct'], ['24h', 'change_24h_pct'], ['7d', 'change_7d_pct']].map(([label, field]) => <div key={field}><dt>{label}</dt><dd className={changeClass(row[field])}>{formatPercent(row[field])}</dd></div>)}</dl>
        <dl className="cm-stats cad-facts"><div><dt>市值</dt><dd>{compactUsd(row.market_cap_usd)}</dd></div><div><dt>24h 成交额</dt><dd>{compactUsd(row.volume_24h_usd)}</dd></div><div><dt>流通量</dt><dd title={`${row.circulating_supply?.toLocaleString() ?? '—'} ${row.symbol}`}>{supplyText(row.circulating_supply)}<small>{row.symbol}</small></dd></div><div><dt>最大供应量</dt><dd title={row.max_supply?.toLocaleString() ?? '未提供'}>{supplyText(row.max_supply)}</dd></div></dl>
        {supplyShare != null && <details className="cad-supply"><summary>流通 / 最大供应量 <span>{supplyShare.toFixed(1)}%</span></summary><div className="cad-supply-track" role="img" aria-label={`流通占最大供应量 ${supplyShare.toFixed(1)}%`}><i style={{ width: `${supplyShare}%` }} /></div><p className="cad-note">相对最大供应量的比例，不代表剩余部分近期解锁。最大供应量未提供时不计算。</p></details>}
        <p className="cad-note cad-quote-time">报价 · {beijingTime(row.as_of, { full: true })}（北京）{failed || !freshAt(row.as_of, 300) ? ' · 延迟快照' : ''}</p>
      </section>
      {analysisPage&&<a className="cad-research-entry" href={analysisPage.path}><span><b>打开 {row.symbol} 深入分析</b><small>多周期 K 线、成交量、关键区域与风险工具</small></span><Arrow/></a>}
      {major && <AssetDerivatives symbol={row.symbol} liquidation={liquidation} failed={failed} />}
      <AssetNews row={row} onNews={openNews} />
      {compare && peer && <AssetCompare row={row} peer={peer} id={compareId} />}
      <nav className="cad-links" aria-label="延伸查看">
        {major && <button className="cad-link" onClick={() => openNews(`${row.symbol} ETF`)}>{row.symbol} ETF 动态<Arrow /></button>}
        {peer && <button className="cad-link" aria-expanded={compare} aria-controls={compareId} onClick={() => setCompare(value => !value)}>{compare ? '收起对照' : `与 ${peer.symbol} 对照`}<Arrow /></button>}
        <a className="cad-link" href={series.crypto} target="_blank" rel="noopener noreferrer">主站加密教程<Arrow external /></a>
      </nav>
    </div>
  </Dialog>;
}
