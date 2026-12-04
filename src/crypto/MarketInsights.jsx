import { useMemo, useState } from 'react';
import { Dialog, Panel } from '../platform/PlatformUI.jsx';
import { formatPercent } from '../data/model.js';
import { beijingTime, compactUsd, priceText } from './crypto-model.js';
import { changeClass, freshAt, isNumber } from './market-model.js';
import { analyzeMarket, compareAssets, nativeAssets, PERFORMANCE_GROUPS } from './market-analysis-model.js';

const percent = n => isNumber(n) ? `${n.toFixed(1)}%` : '—';
const difference = n => isNumber(n) ? `${n > 0 ? '+' : ''}${n.toFixed(2)} pp` : '—';

function SampleDetails({ selection, period, onClose, onNews }) {
  const [page, setPage] = useState(0);
  const rows = [...selection.rows].sort((a, b) => (b.difference ?? b.change) - (a.difference ?? a.change));
  const visible = rows.slice(page * 20, (page + 1) * 20);
  return <Dialog className="ci-dialog" title={`${selection.title} · ${rows.length} 个币种`} onClose={onClose}><p>{period} · 原生资产市值前500中的有效样本。相对 BTC 使用涨跌幅差，单位百分点。</p><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>币种</th><th>价格</th><th>{period}</th><th>相对 BTC</th><th>动态</th></tr></thead><tbody>{visible.map(row => <tr key={row.id}><th scope="row">{row.symbol}</th><td>{priceText(row.price_usd)}</td><td className={changeClass(row.change)}>{formatPercent(row.change)}</td><td className={changeClass(row.difference)}>{difference(row.difference)}</td><td><button className="wt-text-button" onClick={() => { onClose(); onNews(row.symbol); }}>快讯</button></td></tr>)}</tbody></table></div>{!rows.length && <p>当前没有符合条件的币种。</p>}<div className="ci-pagination"><button disabled={page === 0} onClick={() => setPage(page - 1)}>上一页</button><span>{page + 1} / {Math.max(1, Math.ceil(rows.length / 20))}</span><button disabled={(page + 1) * 20 >= rows.length} onClick={() => setPage(page + 1)}>下一页</button></div></Dialog>;
}

export function MarketStructure({ resource, onNews }) {
  const [period, setPeriod] = useState('24h'), [selection, setSelection] = useState(null);
  const result = useMemo(() => analyzeMarket(resource.data, { period, failed: Boolean(resource.error) }), [resource.data, resource.error, period]);
  const maxCount = Math.max(1, ...result.buckets.map(bucket => bucket.rows.length));
  return <Panel title="Wise 盘面拆解" className="ci-structure" action={<div className="cm-controls" role="group" aria-label="盘面观察周期">{['24h', '7d'].map(key => <button key={key} aria-pressed={period === key} onClick={() => { setPeriod(key); setSelection(null); }}>{key}</button>)}</div>}>
    {!result.available ? <p className="ci-note">{resource.loading && !resource.data ? '正在读取盘面数据…' : `有效样本不足或行情延迟，暂不生成盘面统计。已收到 ${result.valid}/${result.total} 个有效报价。`}</p> : <>
      <div className="ci-summary"><span>样本中位涨跌 <b className={changeClass(result.median)}>{formatPercent(result.median)}</b></span><span>上涨覆盖面 <b>{percent(result.upShare)}</b></span><span>跑赢 BTC <b>{percent(result.outperformShare)}</b></span><small>原生资产 · 有效 {result.valid}/{result.total}</small></div>
      <div className="ci-structure-grid"><div><h3>涨跌分布 <small>点选区间查看币种</small></h3><div className="ci-histogram">{result.buckets.map(bucket => <button key={bucket.key} aria-label={`${bucket.label}：${bucket.rows.length} 个币种`} onClick={() => setSelection({ title: bucket.label, rows: bucket.rows })}><b>{bucket.rows.length}</b><span className="ci-bar-area"><i className={`ci-bar ci-${bucket.tone}`} style={{ height: `${bucket.rows.length / maxCount * 100}%` }} /></span><small>{bucket.label}</small></button>)}</div></div>
      <div><h3>上涨有没有扩散？ <small>按原生资产市值分组</small></h3><table className="ci-cohorts"><thead><tr><th>分组</th><th>中位涨跌</th><th>上涨占比</th></tr></thead><tbody>{result.cohorts.map(cohort => <tr key={cohort.key}><th><button onClick={() => setSelection({ title: `${cohort.label} · 第 ${cohort.key} 名`, rows: cohort.rows })}>{cohort.label} <small>{cohort.key} 名 · {cohort.rows.length}/{cohort.total}</small></button></th><td className={changeClass(cohort.median)}>{formatPercent(cohort.median)}</td><td>{percent(cohort.upShare)}</td></tr>)}</tbody></table></div></div>
      <div className="ci-screeners" aria-label="强弱筛选">{PERFORMANCE_GROUPS.map(group => { const rows = result.rows.filter(row => row.symbol !== 'BTC' && row.performance === group.key); return <button key={group.key} disabled={!isNumber(result.benchmark)} title={group.description} onClick={() => setSelection({ title: group.label, rows })}><span>{group.label}</span><b>{isNumber(result.benchmark) ? rows.length : '—'}</b><span aria-hidden="true">↗</span></button>; })}</div>
      <p className="ci-note">仅统计5分钟内的有效报价，已排除 {result.excluded} 个缺失或延迟样本。“抗跌”不等于上涨；持平及与 BTC 涨幅相同的币种不进入四类筛选。<span>快照 {beijingTime(result.asOf)}</span></p>
    </>}
    {selection && <SampleDetails key={`${period}-${selection.title}`} selection={selection} period={period} onClose={() => setSelection(null)} onNews={onNews} />}
  </Panel>;
}

export function AssetComparison({ resource }) {
  const rows = nativeAssets(resource.data?.data?.universe), btc = rows.find(row => row.symbol === 'BTC');
  const [leftId, setLeft] = useState(null), [rightId, setRight] = useState(null);
  const left = rows.find(row => row.id === leftId) || btc, right = rows.find(row => row.id === rightId) || rows.find(row => row.symbol === 'ETH');
  const stale = Boolean(resource.error) || resource.data?.status !== 'fresh' || !freshAt(resource.data?.data?.as_of, 300);
  const compared = compareAssets(left, right, btc, { failed: stale });
  const metrics = [
    ['价格 / USD', row => priceText(row?.price_usd)],
    ['24h 涨跌', row => formatPercent(row?.change_24h_pct)],
    ['7d 涨跌', row => formatPercent(row?.change_7d_pct)],
    ['24h 相对 BTC', (_, index) => difference(compared.relative[index])],
    ['市值', row => compactUsd(row?.market_cap_usd)],
    ['24h 成交额 / 市值', (_, index) => percent(compared.turnover[index])],
  ];
  return <Panel title="币种对照" className="ci-compare" action={<span className="ci-note">默认观察 BTC / ETH</span>}>
    <div className="ci-compare-selects">{[[left, setLeft, '左侧对照币种'], [right, setRight, '右侧对照币种']].map(([selected, setter, label]) => <label key={label}><span>{label}</span><select className="wt-input" aria-label={label} value={selected?.id || ''} onChange={event => setter(event.target.value)}>{!rows.length && <option value="">等待币种</option>}{rows.map(row => <option key={row.id} value={row.id}>{row.symbol} · {row.name}</option>)}</select></label>)}</div>
    <table className="ci-comparison-table"><thead><tr><th>指标</th><th>{left?.symbol || '—'}</th><th>{right?.symbol || '—'}</th></tr></thead><tbody>{metrics.map(([label, format]) => <tr key={label}><th>{label}</th>{[left, right].map((row, i) => <td key={i}>{format(row, i)}</td>)}</tr>)}</tbody></table>
    <p className="ci-compare-result">{isNumber(compared.difference) ? compared.difference === 0 ? '两者 24h 涨跌幅相同。' : `${right.symbol} 过去 24h ${compared.difference > 0 ? '跑赢' : '跑输'} ${left.symbol} ${Math.abs(compared.difference).toFixed(2)} 个百分点。` : '报价缺失或延迟，暂停比较结论。'}</p>
    <p className="ci-note">成交额 / 市值用于观察交易活跃度，不代表资金净流入。{stale || [left, right].some(row => !freshAt(row?.as_of, 300)) ? '当前为延迟快照。' : ''}<span>{left?.symbol} {beijingTime(left?.as_of)} · {right?.symbol} {beijingTime(right?.as_of)}</span></p>
  </Panel>;
}

export function LiquidationReading({ liquidation, failed }) {
  const [open, setOpen] = useState(false);
  const day = liquidation?.periods?.['24h'];
  const valid = !failed && freshAt(liquidation?.as_of, 900) && isNumber(day?.total_usd) && day.total_usd > 0 && isNumber(day.long_usd) && isNumber(day.short_usd);
  const longShare = valid ? day.long_usd / day.total_usd * 100 : null;
  return <><button className="wt-text-button" onClick={() => setOpen(true)}>口径与解读</button>{open && <Dialog className="ci-dialog" title="清算数据 · 口径与解读" onClose={() => setOpen(false)}>
    <h3>爆仓数据怎么看？</h3>
    {valid && <p>滚动 24h 内，{longShare >= 50 ? '多单' : '空单'}被强平的金额更多{isNumber(liquidation.change_24h_pct) ? `；清算总额较前一个 24h ${liquidation.change_24h_pct >= 0 ? '增加' : '减少'} ${Math.abs(liquidation.change_24h_pct).toFixed(1)}%` : ''}。这描述已经发生的杠杆平仓，无法单独判断下一步价格方向。</p>}
    <p>常说的“全网爆仓”是已覆盖交易场所的合约强平汇总，未必覆盖全部平台。多单清算通常伴随下跌压力，空单清算通常伴随上涨挤压；清算金额不等于资金流出，也不是市场全部亏损。1h、4h、24h 是相互重叠的滚动窗口，不能相加。</p>
    <h3>明细覆盖范围</h3><p>表格金额统一以万美元显示，悬停可查看美元金额。明细可能包含股票、商品等代币化合约，不一定覆盖汇总全部金额。每行右侧色条表示该资产的多单与空单清算占比。</p>
    <p className="cm-source">更新于 {beijingTime(liquidation?.as_of, { full: true })}{!valid ? ' · 数据缺失或延迟，暂停解读' : ''}</p>
  </Dialog>}</>;
}
