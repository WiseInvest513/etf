export function LabChoices({label,items,value,onChange}) {
  return <div className="wt-tabs" role="group" aria-label={label}>{items.map(([id,title])=><button key={id} aria-pressed={value===id} onClick={()=>onChange(id)}>{title}</button>)}</div>;
}
export function LabRange({label,value,min,max,step=1,onChange,unit=''}) {
  return <label className="fl-range">{label}<b>{value}{unit}</b><input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={event=>onChange(Number(event.target.value))}/></label>;
}
export function LabMetrics({items}) {
  return <div className="fl-metrics" aria-live="polite">{items.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>;
}
export function LabNote({children}) {return <p className="fl-insight" aria-live="polite">{children}</p>;}
export function LabChart({series=[],bars=[],levels=[],band,label}) {
  const values=[...series.flatMap(row=>row.values.filter(Number.isFinite)),...bars.flatMap(bar=>[bar.low,bar.high]),...levels.map(level=>level.value),...(band?[band.low,band.high]:[])];
  const min=Math.min(...values),max=Math.max(...values),span=Math.max(2,max-min),y=value=>158-(value-min+span*.1)/(span*1.2)*136;
  const count=Math.max(bars.length,...series.map(row=>row.values.length)),length=Math.max(2,count);
  const x=index=>count===1?280:20+index*520/(length-1);
  return <figure className="fl-lab-chart"><figcaption>{label}</figcaption><svg viewBox="0 0 560 180" preserveAspectRatio="none" role="img" aria-label={label}>
    {[35,90,145].map(v=><path key={v} d={`M10 ${v}H550`} className="fl-lab-grid"/>)}
    {band&&<rect x="10" y={y(band.high)} width="540" height={y(band.low)-y(band.high)} className="fl-lab-band"/>}
    {levels.map(level=><path key={level.label} d={`M10 ${y(level.value)}H550`} className={`fl-lab-level fl-lab-${level.tone||'purple'} wt-tone-${level.tone||'purple'}`}/>)}
    {bars.map((bar,index)=><g key={index} className={bar.close>=bar.open?'fl-lab-up':'fl-lab-down'}><path d={`M${x(index)} ${y(bar.high)}V${y(bar.low)}`} strokeWidth="2"/><rect x={x(index)-Math.min(12,180/length)} y={Math.min(y(bar.open),y(bar.close))} width={Math.min(24,360/length)} height={Math.max(2,Math.abs(y(bar.open)-y(bar.close)))}/></g>)}
    {series.map(row=>{const pts=row.values.map((value,index)=>value===null?null:[x(index),y(value)]).filter(Boolean);return <g key={row.label} className={`fl-lab-${row.tone||'blue'} wt-tone-${row.tone||'blue'}`}><polyline points={pts.map(point=>point.join(',')).join(' ')} className="fl-lab-line"/>{pts.length>0&&<circle cx={pts.at(-1)[0]} cy={pts.at(-1)[1]} r="3.5"/>}</g>;})}
  </svg><div className="fl-lab-legend">{series.map(row=><span key={row.label} className={`fl-lab-${row.tone||'blue'} wt-tone-${row.tone||'blue'}`}><i/>{row.label}</span>)}{levels.map(row=><span key={row.label} className={`fl-lab-${row.tone||'purple'} wt-tone-${row.tone||'purple'}`}><i/>{row.label} {Number(row.value.toFixed(2))}</span>)}{band&&<span>观察区域 {band.low}–{band.high}</span>}</div></figure>;
}
