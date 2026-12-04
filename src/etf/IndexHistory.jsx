import {useMemo,useState} from 'react';
import {Area,AreaChart,CartesianGrid,ReferenceArea,ReferenceDot,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {usePublicSnapshot} from '../data/usePublicSnapshot.js';

const percent=value=>Number.isFinite(value)?`${value>0?'+':''}${value.toLocaleString('en-US',{maximumFractionDigits:2})}%`:'—';
const time=day=>Date.parse(`${day}T12:00:00Z`);
function duration(days){
  if(!Number.isFinite(days))return '—';
  const years=Math.floor(days/365.2425),months=Math.floor((days-years*365.2425)/30.436875);
  return years?`${years}年${months?` ${months}个月`:''}`:months?`${months}个月`:`${days}天`;
}
function ChartTip({active,payload}){
  if(!active||!payload?.length)return null;
  const row=payload[0].payload;
  return <div className="er-chart-tip"><b>{row.date}</b><span>收盘点位 {row.close.toLocaleString('en-US',{maximumFractionDigits:2})}</span><span>自窗口内前高回撤 {percent(row.drawdown_pct)}</span></div>;
}

export default function IndexHistory({index}){
  const resource=usePublicSnapshot(`/api/index-history/${index.key}`,{interval:900000});
  const [scale,setScale]=useState('log'),[view,setView]=useState('price'),[selected,setSelected]=useState(null);
  const data=resource.data,metrics=data?.metrics;
  const chart=useMemo(()=>(data?.chart||[]).map(row=>({...row,time:time(row.date)})),[data]);
  const event=metrics?.episodes.find(row=>row.peak===selected)||metrics?.max_drawdown;
  const ticks=useMemo(()=>{
    if(!data)return [];
    const start=Number(data.start.slice(0,4)),end=Number(data.as_of.slice(0,4));
    return [time(data.start),...Array.from({length:Math.floor((end-start)/5)},(_,i)=>time(`${start+(i+1)*5}-01-01`)),time(data.as_of)];
  },[data]);
  if(!data)return <section className="er-panel er-history" aria-busy={resource.loading}><h2>过去40年：增长与回撤</h2><p className="er-empty" role="status">{resource.loading?'正在读取经过核验的历史日线…':'历史数据暂时无法读取。'}{!resource.loading&&<button onClick={resource.refresh}>重新读取</button>}</p></section>;
  return <section className="er-panel er-history" id="history"><header className="er-section-heading"><h2>过去40年：增长与回撤</h2><small>{data.start} — {data.as_of}{resource.error||resource.meta?.status==='stale'?' · 上次有效历史':''}</small></header>
    <div className="er-history-metrics">
      <div><small>累计涨幅</small><strong className="er-positive">{percent(metrics.cumulative_pct)}</strong><span>年化 {percent(metrics.cagr_pct)} · 不含股息</span></div>
      <div><small>最大回撤</small><strong className="er-negative">{percent(metrics.max_drawdown?.drawdown_pct)}</strong><span>{metrics.max_drawdown?.peak} → {metrics.max_drawdown?.trough}</span></div>
      <div><small>最长已完成回本</small><strong>{duration(metrics.longest_recovery?.days)}</strong><span>{metrics.longest_recovery?`${metrics.longest_recovery.peak} → ${metrics.longest_recovery.recovery}`:'窗口内暂无已完成区间'}</span></div>
      <div><small>最大上涨区间</small><strong className="er-positive">{percent(metrics.max_growth.pct)}</strong><span>{metrics.max_growth.start} → {metrics.max_growth.end}</span></div>
    </div>
    <div className="er-chart-heading"><b>{index.name} · 美元价格指数</b><div className="er-chart-controls"><div className="er-segment" aria-label="图表内容">{[['price','指数走势'],['drawdown','回撤']].map(([key,label])=><button key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}</div>{view==='price'&&<div className="er-segment" aria-label="坐标尺度">{[['log','对数'],['linear','线性']].map(([key,label])=><button key={key} aria-pressed={scale===key} onClick={()=>setScale(key)}>{label}</button>)}</div>}</div></div>
    <div className="er-history-chart" role="img" aria-label={`${index.name}从${data.start}到${data.as_of}的40年${view==='price'?'价格':'回撤'}走势图`}>
      <ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{top:18,right:16,bottom:4,left:0}}><defs><linearGradient id={`history-fill-${index.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={view==='price'?'#4164ed':'#d64d51'} stopOpacity=".14"/><stop offset="100%" stopColor={view==='price'?'#4164ed':'#d64d51'} stopOpacity=".01"/></linearGradient></defs><CartesianGrid vertical={false} stroke="#e7ecf4" strokeDasharray="3 4"/><XAxis type="number" dataKey="time" domain={['dataMin','dataMax']} ticks={ticks} tickFormatter={value=>new Date(value).getUTCFullYear()} tick={{fontSize:11,fill:'#74839f'}} axisLine={false} tickLine={false} minTickGap={30}/><YAxis width={58} scale={view==='price'?scale:'linear'} domain={view==='price'?['auto','auto']:['auto',0]} tickFormatter={value=>view==='price'?Number(value).toLocaleString('en-US',{maximumFractionDigits:0}):`${value}%`} tick={{fontSize:11,fill:'#74839f'}} axisLine={false} tickLine={false}/><Tooltip content={<ChartTip/>}/>{event&&<ReferenceArea x1={time(event.peak)} x2={time(event.recovery||data.as_of)} fill="#4164ed" fillOpacity={.045}/>}<Area type="linear" dataKey={view==='price'?'close':'drawdown_pct'} stroke={view==='price'?'#4164ed':'#d64d51'} strokeWidth={2} fill={`url(#history-fill-${index.key})`} isAnimationActive={false}/>{event&&view==='price'&&<ReferenceDot x={time(event.peak)} y={event.peak_close} r={4} fill="#d64d51" stroke="#fff"/>}{event&&view==='price'&&<ReferenceDot x={time(event.trough)} y={event.trough_close} r={4} fill="#369764" stroke="#fff"/>}</AreaChart></ResponsiveContainer>
    </div>
    <p className="er-source">{view==='price'&&scale==='log'?'对数刻度：相同高度代表相同涨跌比例。':'线性刻度展示绝对变化。'} 统计使用 {data.observations.toLocaleString()} 个实际日收盘；曲线按月末取样，并保留关键峰谷与恢复日。</p>
    <div className="er-recovery-heading"><h3>高点买入后，多久回本？</h3><span>点击区间，在上图定位</span></div>
    <div className="er-table-scroll"><table className="er-table er-episodes"><thead><tr><th>历史高点</th><th>随后最大回撤</th><th>最低点日期</th><th>首次重返前高</th><th>等待时间</th></tr></thead><tbody>{metrics.episodes.map(row=><tr key={row.peak} className={event?.peak===row.peak?'is-selected':''}><td><button aria-pressed={event?.peak===row.peak} onClick={()=>setSelected(row.peak)}><i/>{row.peak}</button></td><td className="er-negative">{percent(row.drawdown_pct)}</td><td>{row.trough}</td><td>{row.recovery||`截至 ${data.as_of} 未恢复`}</td><td>{duration(row.days)}{!row.recovery?'，仍在等待':''}</td></tr>)}</tbody></table></div>
    {metrics.ongoing&&<p className="er-ongoing">当前未恢复区间：{metrics.ongoing.peak} 的前高至 {data.as_of} 已等待 {duration(metrics.ongoing.days)}，期间最大回撤 {percent(metrics.ongoing.drawdown_pct)}。这段尚未完成的等待不计入“最长已完成回本”。</p>}
    <details className="er-method"><summary>数据来源与计算口径</summary><p>价格指数按美元日收盘计算，不含股息再投资、汇率、通胀、基金费率、税费和交易成本，因此不等于实际基金收益或人民币购买力。40年窗口以前一个实际交易日为基准，不插值、不补造价格。</p><p>最大回撤 = 收盘价 / 此前最高收盘价 − 1；最大上涨区间在时间顺序上先买后卖，寻找低点至其后高点的最大涨幅。累计涨幅比较窗口首尾，年化按实际日历天数计算。回本从历史高点到首次收盘不低于该高点，单位为日历时间，展示到约整月。</p><p>表格展示窗口内跌幅最大的8段独立前高回撤；同一段未恢复期间出现的次级高点不重复计算。恢复时间是历史结果，不能推断未来。当前未完成区间单独标注；历史统计不采用盘中高低价。</p><ul>{data.sources.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.name} ↗</a> · {source.start} — {source.end}</li>)}</ul></details>
  </section>;
}
