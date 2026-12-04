import { useId } from 'react';
import { compactUsd } from './crypto-model.js';
import { isNumber, sentimentName } from './market-model.js';
import { MARKET_COLORS, sentimentColor } from './market-palette.js';

export function HistoryChart({ rows = [], type }) {
  const gradient = useId();
  const values = rows.map(row => type === 'sentiment' ? row.value : type === 'liquidation' ? row.long_usd + row.short_usd : row.total);
  if (rows.length < 2 || values.some(value => !isNumber(value))) return <p className="cm-empty">暂无足够历史数据</p>;
  const maximum = type === 'sentiment' ? 100 : Math.max(...values, 1);
  const start = Date.parse(rows[0].as_of), span = Date.parse(rows.at(-1).as_of) - start;
  const x = index => span > 0 ? (Date.parse(rows[index].as_of) - start) / span * 600 : index / (rows.length - 1) * 600;
  const y = value => 112 - value / maximum * 102;
  const line = values.map((value, i) => `${i ? 'L' : 'M'}${x(i)},${y(value)}`).join(' ');
  const color = type === 'sentiment' ? sentimentColor(values.at(-1)) : MARKET_COLORS.down;
  const step = 600 / rows.length;
  const title = row => `${row.as_of.slice(0, 16).replace('T', ' ')} UTC · ${type === 'sentiment' ? `${row.value} ${sentimentName(row.value)}` : compactUsd(type === 'cap' ? row.total : row.long_usd + row.short_usd)}`;
  return <figure className={`cm-history cm-history-${type}`}>
    {type === 'cap' ? <div className="cm-cap-legend">{['BTC', 'ETH', '稳定币', '其他'].map((name, i) => <span key={name}><i style={{ background: MARKET_COLORS.cap[i] }} />{name}</span>)}</div> : type === 'liquidation' ? <figcaption>每日清算 · 近30天<span>峰值 {compactUsd(maximum)}</span></figcaption> : null}
    <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label={type === 'cap' ? '近7天总市值堆积图' : type === 'sentiment' ? '近31天恐惧与贪婪指数折线图' : '近30天清算日值，多单红色、空单绿色'}>
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".17" /><stop offset="1" stopColor={color} stopOpacity=".01" /></linearGradient></defs>
      {[.25, .5, .75, 1].map(ratio => <line key={ratio} x1="0" x2="600" y1={y(maximum * ratio)} y2={y(maximum * ratio)} stroke="#e1e7f1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
      {type === 'cap' && MARKET_COLORS.cap.map((fill, layer) => {
        const boundary = row => [0, row.btc, row.btc + row.eth, row.btc + row.eth + row.stablecoins, row.total];
        const upper = rows.map((row, i) => `${x(i)},${y(boundary(row)[layer + 1])}`);
        const lower = rows.map((row, i) => `${x(i)},${y(boundary(row)[layer])}`).reverse();
        return <polygon key={fill} fill={fill} points={[...upper, ...lower].join(' ')} />;
      })}
      {type === 'sentiment' && <><path d={`${line} L600,112 L0,112 Z`} fill={`url(#${gradient})`} /><path d={line} stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" strokeLinejoin="round" /><circle cx={x(rows.length - 1)} cy={y(values.at(-1))} r="3" fill={color} /></>}
      {rows.map((row, i) => <g key={row.as_of}><title>{title(row)}</title>{type === 'liquidation' ? <>
        <rect x={i * step + 2} y={y(values[i])} width={Math.max(1, step - 5)} height={values[i] / maximum * 102} rx="1.5" fill={i === rows.length - 1 ? MARKET_COLORS.down : MARKET_COLORS.downHistory} />
        <rect x={i * step + 2} y={y(values[i])} width={Math.max(1, step - 5)} height={row.short_usd / maximum * 102} rx="1.5" fill={MARKET_COLORS.upHistory} />
      </> : <rect x={Math.max(0, x(i) - step / 2)} y="0" width={step} height="120" fill="transparent" />}</g>)}
    </svg>
    <div className="cm-chart-axis"><span>{rows[0].as_of.slice(5, 10)}</span><span>{rows.at(-1).as_of.slice(5, 10)} · UTC</span></div>
  </figure>;
}

export function SentimentGauge({ value }) {
  const point = (percent, radius) => { const angle = Math.PI * (1 - percent / 100); return [90 + Math.cos(angle) * radius, 88 - Math.sin(angle) * radius]; };
  const stops = [0, 25, 46, 54, 75, 100], colors = ['#c7353b', '#e9c4b9', '#d6cdb1', '#c8d8bd', '#a8cbb0'];
  const valid = isNumber(value) && value >= 0 && value <= 100, needle = valid ? point(value, 58) : null;
  return <svg className="cm-sentiment-dial" viewBox="0 0 180 102" role="img" aria-label={`恐惧与贪婪指数 ${valid ? value : '暂无数据'}`}>
    {colors.map((color, i) => <path key={color} d={`M${point(stops[i] + 1, 74).join(',')} A74,74 0 0,1 ${point(stops[i + 1] - 1, 74).join(',')}`} fill="none" stroke={color} strokeWidth="13" />)}
    {needle && <><path d={`M90,88 L${needle.join(',')}`} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /><circle cx="90" cy="88" r="4" fill="currentColor" /></>}
  </svg>;
}
