import { referenceAgainstClose } from './premium-reference.js';
import HistoryTable from './HistoryTable.jsx';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { closeArchive, closeMethod, describeWindow } from './close-archive.js';
import { chinaDay } from '../tools/quota-history.js';

function Reading({active,payload}) {
  const row=active && payload?.[0]?.payload;
  return row ? <div className="subhist-tooltip"><strong>{row.date} · {row.premium.toFixed(2)}%</strong>
    <span>收盘 {row.market_price} 元 · 净值 {row.nav} 元</span></div> : null;
}

export default function CloseHistoryPanel({code,history,quote}) {
  const model=closeArchive(code,chinaDay(),history.points,history);
  if(!model) return <p className="pd-history-copy">{history.status==='loading'?'正在读取历史…':'暂无可核对的同日收盘价和净值。'}</p>;
  const {rows,latest,stats,provider,stale}=model;
  const end=rows.at(-1);
  const note=referenceAgainstClose(quote,latest);
  return <>
    <div className="pd-section-title"><span>同日收盘 · {latest.premium.toFixed(2)}%</span>
      <small className="pd-close-details">
        <time dateTime={latest.date}>{stale?'存档':'同日'} {latest.date}</time>
        <data value={end.market_price}>收盘 {end.market_price} 元</data>
        <data value={end.nav}>净值 {end.nav} 元</data>
      </small>
    </div>
    {note && <p className="pd-history-copy">{note}</p>}
    <div className="subhist-chart" aria-label="同日收盘折溢价率历史">
      <ResponsiveContainer width="100%" height={220} initialDimension={{width:0,height:220}}>
        <LineChart data={rows} margin={{top:10,right:18,left:0,bottom:0}}>
          <CartesianGrid stroke="var(--wt-ui-border)" strokeDasharray="4 5" vertical={false}/>
          <XAxis dataKey="label" minTickGap={22} fontSize={11} axisLine={false} tickLine={false}/>
          <YAxis width={48} unit="%" fontSize={11} domain={['auto','auto']} axisLine={false} tickLine={false}/>
          <Tooltip content={<Reading/>}/>
          <Line dataKey="premium" stroke="var(--wt-ui-accent)" strokeWidth={2} dot={rows.length<12} isAnimationActive={false}/>
        </LineChart>
      </ResponsiveContainer>
    </div>
    <div className="wt-premium-reading">
      <strong>收盘分位 · {latest.date}</strong>
      {stats.map(s=><p key={s.window}>{describeWindow(s)}</p>)}
      <p className="wt-premium-note">{closeMethod(provider,rows.length)}</p>
    </div>
    <HistoryTable rows={rows} type="etf"/>
  </>;
}
