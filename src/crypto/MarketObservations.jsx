import { useState } from 'react';
import { Arrow, Dialog, Panel } from '../platform/PlatformUI.jsx';
import { beijingTime } from './crypto-model.js';
import { changeClass, freshAt, isNumber } from './market-model.js';
import { marketObservation, recentEvents, relativeStrength } from './observation-model.js';

function ObservationDetails({ stage, onClose }) {
  return <Dialog className="co-dialog" title="Wise 观察 · 判断依据" onClose={onClose}>
    <h3>{stage.headline}</h3><p>{stage.description}</p>
    <dl className="cm-stats"><div><dt>当前状态</dt><dd>{stage.title}</dd></div><div><dt>观察窗口</dt><dd>滚动24h</dd></div></dl>
    <p>这是指标规则的归纳，不是牛熊周期预测或买卖信号。总市值、情绪、涨跌家数与清算方向共同参与判断。</p>
    <ul><li>极度恐惧（≤25）、总市值下跌、下跌家数≥60%、多单清算占比≥65%同时出现，归为多头去杠杆。</li><li>情绪低于47、总市值下跌且下跌家数≥55%，归为下行承压。</li><li>情绪≥75、总市值上涨且上涨家数≥60%，归为追涨升温。</li><li>其余总市值上涨且上涨家数≥55%，按情绪低于55或不低于55，分别归为修复观察或风险偏好回升；否则为分歧。</li></ul>
    <p>涨跌家数使用原生资产市值前500中的有效24h数据，至少50个样本且覆盖率≥80%。行情快照超过5分钟、总市值超过30分钟、清算超过15分钟、情绪超过48小时或更新失败时暂停判断。情绪为日值，清算为滚动窗口，不能视为相同频率。</p>
  </Dialog>;
}

export function ObservationSidebar({ resource, feed, channel, onChannel, onMarket }) {
  const [details, setDetails] = useState(false);
  const stage = marketObservation(resource.data, { failed: Boolean(resource.error) });
  const events = recentEvents(feed.data?.data?.items);
  const breadth = stage.breadth;
  const focus = [
    { title: '上涨是否扩散？', text: stage.available ? `有效样本中 ${breadth.up} 个上涨、${breadth.down} 个下跌，留意覆盖面变化。` : '对照上涨家数与 BTC 相对强弱，等待有效快照。', action: onMarket },
    { title: '去杠杆是否缓和？', text: stage.available ? `多单占24h清算的 ${(stage.longShare * 100).toFixed(1)}%，观察压力能否减轻。` : '结合清算方向与市场情绪，观察信号是否一致。', action: onMarket },
    { title: '理财活动有哪些条件？', text: '核对期限、额度、资格与赎回规则，再看年化数字。', action: () => onChannel('earn') },
  ];
  return <aside className="cn-observation-sidebar" aria-label="观察与关注">
    <Panel title="今日关注"><ol className="co-focus">{focus.map((item, i) => <li key={item.title}><span>{String(i + 1).padStart(2, '0')}</span><button onClick={item.action}><b>{item.title}</b><p>{item.text}</p></button></li>)}</ol></Panel>
    <Panel title="Wise 观察" action={<span className="co-label">指标解读</span>}><h3 className="co-headline">{stage.headline}</h3><p className="co-description">{stage.description}</p><button className="wt-text-button co-link" onClick={() => setDetails(true)}>查看判断依据<Arrow /></button></Panel>
    <Panel title="事件跟踪" action={<span className="co-label">当前频道</span>}>
      {events.length ? <ol className="co-events">{events.map(item => <li key={item.id}><time dateTime={item.published_at}>{beijingTime(item.published_at)}</time><a href={item.source_url || item.url} target="_blank" rel="noopener noreferrer">{item.title}<Arrow external /></a></li>)}</ol> : <p className="co-description">{feed.loading ? '正在读取频道事件…' : '当前频道近7天暂无可跟踪内容。'}</p>}
      <button className="wt-text-button co-link" onClick={() => onChannel(channel === 'cz' ? 'main' : 'cz')}>{channel === 'cz' ? '返回市场快讯' : '关注 CZ 与何一动态'}<Arrow /></button>
      {(feed.error || feed.data?.status === 'stale') && <p className="co-label">内容暂未更新，保留事件原始时间。</p>}
    </Panel>
    {details && <ObservationDetails stage={stage} onClose={() => setDetails(false)} />}
  </aside>;
}

export function MarketObservationBand({ resource }) {
  const [details, setDetails] = useState(false);
  const stage = marketObservation(resource.data, { failed: Boolean(resource.error) });
  return <section className="co-market-band" aria-label="市场阶段观察"><div><span>Wise 市场观察</span><h2>{stage.headline}</h2><p>{stage.title} · {stage.available ? '观察情绪、上涨覆盖面与清算方向是否共同改善。' : '部分指标缺失或延迟，暂不归纳当前阶段。'}</p></div><button className="wt-text-button" onClick={() => setDetails(true)}>判断依据<Arrow /></button>{details && <ObservationDetails stage={stage} onClose={() => setDetails(false)} />}</section>;
}

export function RelativeStrength({ resource }) {
  const [period, setPeriod] = useState('24h');
  const result = relativeStrength(resource.data?.data?.universe, period);
  const extent = Math.max(...result.rows.map(row => Math.abs(row.difference)), 1) * 1.1;
  const stale = resource.error || resource.data?.status !== 'fresh' || !freshAt(resource.data?.data?.as_of, 300) || !freshAt(result.btc?.as_of, 300) || result.rows.some(row => !freshAt(row.as_of, 300));
  return <Panel title="相对 BTC 强弱" className="co-relative" action={<div className="cm-controls" role="group" aria-label="相对强弱周期">{['24h', '7d'].map(key => <button key={key} aria-pressed={key === period} onClick={() => setPeriod(key)}>{key}</button>)}</div>}>
    <p className="co-label">{period} 涨跌幅差 · 单位：百分点{stale ? ' · 快照待更新' : ''}</p>
    {result.rows.length ? <div className="co-relative-chart"><div className="co-relative-axis"><span>跑输 BTC</span><span>0</span><span>跑赢 BTC</span></div>{result.rows.map(row => <div className="co-relative-row" key={row.id}><b>{row.symbol}</b><div className="co-relative-track"><i className={changeClass(row.difference)} style={{ left: `${50 + Math.min(0, row.difference) / extent * 50}%`, width: `${Math.abs(row.difference) / extent * 50}%` }} /><span className={changeClass(row.difference)} style={{ left: `${50 + row.difference / extent * 50}%` }} /></div><strong className={changeClass(row.difference)}>{row.difference > 0 ? '+' : ''}{row.difference.toFixed(2)}</strong></div>)}</div> : <p className="cm-empty">等待可比较的 BTC 与币种涨跌幅</p>}
    <p className="co-label">原生资产市值靠前的6个币种（不含 BTC） · 正值表示相对跑赢，不代表价格上涨。</p>
    <p className="cm-source">快照 · {beijingTime(resource.data?.data?.as_of)}{isNumber(result.btc?.[period === '7d' ? 'change_7d_pct' : 'change_24h_pct']) ? ` · BTC ${result.btc[period === '7d' ? 'change_7d_pct' : 'change_24h_pct'].toFixed(2)}%` : ''}</p>
  </Panel>;
}

export function EtfNewsLinks({ onNews }) {
  return <Panel title="加密 ETF 快讯" className="co-etf" action={<div className="cm-controls" role="group" aria-label="ETF相关快讯">{['BTC','ETH'].map(asset=><button type="button" key={asset} onClick={()=>onNews(`${asset} ETF`)}>{asset} ETF<Arrow/></button>)}</div>}/>;
}
