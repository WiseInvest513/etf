import {useState} from 'react';
import {CartesianGrid,LabelList,Line,LineChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {humanPoint,monthlyChartPoints,primaryReading,readingSummary,periodLabel} from './macro-insights.js';
import {macroPeriod} from './macro-model.js';

export default function MacroHistory({metricKey,readings,compact=false}){
 const [series,setSeries]=useState('');
 const selected=readings.find(r=>r.id===series)||primaryReading(metricKey,readings);
 if(!selected?.history?.length)return <p className="mi-empty">尚无可核对的历史序列，暂不绘制走势。</p>;
 const policy=selected.frequency==='Policy',allPoints=monthlyChartPoints(selected);
 const points=policy&&compact?allPoints.slice(-5):allPoints;
 const valid=points.filter(p=>Number.isFinite(p.value)),first=valid[0],last=valid.at(-1);
 if(!valid.length)return <p className="mi-empty">当前序列没有有效数值，暂不绘制走势。</p>;
 if(valid.length===1)return <section className="mi-history-note"><h3>历史样本待积累</h3><p>目前只收录 {macroPeriod(last.period,selected.frequency)} 这一期，暂不绘制趋势。后续取得同口径数据后再比较变化。</p></section>;
 const plot=points.map(p=>({...p,timestamp:Date.parse(p.period+'T12:00:00Z')}));
 const values=valid.flatMap(p=>Number.isFinite(p.upper)?[p.value,p.upper]:[p.value]);
 const padding=Math.max((Math.max(...values)-Math.min(...values))*.15,policy?.25:.1);
 const domain=policy?[Math.floor((Math.min(...values)-.1)*4)/4,Math.ceil((Math.max(...values)+.1)*4)/4]:[Math.min(...values)-padding,Math.max(...values)+padding];
 const display=p=>humanPoint({...p,unit:selected.unit},metricKey);
 const summary=readingSummary(metricKey,selected);
 return <section className={'mi-history'+(compact?' is-compact':'')}>
  <div className="mi-section-heading"><h3><span aria-hidden="true">📊</span> {policy?'政策怎样走到现在':'近期变化'}</h3>{readings.length>1&&<label>数据系列<select aria-label="历史数据系列" value={selected.id} onChange={e=>setSeries(e.target.value)}>{readings.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></label>}{policy&&compact?<div className="mi-chart-legend"><span>区间上限</span><span>区间下限</span></div>:<span className="mi-caption">单位：{selected.unit||'指数点'}</span>}</div>
  {!compact&&<div className="mi-history-summary"><div><span>本段起点 · {macroPeriod(first?.period,selected.frequency)}</span><b>{display(first)}</b></div><div><span>最近值 · {macroPeriod(last?.period,selected.frequency)}</span><b>{display(last)}</b></div><p>{summary.headline}<small>{policy?'每个节点对应官方公布的生效日期。':summary.detail}</small></p></div>}
  <div className="mi-history-chart" role="img" aria-label={selected.label+'历史变化，'+valid.length+'个真实数据点'}>
   <ResponsiveContainer width="100%" height={compact?170:220} minWidth={0} initialDimension={{width:760,height:compact?170:220}}>
    <LineChart data={plot} margin={{top:24,right:28,left:0,bottom:8}} accessibilityLayer>
     <CartesianGrid vertical={false} stroke="var(--cn-line)"/>
     <XAxis dataKey="timestamp" type="number" scale="time" domain={['dataMin','dataMax']} tickFormatter={v=>new Date(v).toISOString().slice(2,7)} minTickGap={40} axisLine={false} tickLine={false} tick={{fontSize:12,fill:'var(--cn-muted)'}}/>
     <YAxis domain={domain} tickCount={policy?7:4} width={60} tickFormatter={v=>new Intl.NumberFormat('zh-CN',{minimumFractionDigits:policy?2:0,maximumFractionDigits:2}).format(v)+(selected.unit==='%'?'%':'')} axisLine={false} tickLine={false} tick={{fontSize:12,fill:'var(--cn-muted)'}}/>
     {['pmi','sp_pmi'].includes(metricKey)&&<ReferenceLine y={50} label={{value:'50 · 荣枯线',fill:'var(--cn-muted)',fontSize:12}} stroke="var(--cn-muted)" strokeDasharray="4 4" ifOverflow="extendDomain"/>}
     <Tooltip labelFormatter={v=>macroPeriod(new Date(v).toISOString().slice(0,10),selected.frequency)} formatter={(value,name)=>[humanPoint({value,unit:selected.unit},metricKey),name]} contentStyle={{borderColor:'var(--cn-line)',borderRadius:9,fontSize:14}}/>
     <Line type={policy?'stepAfter':'linear'} dataKey={policy?'upper':'value'} name={policy?'区间上限':selected.label} stroke="var(--cn-blue)" strokeWidth={2.5} dot={{r:3.5,strokeWidth:2,stroke:'white',fill:'var(--cn-blue)'}} connectNulls={false} isAnimationActive={false}>{policy&&compact&&<LabelList dataKey="upper" content={({x,y,value,index})=><text x={x} y={y-12} textAnchor={index===0?'start':index===valid.length-1?'end':'middle'} fill="var(--cn-blue)" fontSize={13}>{Number(value).toFixed(2)}%</text>}/>}</Line>
     {policy&&<Line type="stepAfter" dataKey="value" name="区间下限" stroke="var(--cn-muted)" strokeDasharray="4 3" strokeWidth={1.5} dot={false} isAnimationActive={false}/>}
    </LineChart>
   </ResponsiveContainer>
  </div>
  <p className="mi-caption">{policy?(compact?'最近 5 次官方调整；':'')+'蓝线为区间上限，虚线为下限，不填入未来路径。':'按已收录数据点连接，缺失月份留空。历史为当前修订版本，不等于当时公布的初值。'}</p>
  {compact&&last&&<div className="mi-history-recent"><time>{macroPeriod(last.period,selected.frequency)}</time><span>{policy?summary.headline+' → ':selected.label+' · '}<b>{display(last)}</b></span></div>}
  {!compact&&<><ol className="mi-history-timeline">{[...valid].slice(-3).reverse().map((p,i,rows)=>{const previous=rows[i+1]||valid.at(-4);const delta=policy?p.change_bps:previous?Number((p.value-previous.value).toFixed(4)):null;return <li key={p.period}><time>{macroPeriod(p.period,selected.frequency)}</time><div><b>{display(p)}</b><span>{Number.isFinite(delta)?policy?(delta>0?'加息 ':'降息 ')+Math.abs(delta)+'bp':'较前个已收录点'+(delta>=0?'上升 ':'下降 ')+new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(Math.abs(delta))+(selected.unit==='%'?' 个百分点':selected.unit||''):'本段首个观察值'}</span></div></li>;})}</ol>
   <details className="mi-source-details"><summary>查看全部历史数值 · {valid.length} 期</summary><div className="wt-table-scroll"><table className="mi-history-table"><thead><tr><th>{policy?'生效日期':'参考期'}</th><th>{selected.label}</th>{policy&&<th>调整</th>}</tr></thead><tbody>{[...valid].reverse().map(p=><tr key={p.period}><td>{macroPeriod(p.period,selected.frequency)}</td><td>{display(p)}</td>{policy&&<td>{p.change_bps>0?'+':''}{p.change_bps}bp</td>}</tr>)}</tbody></table></div></details>
  </>}
  {selected.latest_transform_missing&&<p className="mi-data-notice">最新观察期 {macroPeriod(selected.latest_observation_period)} 缺少对应同比基期；最近可计算值为 {periodLabel(selected)}。</p>}
 </section>;
}
