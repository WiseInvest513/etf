import { useMemo, useRef, useState } from 'react';
import { Dialog, Panel } from '../platform/PlatformUI.jsx';
import { formatPercent } from '../data/model.js';
import { beijingTime, compactUsd } from './crypto-model.js';
import { changeClass, freshAt } from './market-model.js';
import { ASSET_FILTERS, selectMarketRows, sparklinePath, supplyText, tokenPrice } from './market-table-model.js';

const EMPTY_ROWS = [];
const PAGE_SIZE = 50;
const COLUMNS = [['rank', '#'], ['price_usd', '价格 / USD'], ['change_1h_pct', '1h'], ['change_24h_pct', '24h'], ['change_7d_pct', '7d'], ['market_cap_usd', '市值'], ['volume_24h_usd', '24h 成交额'], ['circulating_supply', '流通量']];

function CoinIcon({ row }) {
  const [failed, setFailed] = useState(false);
  return <span className="ca-icon" aria-hidden="true">{row.icon_url && !failed
    ? <img src={row.icon_url} alt="" width="26" height="26" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : row.symbol.slice(0, 1)}</span>;
}

function Trend({ row }) {
  const path = sparklinePath(row.sparkline_7d);
  return path ? <svg className={`ca-trend ${changeClass(row.change_7d_pct)}`} viewBox="0 0 110 34" role="img" aria-label={`${row.symbol} 7日相对走势`}><title>7 日相对走势 · 采样数据</title><path d={path} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" /></svg> : <span className="cm-muted">—</span>;
}

export default function MarketAssetTable({ data, loading }) {
  const rows = data?.universe || EMPTY_ROWS;
  const [category, setCategory] = useState('all'), [query, setQuery] = useState('');
  const [sort, setSort] = useState({ field: 'market_cap_usd', direction: 'desc' });
  const [page, setPage] = useState(0), [selected, setSelected] = useState(null);
  const anchor = useRef(null);
  const tableViewport = useRef(null);
  const filtered = useMemo(() => selectMarketRows(rows, { category, query, ...sort }), [rows, category, query, sort]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)), currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const current = selected ? rows.find(row => row.id === selected) : null;
  const resetScroll = () => { if (tableViewport.current) tableViewport.current.scrollTop = 0; };
  const order = field => { setSort(previous => ({ field, direction: previous.field === field && previous.direction === 'desc' ? 'asc' : 'desc' })); setPage(0); resetScroll(); };
  const changePage = value => { setPage(value); resetScroll(); anchor.current?.scrollIntoView({ block: 'start', behavior: 'instant' }); };
  const heading = (field, label) => <th key={field} scope="col" aria-sort={sort.field === field ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}><button onClick={() => order(field)}>{label}<span aria-hidden="true">{sort.field === field ? sort.direction === 'asc' ? '↑' : '↓' : '↕'}</span></button></th>;
  return <div className="ca-anchor" ref={anchor}>
    <Panel title="币种观察" className="ca-panel" action={<span className="ca-count">全部币种 · {rows.length.toLocaleString()} 个 · 每分钟更新</span>}>
      <div className="ca-toolbar"><div className="cm-controls ca-categories" role="group" aria-label="币种分类">{ASSET_FILTERS.map(([key, label]) => <button key={key} aria-pressed={category === key} onClick={() => { setCategory(key); setPage(0); resetScroll(); }}>{label}</button>)}</div><label className="ca-search"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.7" /><path d="m15 15 5 5" stroke="currentColor" strokeWidth="1.7" /></svg><input className="wt-input" type="search" aria-label="搜索币种代码或名称" placeholder="搜索代码或名称" value={query} maxLength={80} onChange={e => { setQuery(e.target.value); setPage(0); resetScroll(); }} /></label></div>
      <div className="ca-table-scroll" ref={tableViewport} role="region" aria-label="全部币种行情表，可横向滚动" tabIndex={0}><table className="ca-table"><thead><tr>{heading(...COLUMNS[0])}<th scope="col">币种</th>{COLUMNS.slice(1).map(([key, label]) => heading(key, label))}<th scope="col">7 日走势</th></tr></thead><tbody>
        {visible.map(row => <tr key={row.id}><td className="ca-rank">{row.rank ?? '—'}</td><th scope="row"><button className="ca-asset" onClick={() => setSelected(row.id)} aria-label={`查看 ${row.symbol} 详情`}><CoinIcon row={row} /><b>{row.symbol}</b><span title={row.name}>{row.name}</span></button></th><td className="ca-price" title={`报价时间 ${beijingTime(row.as_of, { full: true })}`}>{tokenPrice(row.price_usd)}{row.as_of && !freshAt(row.as_of, 300) && <small>延迟</small>}</td>{['change_1h_pct', 'change_24h_pct', 'change_7d_pct'].map(field => <td key={field} className={changeClass(row[field])}>{formatPercent(row[field])}</td>)}<td>{compactUsd(row.market_cap_usd)}</td><td>{compactUsd(row.volume_24h_usd)}</td><td className="ca-supply">{supplyText(row.circulating_supply)} <small>{row.symbol}</small>{row.max_supply > 0 && row.circulating_supply !== null && row.circulating_supply <= row.max_supply && <span className="ca-supply-bar" role="img" aria-label={`流通占最大供应量 ${(row.circulating_supply / row.max_supply * 100).toFixed(1)}%`}><i style={{ width: `${row.circulating_supply / row.max_supply * 100}%` }} /></span>}</td><td><Trend row={row} /></td></tr>)}
        {!visible.length && <tr><td colSpan={10} className="cm-empty">{loading ? '正在获取币种行情…' : rows.length ? '未找到符合条件的币种，试试其他名称或分类。' : '币种行情暂不可用，请稍后刷新。'}</td></tr>}
      </tbody></table></div>
      <div className="ca-footer"><span>{filtered.length ? `${currentPage * PAGE_SIZE + 1}–${Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} / ${filtered.length} 个币种` : '0 个币种'}<small>{data?.as_of ? `更新于 ${beijingTime(data.as_of)}` : '等待更新'} · USD · 7日走势为采样曲线</small></span><nav aria-label="币种列表分页"><button className="wt-button" disabled={!currentPage} onClick={() => changePage(currentPage - 1)}>上一页</button><span>{currentPage + 1} / {pageCount}</span><button className="wt-button" disabled={currentPage >= pageCount - 1} onClick={() => changePage(currentPage + 1)}>下一页</button></nav></div>
    </Panel>
    {current && <Dialog className="ca-dialog" title={`${current.symbol} · ${current.name}`} onClose={() => setSelected(null)}><p className="cm-main-value">{tokenPrice(current.price_usd)}</p><div className="ca-detail-trend"><Trend row={current} /></div><dl className="cm-stats cm-stats-three">{[['1h', 'change_1h_pct'], ['24h', 'change_24h_pct'], ['7d', 'change_7d_pct']].map(([label, field]) => <div key={field}><dt>{label}</dt><dd className={changeClass(current[field])}>{formatPercent(current[field])}</dd></div>)}</dl><dl className="cm-stats"><div><dt>市值</dt><dd>{compactUsd(current.market_cap_usd)}</dd></div><div><dt>24h 成交额</dt><dd>{compactUsd(current.volume_24h_usd)}</dd></div><div><dt>流通量</dt><dd>{supplyText(current.circulating_supply)} {current.symbol}</dd></div><div><dt>最大供应量</dt><dd>{supplyText(current.max_supply)}</dd></div></dl><p className="cm-source">报价时间 · {beijingTime(current.as_of, { full: true })}{!freshAt(current.as_of, 300) ? ' · 数据延迟' : ''}</p></Dialog>}
  </div>;
}
