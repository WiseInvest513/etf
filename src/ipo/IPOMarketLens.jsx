import { issueUnit } from './ipo-security.js';
import { IPOArt, IssuerMark } from './IPOIcons.jsx';
import { IPOShare } from './IPOShare.jsx';
import { viewUrl } from './ipo-view.js';
import { useMemo, useState } from 'react';
import { Arrow } from '../platform/PlatformUI.jsx';
import { amount, money, percent } from './ipo-model.js';
import { ipoSourceUrl } from './ipo-seo.js';
import { buildMarketSample, rankMarketRows } from './ipo-market-model.js';
import './ipo-market-lens.css';

const PAGE_SIZE = 5;
const MARKETS = {
  hk: {
    title: '港股发行对比', currency: '港元',
    modes: [
      ['multiple', '公开认购', 'price', 'size'],
      ['first', '首日涨跌', 'price', 'firstClose'],
      ['size', '发行规模', 'price', 'gain'],
      ['gain', '较发行价', 'price', 'close'],
    ],
  },
  cn: {
    title: 'A 股打新对比', currency: '元',
    modes: [
      ['multiple', '申购倍数', 'ballot', 'first'],
      ['premium', '估值差', 'issuePE', 'industryPE'],
      ['first', '首日涨跌', 'price', 'opening'],
      ['ballot', '中签率', 'multiple', 'first'],
    ],
  },
  us: {
    title: '美股定价对比', currency: '美元',
    modes: [
      ['size', '发行规模', 'price', 'quantity'],
      ['price', '发行价', 'quantity', 'size'],
      ['quantity', '发行数量', 'price', 'size'],
      ['first', '首日涨跌', 'price', 'firstClose'],
    ],
  },
};
const LABELS = {
  price: '发行价', quantity: '发行数量', size: '发行规模',
  gain: '较发行价', first: '首日涨跌', firstClose: '首日收盘', close: '收盘价', opening: '开盘涨跌',
  multiple: '申购倍数', ballot: '中签率', issuePE: '发行市盈率', industryPE: '行业市盈率',
};
const SHORT_LABELS = { multiple: '申购', issuePE: '发行 PE', industryPE: '行业 PE', first: '首日', opening: '开盘' };
const GAIN_KEYS = ['first', 'gain', 'opening'];

function displayValue(key, value, record) {
  if (value == null) return '—';
  if (GAIN_KEYS.includes(key) || key === 'premium') return percent(value);
  if (key === 'ballot') return value.toFixed(4) + '%';
  if (key === 'quantity') return amount(value) + (issueUnit(record));
  if (key === 'size') return amount(value);
  if (['multiple', 'issuePE', 'industryPE'].includes(key)) return money(value, '', 2) + ' 倍';
  return money(value);
}

function tone(key, value) {
  if (!GAIN_KEYS.includes(key) || !value) return '';
  return value > 0 ? 'is-up' : 'is-down';
}

function explanation(market, metric, rows, asOf) {
  if (metric==='first') return '按首个交易日收盘相对发行价计算，行情来源见各公司详情。';
  if (market === 'us') {
    const pending = rows.filter(row => row.record.legacyDateUnverified).length;
    return (pending ? pending + ' 条原预计日期待核实。' : '') + '未披露规模时按发行价 × 数量估算。';
  }
  if (metric === 'gain') return asOf ? asOf + ' 收盘价相对发行价的涨跌，仅比较同日行情。' : '暂无同日收盘价可比。';
  if (metric === 'premium') return '估值差按发行市盈率相对行业市盈率计算，负值表示低于行业。';
  if (metric === 'size') return asOf ? '以 ' + asOf + ' 收盘价计算涨跌，缺报价标为“—”。' : '按新上市报告中的发行规模排序，收盘价暂缺。';
  if (market === 'hk') {
    const high = rows.filter(row => row.values.multiple >= 1000).length;
    return (rows.length ? high + ' 家认购达千倍。' : '') + '一手中签率、暗盘价及一手盈亏暂缺可核实来源。';
  }
  if (!rows.length) return '中签率和申购倍数取自网上发行记录。';
  const middle = Math.floor(rows.length / 2);
  const median = (rows[middle].values[metric] + rows[rows.length - middle - 1].values[metric]) / 2;
  return '网上' + LABELS[metric] + '中位数 ' + displayValue(metric, median) + '，按当前板块样本计算。';
}

function restoreSelection(market) {
  try {
    const p = new URLSearchParams(window.location.search);
    if (p.has('metric')) return {metric:p.get('metric'),group:p.get('segment'),ascending:p.get('ascending')==='1',page:Number(p.get('rankPage'))};
    if (window.location.hash !== '#ipo-market-lens') return {};
    return JSON.parse(window.sessionStorage.getItem('ipo-lens-' + market)) || {};
  } catch {
    return {};
  }
}

function MarketComparison({ market, records, snapshot }) {
  const { modes, title, currency } = MARKETS[market];
  const [selection, setSelection] = useState(() => restoreSelection(market));
  const sample = useMemo(() => buildMarketSample(records, market), [market, records]);
  const [metric, label, ...columns] = modes.find(([key]) => key === selection.metric) ?? modes[0];
  const group = sample.groups.some(([name]) => name === selection.group) ? selection.group : '';
  const ascending = selection.ascending === true;
  const { rows, total, asOf } = rankMarketRows(sample, metric, group, ascending);
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const page = Math.min(pages || 1, Number.isSafeInteger(selection.page) && selection.page > 0 ? selection.page : 1);
  const start = (page - 1) * PAGE_SIZE;
  const visible = rows.slice(start, start + PAGE_SIZE);
  const max = rows.reduce((largest, row) => Math.max(largest, Math.abs(row.values[metric])), 0);
  const hasMoney = market !== 'cn' || metric === 'first';
  const groupLabel = market === 'us' ? '交易所' : '板块';
  const sameSource = rows.length && rows.every(row => row.record.sourceUrl === rows[0].record.sourceUrl);
  const sourceUrl = metric==='first' ? null : ipoSourceUrl(metric === 'gain' && rows.length ? rows[0].record.latestPriceSourceUrl
    : market === 'hk' && sameSource ? rows[0].record.sourceUrl : snapshot?.sourceUrl);
  const source = metric==='first' ? '首日行情' : market === 'hk' ? '港交所' : market === 'us' ? 'Nasdaq' : snapshot?.source;
  const select = patch => setSelection({ ...selection, page: 1, ...patch });
  const remember = () => {
    try {
      window.sessionStorage.setItem('ipo-lens-' + market, JSON.stringify({ metric, group, ascending, page }));
    } catch { /* Links still work without storage. */ }
  };

  if (!snapshot && !sample.rows.length) return null;
  return <section className={'ipo-panel ipo-lens ipo-market-' + market} id="ipo-market-lens" aria-labelledby="ipo-lens-title">
    <div className="ipo-lens-heading">
      <h2 id="ipo-lens-title"><IPOArt kind="chart"/>{title}</h2>
      <div role="group" aria-label={title + '指标'} className="ipo-lens-modes">
        {modes.map(([key, name]) => <button type="button" key={key} aria-pressed={key === metric}
          onClick={() => select({ metric: key, ascending: key === 'premium' })}>{name}</button>)}
      </div>
      <select aria-label={title + groupLabel} value={group} onChange={event => select({ group: event.target.value })}>
        <option value="">全部{groupLabel}</option>
        {sample.groups.map(([name, count]) => <option key={name} value={name}>{name} · {count}</option>)}
      </select>
      {visible.length>0 && <IPOShare kind="ranking" rows={visible} start={start} total={rows.length} market={market} metric={metric}
        label={label} columns={columns} group={group} ascending={ascending} asOf={asOf}
        path={()=>viewUrl({metric,segment:group,ascending:ascending ? '1':'',rankPage:page},'ipo-market-lens').href}/>}
    </div>
    <div className="ipo-lens-grid ipo-lens-labels">
      <span aria-live="polite">{rows.length} / {total} 条可比{hasMoney && ' · ' + currency}</span>
      {columns.map(key => <span className="ipo-lens-supplement" key={key}>{LABELS[key]}</span>)}
      <button type="button" onClick={() => select({ ascending: !ascending })}
        aria-label={label + (ascending ? '升序，切换降序' : '降序，切换升序')}>
        {label}{metric === 'multiple' && market === 'hk' ? '倍数' : ''} {ascending ? '↑' : '↓'}
      </button>
    </div>
    {!visible.length && <div className="ipo-lens-empty">
      {group || '当前样本'}暂无可对比的{label}数据。
      {group && <button type="button" onClick={() => select({ group: '' })}>查看全部{groupLabel}</button>}
    </div>}
    {visible.map(({ record, href, values, group: segment }, index) =>
      <a key={href} className="ipo-lens-grid ipo-lens-row" href={href + '#from-market-lens'} onClick={remember}>
        <div className="ipo-lens-company">
          <span aria-hidden="true">{String(start + index + 1).padStart(2, '0')}</span>
          <IssuerMark record={record} compact/><div><strong title={record.name}>{record.name}</strong>
            <small><span>{record.symbol}</span><span>{segment}</span>
              {market === 'us' && metric!=='first' ? record.securityType && <span>{record.securityType}</span>
                : <time dateTime={record.listingDate}>{record.listingDate}</time>}
            </small>
          </div>
        </div>
        {columns.map(key => <span className={'ipo-lens-field ' + tone(key, values[key])} key={key}>
          <span>{SHORT_LABELS[key] || LABELS[key]} </span>{displayValue(key, values[key], record)}
        </span>)}
        <strong className={'ipo-lens-value ' + tone(metric, values[metric])}>
          <span className="wt-sr-only">{label} </span>{displayValue(metric, values[metric], record)}
          <i aria-hidden="true" style={{ width: (max ? Math.abs(values[metric]) / max * 100 : 0) + '%' }}/>
        </strong>
      </a>)}
    <div className="ipo-lens-foot">
      <p>{sourceUrl ? <a href={sourceUrl} target="_blank" rel="noopener noreferrer">{source} <Arrow external/></a> : source}
        {market === 'us' && metric!=='first' && <> / <a href="https://www.sec.gov/edgar/search/" target="_blank" rel="noopener noreferrer">SEC <Arrow external/></a></>}
        {' · '}{explanation(market, metric, rows, asOf)}</p>
      {pages > 1 && <div className="ipo-lens-pages">
        <button type="button" aria-label={title + '上一页'} disabled={page <= 1} onClick={() => select({ page: page - 1 })}>‹</button>
        <span aria-live="polite">{page} / {pages}</span>
        <button type="button" aria-label={title + '下一页'} disabled={page >= pages} onClick={() => select({ page: page + 1 })}>›</button>
      </div>}
    </div>
  </section>;
}

export function IPOMarketLens({ market, records, snapshot }) {
  return MARKETS[market] ? <MarketComparison key={market} market={market} records={records} snapshot={snapshot}/> : null;
}
