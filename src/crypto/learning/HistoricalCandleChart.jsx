import { useEffect, useRef, useState } from 'react';

const price=value=>value.toLocaleString('en-US',{maximumFractionDigits:0});

export default function HistoricalCandleChart({points,selectedDate,anchorDate,onSelect,ema,bands,overlay=null,volumeReference=null}) {
  const host=useRef(null),[width,setWidth]=useState(720);
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{if(entry.contentRect.width>0)setWidth(Math.round(entry.contentRect.width));});
    observer.observe(host.current);return()=>observer.disconnect();
  },[]);
  const left=8,right=66,top=26,bottom=278,volumeTop=304,volumeBottom=352,height=382;
  const plotWidth=Math.max(80,width-left-right),count=Math.max(10,Math.floor(plotWidth/(width<500?12:13)));
  const anchor=Math.max(0,points.findIndex(row=>row.date===anchorDate));
  const start=Math.max(0,Math.min(points.length-count,anchor-Math.floor(count*.65)));
  const visible=points.slice(start,start+count),selected=points.find(row=>row.date===selectedDate)||points.at(-1);
  const extrema=visible.flatMap(row=>[row.low,row.high,...(bands&&row.bb?[row.bb.lower,row.bb.upper]:[]),...(ema?[row.ema10,row.ema20].filter(Number.isFinite):[])]);
  if(overlay)extrema.push(...(overlay.type==='zone'?[overlay.low,overlay.high]:[overlay.first,overlay.last]));
  const low=Math.min(...extrema),high=Math.max(...extrema),pad=(high-low)*.1||1,min=low-pad,max=high+pad;
  const step=plotWidth/Math.max(visible.length,1),body=Math.max(3,Math.min(13,step*.65));
  const x=index=>left+(index+.5)*step,y=value=>bottom-(value-min)/(max-min)*(bottom-top);
  const maxVolume=Math.max(volumeReference||0,...visible.map(row=>row.volume));
  const overlayIndex=overlay?visible.findIndex(row=>row.date>=(overlay.from||overlay.end)):-1;
  const overlayX=overlayIndex>=0?x(overlayIndex)-step/2:0;
  const line=key=>visible.map((row,index)=>{const value=key.startsWith('bb.')?row.bb?.[key.slice(3)]:row[key];return Number.isFinite(value)?`${x(index)},${y(value)}`:null;}).filter(Boolean).join(' ');
  const selectedIndex=visible.findIndex(row=>row.date===selected.date);
  const selectPointer=event=>{
    const bounds=event.currentTarget.getBoundingClientRect();
    const index=Math.max(0,Math.min(visible.length-1,Math.floor(((event.clientX-bounds.left)*width/bounds.width-left)/step)));
    onSelect(visible[index].date);
  };
  const move=delta=>{const index=points.findIndex(row=>row.date===selected.date);onSelect(points[Math.max(start,Math.min(start+visible.length-1,index+delta))].date);};
  const ticks=[0,1,2,3,4].map(i=>max-(max-min)*i/4);
  return <figure className="fl-history-chart" ref={host}>
    <figcaption><span>BTCUSDT · 永续 · 1 日</span><span>价格 USDT · 时间 UTC</span></figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`BTC 历史日线，${visible[0].date} 至 ${visible.at(-1).date}。绿色为收涨，红色为收跌。用下方日期控件查看精确数值。`}>
      {ticks.map(value=><g key={value}><line className="fl-h-grid" x1={left} x2={width-right} y1={y(value)} y2={y(value)}/><text className="fl-h-axis" x={width-right+7} y={y(value)+4}>{price(value)}</text></g>)}
      {bands&&<g className="fl-h-bands wt-tone-teal"><polygon points={`${line('bb.upper')} ${visible.map((row,index)=>[row,index]).reverse().map(([row,index])=>`${x(index)},${y(row.bb.lower)}`).join(' ')}`}/><polyline points={line('bb.upper')}/><polyline points={line('bb.middle')} strokeDasharray="4 4"/><polyline points={line('bb.lower')}/></g>}
      {overlay?.type==='zone'&&overlayIndex>=0&&<g className={`fl-h-zone ${overlay.side==='support'?'wt-tone-teal':'wt-tone-purple'}`}>
        <rect x={overlayX} y={y(overlay.high)} width={width-right-overlayX} height={y(overlay.low)-y(overlay.high)}/>
        {[overlay.low,overlay.high].map((value,i)=><line key={i} x1={overlayX} x2={width-right} y1={y(value)} y2={y(value)}/>)}
        <text x={overlayX+4} y={y(overlay.high)-7}>{overlay.side==='support'?'前低':'前高'}观察区</text>
      </g>}
      {overlay?.type==='fib'&&overlayIndex>=0&&<g className="fl-h-fibonacci wt-tone-purple">
        {overlay.levels.map(level=><g key={level.ratio} className={level.ratio===overlay.ratio?'is-emphasized':''}><line x1={overlayX} x2={width-right} y1={y(level.value)} y2={y(level.value)}/><text x={overlayX+4} y={y(level.value)-4}>{Number((level.ratio*100).toFixed(1))}%</text></g>)}
        {[[overlay.start,overlay.first,'起点'],[overlay.end,overlay.last,'末点']].map(([date,value,label])=>{const i=visible.findIndex(row=>row.date===date);return i>=0&&<g key={date}><circle cx={x(i)} cy={y(value)} r="4"/><text x={Math.max(left+4,Math.min(width-right-30,x(i)))} y={y(value)-8}>{label}</text></g>;})}
      </g>}
      {visible.map((row,index)=><g key={row.date} className={row.close>=row.open?'fl-h-up':'fl-h-down'}><line x1={x(index)} x2={x(index)} y1={y(row.high)} y2={y(row.low)} strokeWidth="1.3"/><rect x={x(index)-body/2} y={y(Math.max(row.open,row.close))} width={body} height={Math.max(1.5,Math.abs(y(row.open)-y(row.close)))}/><rect className="fl-h-volume" x={x(index)-body/2} y={volumeBottom-row.volume/maxVolume*(volumeBottom-volumeTop)} width={body} height={row.volume/maxVolume*(volumeBottom-volumeTop)}/></g>)}
      {ema&&<><polyline className="fl-h-ema10" points={line('ema10')}/><polyline className="fl-h-ema20 wt-tone-purple" points={line('ema20')}/>{visible.map((row,index)=>row.cross&&<g key={row.date} className={`fl-h-cross ${row.cross} ${row.cross==='death'?'wt-tone-purple':''}`}>
        <line x1={x(index)} x2={x(index)} y1={y(row.ema10)} y2={y(row.ema10)-31}/><circle cx={x(index)} cy={y(row.ema10)} r="4"/>
        <rect x={Math.max(left,Math.min(width-right-48,x(index)-24))} y={y(row.ema10)-51} width="48" height="23" rx="4"/>
        <text x={Math.max(left+24,Math.min(width-right-24,x(index)))} y={y(row.ema10)-35} textAnchor="middle">{row.cross==='golden'?'金叉':'死叉'}</text>
      </g>)}</>}
      <text className="fl-h-axis" x={left} y={volumeTop-5}>成交量 · BTC</text><text className="fl-h-axis" x={width-right+7} y={volumeTop+12}>{(maxVolume/10000).toFixed(0)}万</text>
      {volumeReference&&<g className="fl-h-volume-reference"><line x1={left} x2={width-right} y1={volumeBottom-volumeReference/maxVolume*(volumeBottom-volumeTop)} y2={volumeBottom-volumeReference/maxVolume*(volumeBottom-volumeTop)}/><text x={left+4} y={volumeBottom-volumeReference/maxVolume*(volumeBottom-volumeTop)-4}>此前20日均量</text></g>}
      {[0,Math.floor((visible.length-1)/2),visible.length-1].map((index,i)=><text className="fl-h-axis" key={index} x={i===0?left:i===2?width-right:x(index)} y={height-6} textAnchor={i===0?'start':i===2?'end':'middle'}>{visible[index].date.slice(5)}</text>)}
      {selectedIndex>=0&&<g className="fl-h-cursor"><line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={top} y2={volumeBottom}/><circle cx={x(selectedIndex)} cy={y(selected.close)} r="4"/></g>}
      <rect x={left} y={0} width={plotWidth} height={volumeBottom} fill="transparent" onPointerMove={event=>{if(event.pointerType==='mouse')selectPointer(event);}} onPointerDown={selectPointer}/>
    </svg>
    <div className="fl-h-keyboard" tabIndex="0" role="group" aria-label="图表日期选择，使用左右方向键" onKeyDown={event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}}}>左右方向键可选 K 线；触屏点选，或使用下方日期滑块。当前显示 {visible.length} 根</div>
  </figure>;
}
