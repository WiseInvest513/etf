import { useId } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

function Reading({active,payload}) {
  const item=payload?.[0]?.payload;
  return active && item && <div className="pt-trend-tip">
    <strong>{item.date}</strong><br/>{item.count} 只符合 · {item.compared} 只可比
  </div>;
}

export default function QuotaTrend({points, label, period}) {
  const id=useId().replace(/:/g,'');
  const valid=points.filter(p=>p.compared>0);
  if (!valid.length) return <p>没有连续两个工作日的同源代销存档，暂无可比曲线。</p>;
  const last=valid.at(-1);
  const peak=valid.reduce((a,b)=>b.count>=a.count?b:a);
  const tick={fill:'currentColor',fontSize:14};
  return <figure className="pt-quota-trend">
    <figcaption>
      <strong>{label} · {period?'近 '+period+' 天':'全部存档'}</strong>
      <span>{last.date} · <b>{last.count}</b> 只符合 / {last.compared} 只可比</span>
      {peak.count>0 && <span>单日最多 {peak.count} 只 · {peak.date.slice(5)}</span>}
    </figcaption>
    <ResponsiveContainer width="100%" height={150} initialDimension={{width:0,height:150}}>
      <AreaChart data={points} margin={{top:12,right:24,bottom:0,left:0}}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--wt-ui-accent)" stopOpacity={0.32}/>
          <stop offset="100%" stopColor="var(--wt-ui-accent)" stopOpacity={0.02}/>
        </linearGradient></defs>
        <CartesianGrid vertical={false} stroke="var(--wt-ui-border)" strokeDasharray="4 4"/>
        <XAxis dataKey="date" tickFormatter={date=>date.slice(5)} tick={tick} minTickGap={24} tickLine={false} axisLine={false}/>
        <YAxis width={30} allowDecimals={false} domain={[0,Math.max(1,peak.count)]} tickCount={4} tick={tick} tickLine={false} axisLine={false}/>
        <Tooltip content={<Reading/>} cursor={{stroke:'var(--wt-ui-accent)'}}/>
        <Area type="linear" dataKey="count" name={label} stroke="var(--wt-ui-accent)" strokeWidth={2.5}
          fill={'url(#'+id+')'} dot={{r:3,fill:'var(--wt-ui-surface)'}} connectNulls={false} isAnimationActive={false}/>
      </AreaChart>
    </ResponsiveContainer>
    <p>比较相邻工作日同源记录。缺失断线，0 表示可比样本无此变化。节假日记录不代表可交易。</p>
  </figure>;
}
