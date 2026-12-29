import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { closeArchive } from '../product/close-archive.js';
import { chinaDay } from '../tools/quota-history.js';
import { commonCloses } from './compare-history.js';

const percent=n=>(n>0?'+':'')+n.toFixed(2)+'%';
const tick={fill:'currentColor',fontSize:14};
const color=i=>'var(--compare-'+i+')';

export default function CompareHistoryChart({instruments,seenCloses}) {
  const today=chinaDay();
  const points=commonCloses(instruments,code=>seenCloses?.[code]??closeArchive(code,today)?.rows);
  const last=points.at(-1);
  if(!last) return null;
  return <figure className="etf-compare-history">
    <figcaption>
      <strong>{instruments[0].tracking_index} · 收盘折溢价率</strong>
      <span>截至 {last.date} · {points.length} 个共同交易日</span>
    </figcaption>
    <div className="etf-compare-key" aria-label={last.date+' 收盘折溢价率'}>
      {instruments.map(({code},i)=><span key={code}>
        <i style={{borderColor:color(i),borderStyle:i%2?'dashed':'solid'}}/>{code} <b>{percent(last['p'+code])}</b>
      </span>)}
    </div>
    <ResponsiveContainer width="100%" height={164} initialDimension={{width:0,height:164}}>
      <LineChart data={points} margin={{left:0,right:24,top:8,bottom:0}}>
        <CartesianGrid vertical={false} stroke="var(--wt-ui-border)" strokeDasharray="3 4"/>
        <XAxis dataKey="date" tickFormatter={d=>d.slice(5)} minTickGap={26} tickLine={false} axisLine={false} tick={tick}/>
        <YAxis interval={0} tickCount={5} width={53} unit="%" domain={['auto','auto']} tick={tick} tickLine={false} axisLine={false}/>
        <Tooltip formatter={percent} contentStyle={{background:'var(--wt-ui-surface)',border:'1px solid var(--wt-ui-border)',borderRadius:10}}/>
        {instruments.map(({code},i)=><Line key={code} name={code} dataKey={'p'+code} stroke={color(i)}
          strokeDasharray={i%2?'6 3':undefined} strokeWidth={2} dot={false} isAnimationActive={false}/>)}
      </LineChart>
    </ResponsiveContainer>
    <p className="etf-compare-note">仅比较各只 ETF 均有同日收盘价和净值的存档，跨日估算不参与。</p>
  </figure>;
}
