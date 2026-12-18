import { issueUnit } from './ipo-security.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { IPOArt, IPOIcon } from './IPOIcons.jsx';
import { Arrow } from '../platform/PlatformUI.jsx';
import { amount, percent } from './ipo-model.js';
import { buildIssuanceSample, layoutIssuanceTiles, readMapReturn, rememberMapReturn } from './ipo-treemap-model.js';
import './ipo-treemap.css';

const MARKETS = { us: { label:'美股', currency:'USD', amountLabel:'估算发行额' }, hk: { label: '港股', currency: 'HKD', amountLabel: '披露发行额' }, cn: { label: 'A 股', currency: 'CNY', amountLabel: '估算发行额' } };
const TONES = [ ['all','全部'], ['up','上涨'], ['down','下跌'], ['flat','持平'], ['missing','缺数据'] ];

const VENUES = [['all','全部'],['nasdaq','Nasdaq'],['nyse','NYSE 系'],['other','其他']];

function rowLabel({ record, gain, tone }) {
  if (record.market === 'us' && VENUES.some(([key])=>key===tone)) return VENUES.find(([key]) => key === tone)?.[1] || '其他';
  return gain == null ? '缺数据' : percent(gain);
}

function metricDescription(market, metric, quoteDate) {
  if (metric==='listed-day') return '首个交易日收盘涨跌 · 按发行价和发行数量估算规模';
  if (market === 'us') return '已定价发行 · 发行价 × 发行数量，按交易所分色';
  if (market === 'cn') return '首日涨跌幅 · 发行价 × 发行股数估算发行额';
  if (metric === 'first-day') return '上市首日涨跌幅 · 港交所披露发行额';
  return `${quoteDate ? `${quoteDate} 收盘价相对发行价` : '暂无同日收盘价可供比较'} · 港交所披露发行额`;
}

function IsoDate({ value }) {
  return <time dateTime={value}>{value}</time>;
}

function Tile({ tile, width, height, currency, metricLabel, selected, onSelect }) {
  const { record, gain, tone } = tile;
  const large = tile.w >= 112 && tile.h >= 82;
  const medium = tile.w >= 68 && tile.h >= 48;
  const tiny = tile.w >= 12 + String(record.symbol).length * 9 && tile.h >= 26;
  const gainLabel = currency === 'USD' && metricLabel==='交易所' ? '$' + record.price.toLocaleString('en-US') : gain === null ? '—' : percent(gain);
  const showGain = large || (medium && tile.w >= 14 + gainLabel.length * 8.4);
  const showName = large || (medium && record.name.length * 14 + 12 <= tile.w);
  const label = `${record.name}（${record.symbol}），${amount(tile.size,currency)}，${metricLabel} ${rowLabel(tile)}`;
  const style = { left: `${tile.x / width * 100}%`, top: `${tile.y / height * 100}%`, width: `${tile.w / width * 100}%`, height: `${tile.h / height * 100}%` };
  return <button type="button" className={`ipo-tree-tile is-${tone}${large ? ' is-large' : ''}${large || medium || tiny ? ' has-label' : ''}`} style={style} title={label} aria-label={label} aria-pressed={selected} onClick={() => onSelect(record.id)}>
    {(large || medium || tiny) && <span className="ipo-tree-tile-name">{showName ? record.name : record.symbol}</span>}
    {showGain && <strong>{gainLabel}</strong>}
    {large && <small>{record.symbol}{tile.w >= 185 && ` · ${amount(tile.size,currency)}`}</small>}
  </button>;
}

function TreemapCanvas({ rows, config, metricLabel, activeId, onSelect }) {
  const [bounds, setBounds] = useState({ width: 900, height: 400 });
  const canvasRef = useRef(null);
  const tiles = useMemo(() => layoutIssuanceTiles(rows, bounds.width, bounds.height), [rows,bounds]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const update = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) setBounds(previous => previous.width === rect.width && previous.height === rect.height ? previous : { width: rect.width, height: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [tiles.length]);
  return tiles.length > 0 ? <div className="ipo-tree-canvas" ref={canvasRef} role="group" aria-label={`${config.label} IPO 发行规模树图，共 ${tiles.length} 只`}>
    {tiles.map(tile => <Tile key={tile.record.id} tile={tile} width={bounds.width} height={bounds.height} currency={config.currency} metricLabel={metricLabel} selected={tile.record.id === activeId} onSelect={onSelect}/>)}
  </div> : <div className="ipo-tree-empty">{rows.length ? '筛选结果的发行规模均暂无可核实数据。' : '当前筛选暂无可核实的发行记录。'}</div>;
}

function SampleDetails({ rows, currency, metricLabel, onOpen }) {
  return <details className="ipo-tree-details">
    <summary>查看全部 {rows.length} 只发行数据</summary>
    <div className="ipo-tree-details-list">
      {rows.map(row => {
        const {record,size,tone,href} = row;
        return <div className="ipo-tree-detail-row" key={record.id}>
        <div className="ipo-tree-detail-company">{href ? <a href={href+'#from-issuance-map'} onClick={onOpen}>{record.name} <Arrow/></a> : <b>{record.name}</b>}<small>{record.symbol} · {row.label} <IsoDate value={row.date || record.listingDate}/></small></div>
        <div className="ipo-tree-detail-value"><b>{amount(size,currency)}</b><span className={`ipo-tree-gain is-${tone}`} aria-label={`${metricLabel} ${rowLabel(row)}`}>{rowLabel(row)}</span></div>
      </div>;
      })}
    </div>
  </details>;
}

function TreeControls({ market, metric, setMetric, filter, setFilter, counts, total, metricLabel }) {
  return <div className="ipo-tree-controls">
    {market === 'hk' && <div className="ipo-tree-metrics" role="group" aria-label="港股表现口径"><button type="button" aria-pressed={metric === 'since-issue'} onClick={() => setMetric('since-issue')}>相对发行价</button><button type="button" aria-pressed={metric === 'first-day'} onClick={() => setMetric('first-day')}>首日涨跌</button></div>}
    <div className="ipo-tree-filters" role="group" aria-label={`${metricLabel}筛选`}>{(market === 'us' && metric!=='listed-day' ? VENUES.filter(([tone]) => tone !== 'other' || counts.other || filter === tone) : TONES).map(([tone,label]) => <button type="button" key={tone} className={`ipo-tree-filter is-${tone}`} aria-pressed={filter === tone} onClick={() => setFilter(tone)}>{tone !== 'all' && <i aria-hidden="true"/>}{label}<span>{tone === 'all' ? total : counts[tone]}</span></button>)}</div>
  </div>;
}

function SelectedCompany({ active, config, metricLabel, onOpen }) {
  if (!active) return <div className="ipo-tree-inspect ipo-tree-no-selection">当前筛选暂无可选择的公司。</div>;
  return <div className="ipo-tree-inspect" aria-live="polite"><div><b>{active.record.name}</b><span>{active.record.symbol} · {active.label || '上市'} <IsoDate value={active.date || active.record.listingDate}/>{active.record.market === 'us' && ` · USD ${active.record.price} / ${issueUnit(active.record)}`}</span></div><div className="ipo-tree-inspect-stat"><small>{config.amountLabel}</small><strong>{amount(active.size,config.currency)}</strong></div><div className="ipo-tree-inspect-stat"><small>{metricLabel}</small><strong className={`ipo-tree-gain is-${active.tone}`}>{rowLabel(active)}</strong></div>{active.href && <a className="ipo-inline-link" href={active.href+'#from-issuance-map'} onClick={onOpen}>发行详情 <Arrow/></a>}</div>;
}

function MarketTreemap({ records, market, compact, historyMode, initial }) {
  const config = MARKETS[market];
  const [metric, setMetric] = useState(market==='us' && historyMode ? 'listed-day' : initial?.metric ?? (market === 'hk' && !historyMode ? 'since-issue' : 'first-day'));
  const [filter, setFilter] = useState(initial?.filter ?? 'all');
  const [activeId, setActiveId] = useState(initial?.detail.split('/').pop() ?? null);
  const [enlarged, setEnlarged] = useState(false);
  const dialogRef = useRef(null);
  const zoomRef = useRef(null);
  const { rows, quoteDate, dates } = useMemo(() => buildIssuanceSample(records, market, metric), [records, market, metric]);
  const counts = rows.reduce((acc,row) => { acc[row.tone]++; return acc; }, { up:0, down:0, flat:0, missing:0, nasdaq:0, nyse:0, other:0 });
  const shown = useMemo(() => rows.filter(row => filter === 'all' || row.tone === filter),[rows,filter]);
  const drawable = shown.filter(row => row.size > 0);
  const active = shown.find(row => row.record.id === activeId) ?? [...drawable].sort((a,b) => b.size-a.size)[0] ?? shown[0];
  const metricLabel = market === 'us' && !historyMode ? '交易所' : metric !== 'since-issue' ? '首日涨跌' : '相对发行价';
  const description = metricDescription(market, metric, quoteDate);
  const shownTotal = drawable.reduce((sum,row) => sum + row.size, 0);
  const controls = { market, metric, setMetric, filter, setFilter, counts, total: rows.length, metricLabel };
  const canvas = { rows:shown, config, metricLabel, activeId:active?.record.id, onSelect:setActiveId };
  function onOpen(event) {
    const detail = new URL(event.currentTarget.href).pathname;
    rememberMapReturn({ origin:window.location.pathname, detail, market, metric, filter });
  }
  const selection = { active, config, metricLabel, onOpen };
  useEffect(() => {
    const dialog = dialogRef.current;
    if (enlarged && dialog && !dialog.open) dialog.showModal();
  },[enlarged]);
  function closeZoom() {
    dialogRef.current?.close();
    setEnlarged(false);
    zoomRef.current?.focus();
  }
  const zoomButton = <button className="ipo-tree-zoom-button" type="button" ref={zoomRef} onClick={() => setEnlarged(true)} aria-haspopup="dialog"><IPOIcon type="expand"/>放大查看</button>;
  return <><header className="ipo-tree-summary"><div><p>{description}</p>{rows.length > 0 && <small>{market === 'us' && !historyMode ? '文件或定价日历' : '上市区间'} <IsoDate value={dates[0]}/> — <IsoDate value={dates[1]}/> · {rows.length} {market === 'us' && !historyMode ? '笔定价记录' : '只确认上市样本'}</small>}</div><div className="ipo-tree-summary-action"><div><span>当前筛选{config.amountLabel}</span><strong>{drawable.length ? amount(shownTotal,config.currency) : '—'}</strong></div>{compact && zoomButton}</div></header>
    <div className="ipo-tree-toolbar"><TreeControls {...controls}/>{!compact && zoomButton}</div>
    <TreemapCanvas {...canvas}/>
    <SelectedCompany {...selection}/>
    <p className="ipo-tree-method">点击矩形查看公司详情卡。矩形面积按{config.amountLabel}分配，颜色区分{metricLabel}。{shown.length - drawable.length > 0 && `${shown.length - drawable.length} 只缺少规模数据，保留在明细中。`}{market === 'hk' && metric === 'since-issue' && '缺少同日可核实报价的公司标为灰色。'}{market === 'cn' && '估算发行额未扣除发行费用。'}{market === 'us' && '日期来自定价文件或原预计日程，上市情况另查发行详情。'}</p>
    <SampleDetails onOpen={onOpen} rows={shown} currency={config.currency} metricLabel={metricLabel}/>
    {enlarged && <dialog className="ipo-tree-dialog" ref={dialogRef} aria-labelledby="ipo-tree-dialog-title" onCancel={event => { event.preventDefault(); closeZoom(); }}>
      <header className="ipo-tree-dialog-heading"><div><h2 id="ipo-tree-dialog-title"><IPOArt kind="map"/>{config.label} IPO 发行规模图</h2><p>{description} · {drawable.length}/{rows.length} 只 · {amount(shownTotal || null, config.currency)}</p></div><button className="ipo-tree-zoom-button" type="button" onClick={closeZoom}>关闭 <span aria-hidden="true">×</span></button></header>
      <TreeControls {...controls}/>
      <TreemapCanvas {...canvas}/>
      <SelectedCompany {...selection}/>
    </dialog>}
  </>;
}

export default function IPOIssuanceTreemap({ records, market, historyMode = false }) {
  const [saved] = useState(() => {
    const item = readMapReturn();
    return item?.origin === window.location.pathname && window.location.hash === '#ipo-issuance-map' ? item : null;
  });
  const [selectedMarket, setSelectedMarket] = useState(saved?.market ?? (historyMode ? (Object.keys(MARKETS).find(k=>k===new URLSearchParams(location.search).get('market')) || 'cn') : 'hk'));
  if (market && !MARKETS[market]) return null;
  const currentMarket = market || selectedMarket;
  return <section className={`ipo-panel ipo-tree${market ? ' is-compact' : ''}`} id="ipo-issuance-map" aria-labelledby="ipo-tree-title"><header className="ipo-tree-heading"><div><h2 id="ipo-tree-title"><IPOArt kind="map"/>{historyMode ? '近期上市规模对比' : '近期 IPO 发行规模图'}</h2>{!market && <p>{currentMarket === 'us' && !historyMode ? '美股按已收录的定价资料比较最近 30 笔发行。' : '各市场最近 30 只确认上市的新股，按发行规模和表现对照。'}</p>}</div>{!market && <div className="ipo-tree-market-tabs" role="group" aria-label="发行规模图市场">{Object.entries(MARKETS).map(([key,value]) => <button type="button" key={key} aria-pressed={currentMarket === key} onClick={() => setSelectedMarket(key)}>{value.label}</button>)}</div>}</header><MarketTreemap initial={saved?.market === currentMarket ? saved : null} key={currentMarket} records={records} market={currentMarket} compact={Boolean(market)} historyMode={historyMode}/></section>;
}
