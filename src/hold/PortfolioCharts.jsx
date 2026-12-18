import {useMemo, useState} from 'react';
import {Panel} from '../platform/PlatformUI.jsx';
import {money, quarter} from './holdings-model.js';
import {companyHref, num} from './hold-utils.js';
import {quantityChange, weightText} from './hold-view-model.js';
import {portfolioChartModel, ringSegments} from './portfolio-chart-model.js';
import './portfolio-charts.css';

const name = row => row.ticker || row.displayName;
const quarterLabel = (date, fallback) => date ? quarter(date) : fallback;
const pct = value => value > 0 && value < .01 ? '<0.01%' : weightText(value);
const sharesLabel = kind => kind === 'STOCK' ? '持股数' : kind === 'PRN' ? '本金' : '数量';

function WeightDelta({value}) {
  if (value == null) return '—';
  const flat = Math.abs(value) < .005;
  return <span className="portfolio-delta" title="仓位变动，单位为百分点">
    {!flat && <span className={value > 0 ? 'is-up' : 'is-down'} aria-hidden="true">{value > 0 ? '▲' : '▼'}</span>}
    {flat ? '0.00' : (value > 0 ? '+' : '−') + Math.abs(value).toFixed(2)} <abbr title="百分点">pp</abbr>
  </span>;
}

// Arc length is the weight in the complete portfolio, including the tail.
// Each slice has its own hit area, even if there is only one 100% position.
function Ring({slices, field, label, active, total, handlers}) {
  const segments = ringSegments(slices, field);
  return <div className="portfolio-ring">
    <svg viewBox="0 0 200 200" role="img" aria-label={label + ' 持仓分布'}>
      {!segments.length && <circle cx="100" cy="100" r="77" stroke="var(--wt-ui-border)" strokeWidth="34" fill="none"/>}
      {segments.map(({row, start, length}) => <circle key={row.key} transform="rotate(-90 100 100)" cx="100" cy="100" r="77"
          fill="none" stroke={row.color} strokeWidth={row === active ? 43 : 34}
          pathLength="100" strokeDasharray={length + ' 100'} strokeDashoffset={-start}
          {...handlers(row)}><title>{label} · {name(row)} {pct(row[field])}</title></circle>)}
    </svg>
    <div className="portfolio-center">
      <span className="portfolio-quarter">{label}</span>
      <span className="portfolio-short-quarter">{label.split(' ').pop()}</span>
      <strong>{total == null ? '缺报' : !total ? '无持仓' : active[field] == null ? '未披露' : pct(active[field])}</strong>
      {total > 0 && <span>{active.ticker || (active.aggregate ? '其他持仓' : active.cusip)}</span>}
    </div>
  </div>;
}

function Selection({row, kind}) {
  const quote = row.ticker
    ? <a href={companyHref(row.ticker)}>{row.ticker} · {row.displayName} ↗</a>
    : row.aggregate ? row.displayName : row.displayName + ' · ' + row.cusip;
  return <div className="portfolio-selection" aria-live="polite" aria-atomic="true">
    <strong><i style={{background:row.color}}/>{quote}</strong>
    <div><small>申报市值</small><b>{money(row.priorValue)} → {money(row.value)}</b></div>
    {!row.aggregate && <div><small>{sharesLabel(kind)}</small><b>{num(row.priorShares)} → {num(row.shares)}</b></div>}
    <div><small>仓位变动</small><b><WeightDelta value={row.weightChange}/></b></div>
  </div>;
}

function Allocation({slices, periods, summary, kind}) {
  const [chosen, setChosen] = useState(null);
  const [preview, setPreview] = useState(null);
  const active = slices.find(row => row.key === (preview || chosen)) || slices[0];
  function navigate(event, index) {
    const shift = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[event.key];
    if (!shift) return;
    event.preventDefault();
    const next = (index + shift + slices.length) % slices.length;
    event.currentTarget.parentElement.children[next].focus();
  }
  function handlers(row) {
    return {
      onPointerEnter: event => {if (event.pointerType !== 'touch') setPreview(row.key);},
      onPointerLeave: () => setPreview(null),
      onClick: () => {setChosen(row.key); setPreview(null);},
    };
  }
  return <div className="portfolio-allocation">
    <div className="portfolio-rings">
      <Ring label={periods.prior} total={summary.priorValue} field="priorWeight" slices={slices} active={active} handlers={handlers}/>
      <Ring label={periods.now} total={summary.value} field="weight" slices={slices} active={active} handlers={handlers}/>
    </div>
    <div className="portfolio-key" role="group" aria-label="选择证券查看两季持仓">
      {slices.map((row,index) => <button type="button" key={row.key}
        className={active === row ? 'is-current' : ''} data-issuer={(!row.ticker && !row.aggregate) || undefined} style={{'--security':row.color}}
        aria-pressed={(chosen || slices[0].key) === row.key}
        title={(row.aggregate ? row.displayName : row.displayName + ' · ' + row.cusip) + ' · ' + periods.prior + ' ' + pct(row.priorWeight) + ' → ' + periods.now + ' ' + pct(row.weight)}
        {...handlers(row)} onKeyDown={event => navigate(event,index)}
        onFocus={e => {if(e.target.matches(':focus-visible')) setPreview(row.key);}} onBlur={() => setPreview(null)}>
        <i/><span>{row.aggregate ? '其他' : name(row)}</span><b>{pct(summary.value == null ? row.priorWeight : row.weight)}</b>
      </button>)}
    </div>
    <Selection row={active} kind={kind}/>
  </div>;
}

const quantityUnit = {STOCK:'持股数', CALL:'标的股数', PUT:'标的股数', WARRANT:'权证数量（SH）', PRN:'本金（PRN）'};

function compactAmount(value) {
  if (value >= 1e8) return num(value / 1e8) + '亿';
  if (value >= 1e4) return num(value / 1e4) + '万';
  return num(value);
}

function Bar({label, value, scale, confidential, prior, format}) {
  const caption = value == null ? confidential ? '未披露' : '数据缺失' : format(value);
  return <span className={prior ? 'portfolio-bar is-prior' : 'portfolio-bar'} aria-label={label + ' ' + caption}>
    {value != null && <i style={{width:value / scale * 100 + '%'}}/>}{caption}
  </span>;
}

function ComparisonBars({row, periods, scale, amounts, kind}) {
  const [full, setFull] = useState(false);
  const previous = amounts ? row.priorShares : row.priorWeight;
  const current = amounts ? row.shares : row.weight;
  const format = amounts ? (full ? num : compactAmount) : pct;
  const pair = <>
    <Bar prior label={periods.prior} value={previous} confidential={row.state === 'disclosed'} scale={scale} format={format}/>
    <Bar label={periods.now} value={current} confidential={row.state === 'omitted'} scale={scale} format={format}/>
  </>;
  if (!amounts) return pair;
  const exact = name(row) + ' · ' + quantityUnit[kind] + ' · ' + periods.prior + ' ' + num(previous) + ' → ' + periods.now + ' ' + num(current);
  return <button type="button" className="portfolio-amount-pair" title={exact} aria-label={exact}
    aria-pressed={full} onClick={() => setFull(!full)}>{pair}</button>;
}

function Quantity({row, kind}) {
  const positive = ['increase','new'].includes(row.state);
  const negative = ['decrease','exit'].includes(row.state);
  const text = row.state === 'unchanged' ? (kind === 'STOCK' ? '股数' : '') + '不变'
    : row.shareChangePct && Math.abs(row.shareChangePct) < .01 && (positive || negative)
      ? (positive ? '+' : '−') + '<0.01%' : quantityChange(row);
  return <span className={'portfolio-quantity ' + (positive ? 'is-up' : negative ? 'is-down' : '')}
    title={sharesLabel(kind) + ' ' + num(row.priorShares) + ' → ' + num(row.shares)}>{text}</span>;
}

function Comparison({positions, periods, kind, scale:weightScale}) {
  const [amounts, setAmounts] = useState(false);
  const scale = amounts ? Math.max(1, ...positions.flatMap(row => [row.shares, row.priorShares])) : weightScale;
  const tick = value => amounts ? compactAmount(value) : value + '%';
  const prior = periods.prior.split(' ').pop();
  const current = periods.now.split(' ').pop();
  return <>
    <div className="portfolio-heading">
      <h2>主要持仓对比</h2>
      <small>{periods.complete ? '两季前十并集' : '已披露前十'} · {positions.length} 项</small>
      <div role="group" aria-label="主要持仓对比指标" className="portfolio-metric">
        <button type="button" aria-pressed={!amounts} onClick={() => setAmounts(false)}>仓位占比</button>
        <button type="button" aria-pressed={amounts} onClick={() => setAmounts(true)}>申报数量</button>
      </div>
    </div>
    <div className={amounts ? 'portfolio-compare is-amounts' : 'portfolio-compare'}>
      <table className="hold-compare-table" aria-label="上季与本季主要持仓仓位与数量变化">
        <thead><tr>
          <th scope="col">{kind === 'STOCK' ? '股票 / ETF' : '证券'}</th>
          <th scope="col">{prior} → {current} {amounts ? quantityUnit[kind] : '仓位'} <span className="portfolio-guide"><i/>浅色 {prior}<i/>实色 {current}</span></th>
          <th scope="col">仓位变动</th>
          <th scope="col">{sharesLabel(kind)}变化</th>
        </tr></thead>
        <tbody>{positions.map(row => <tr key={row.key} style={{'--security':row.color}}>
          <th scope="row"><div className="portfolio-name"><i/><div>
            {row.ticker ? <a href={companyHref(row.ticker)}>{row.ticker}</a> : row.displayName}
            <small>{row.ticker ? row.displayName : 'CUSIP ' + row.cusip}</small>
          </div></div></th>
          <td>
            <ComparisonBars row={row} periods={periods} scale={scale} amounts={amounts} kind={kind}/>
          </td>
          <td><WeightDelta value={row.weightChange}/></td>
          <td><Quantity row={row} kind={kind}/></td>
        </tr>)}</tbody>
        <tfoot><tr><td/><td><div className="portfolio-axis"><span>{tick(0)}</span><span>{tick(scale/2)}</span><span>{tick(scale)}</span></div></td><td/><td/></tr></tfoot>
      </table>
    </div>
    <p className="portfolio-note">pp 为百分点，仓位差按原始数值计算。{amounts
      ? '点选双条可查看完整申报数量。数量按原始报告列示，未就拆股等公司行动调整。'
      : <>即使{sharesLabel(kind)}不变，价格和组合总市值变化也会影响仓位。</>}</p>
  </>;
}

export function PortfolioCharts({fund, kind='STOCK', rows, summary}) {
  const model = useMemo(() => portfolioChartModel(rows, summary), [rows, summary]);
  const periods = {
    prior: quarterLabel(fund.previousReportDate || fund.previous?.reportDate, '上季'),
    now: quarterLabel(fund.currentReportDate || fund.current?.reportDate, '本季'),
    complete: summary.value != null && summary.priorValue != null,
  };
  if (!model.slices.length) return <Panel className="hold-portfolio" title="持仓分布">
    <p className="portfolio-note">{periods.complete ? '两季均无此类持仓。' : '暂无此类持仓数据，待申报后再对比。'}</p>
  </Panel>;
  return <Panel className="hold-portfolio" title="持仓分布"
    action={<small>图例为{summary.value == null ? '上季' : '本季'}仓位 · 点选查看明细</small>}>
    <Allocation key={fund.id + kind + periods.now + periods.prior} slices={model.slices} periods={periods} summary={summary} kind={kind}/>
    {!periods.complete && <p className="portfolio-note">缺少{summary.value == null ? '本' : '上'}季申报，暂无法判断仓位和数量变化。</p>}
    <Comparison positions={model.positions} scale={model.scale} kind={kind} periods={periods}/>
  </Panel>;
}
