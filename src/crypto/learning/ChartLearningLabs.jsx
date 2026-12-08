import {useState} from 'react';
import {aggregateBars,bollinger,candleParts,crossoverCount,emaSeries,mean,retracement} from './advanced-learning-model.js';
import {LabChart,LabChoices,LabMetrics,LabNote,LabRange} from './LearningLabUI.jsx';
const f=n=>Number(n.toFixed(2));
const closedBars=[{open:100,high:104,low:99,close:103,volume:80},{open:103,high:105,low:101,close:102,volume:100},{open:102,high:103,low:97,close:98,volume:120},{open:98,high:101,low:96,close:100,volume:100}];

export function CandleLab({timeline=false}) {
  const [close,setClose]=useState(106),[part,setPart]=useState('body'),[step,setStep]=useState(0);
  const updates=[{open:100,high:104,low:99,close:103},{open:100,high:110,low:98,close:108},{open:100,high:110,low:96,close:97},{open:100,high:110,low:96,close:106}];
  const bar=timeline?updates[step]:{open:100,high:110,low:96,close};
  const parts=candleParts(bar);
  const notes={body:`实体是开收之差：|${bar.close} − 100| = ${parts.body}。`,upper:`上影线从实体上缘到最高：110 − ${Math.max(100,bar.close)} = ${parts.upper}。`,lower:`下影线从最低到实体下缘：${Math.min(100,bar.close)} − 96 = ${parts.lower}。`};
  return <>{timeline?<LabChoices label="同一根 K 线的形成过程" items={[[0,'第 1 分钟'],[1,'第 2 分钟'],[2,'第 3 分钟'],[3,'第 4 分钟 · 收盘']]} value={step} onChange={setStep}/>:<><LabRange label="假设收盘价" min={96} max={110} value={close} onChange={setClose}/><LabChoices label="观察 K 线部位" items={[['body','实体'],['upper','上影线'],['lower','下影线']]} value={part} onChange={setPart}/></>}
    <div className="fl-lab-two"><LabChart bars={[bar]} label={timeline?`同一根 4 分钟 K 线 · ${step===3?'已收盘':'尚在形成'}`:'改变收盘位置 · 开 100 / 高 110 / 低 96'}/><LabMetrics items={[[timeline?'当前价 / 收盘价':'收盘价',bar.close],['实体长度',parts.body],['上 / 下影线',`${parts.upper} / ${parts.lower}`],['振幅（高 − 低）',parts.range]]}/></div>
    <LabNote>{timeline?step===3?'这根 K 线收盘为 106，开高低收至此确定；前一时刻的 97 不应被当作最终收盘价。':`现在是 ${bar.close}，这只是形成中的价格。继续观察，看看实体方向是否还会改变。`:notes[part]+' 影线记录曾经到过的价格，不能单凭它判断下一根方向。'}</LabNote><p className="fl-caption">固定教学序列，不对应真实资产。{timeline?'四个时刻是同一根 K 线的更新，不是四根独立 K 线。':'只改变收盘价，开盘和高低点保持不变。'}</p></>;
}

export function VolumeLab() {
  const [volume,setVolume]=useState(200),[direction,setDirection]=useState('up');
  const history=[80,100,120,100],average=mean(history);
  return <><LabChoices label="价格变化方向" items={[["up","价格上涨 2%"],["down","价格下跌 2%"]]} value={direction} onChange={setDirection}/><LabRange label="当前已收盘成交量" min={20} max={300} step={10} value={volume} onChange={setVolume} unit=" 单位"/><div className="fl-volume-bars" role="img" aria-label={`前四期成交量 80、100、120、100，本期 ${volume}`}>{[...history,volume].map((v,i)=><div key={i}><span>{v}</span><i style={{height:`${v/3}px`}} className={i===4?'is-current':''}/><small>{i===4?'本期':`前 ${4-i} 期`}</small></div>)}</div><LabMetrics items={[["前四期平均",average],["本期 / 历史均量",`${f(volume/average)}×`],["同周期价格",direction==='up'?'+2%':'−2%']]}/><LabNote>同样{direction==='up'?'上涨':'下跌'} 2%，当前成交量为前四期均量的 {f(volume/average)} 倍。它描述参与活跃度；每笔成交都有买方和卖方，不能据此断言谁在“吸筹”。</LabNote><p className="fl-caption">五个等长、已收盘窗口；均量不含本期。跨平台、币种或不同长度周期的成交量不能直接这样比较。</p></>;
}

export function TimeframeLab() {
  const [size,setSize]=useState(1);const bars=aggregateBars(closedBars,size),all=aggregateBars(closedBars,4)[0];
  return <><LabChoices label="合并观察周期" items={[[1,'4 根 · 1 小时'],[2,'2 根 · 2 小时'],[4,'1 根 · 4 小时']]} value={size} onChange={setSize}/><LabChart bars={bars} label={`同一段教学成交 · 合并为 ${size} 小时 K 线`}/><div className="fl-data-scroll"><table className="fl-lab-table"><caption>合并后的开、高、低、收与成交量</caption><thead><tr>{['窗口','开','高','低','收','量'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{bars.map((bar,i)=><tr key={i}><th>{i+1}</th>{['open','high','low','close','volume'].map(key=><td key={key}>{bar[key]}</td>)}</tr>)}</tbody></table></div><LabNote>这 4 小时从 {all.open} 收到 {all.close}，但中间曾到 {all.high}、{all.low}。大周期收平，不代表小周期没有明显波动。</LabNote><p className="fl-caption">合并使用首根开盘、区间最高/最低、末根收盘及成交量之和；这里只合并已收盘的完整窗口。</p></>;
}

export function EmaLab({ordering=false}) {
  const [last,setLast]=useState(110),[period,setPeriod]=useState(3),[mode,setMode]=useState('trend');
  const warm=Array(10).fill(100),prices=ordering?[...warm,...(mode==='trend'?[101,102,103,104,105,106,107,108]:[104,96,104,96,104,96,104,96])]:[...warm,100,100,last];
  const fast=emaSeries(prices,ordering?3:period),slow=emaSeries(prices,9),crosses=crossoverCount(fast,slow);
  return <>{ordering?<LabChoices label="均线对照情景" items={[["trend","连续抬高"],["range","反复震荡"]]} value={mode} onChange={setMode}/>:<><LabChoices label="EMA 周期" items={[[3,'EMA 3'],[5,'EMA 5'],[9,'EMA 9']]} value={period} onChange={setPeriod}/><LabRange label="最新已收盘价格" min={90} max={120} value={last} onChange={setLast}/></>}
    <LabChart series={[{label:'收盘价',values:prices},{label:`EMA ${ordering?3:period}`,values:fast,tone:'teal'},...(ordering||period!==9?[{label:'EMA 9',values:slow,tone:'purple'}]:[])]} label={ordering?'同一价格序列 · 短长均线对照':'一笔新收盘价，怎样进入 EMA？'}/>
    <LabMetrics items={[[`EMA ${ordering?3:period} 最新值`,f(fast.at(-1))],[!ordering&&period===9?'前一时刻 EMA 9':'EMA 9 最新值',!ordering&&period===9?f(slow.at(-2)):f(slow.at(-1))],[ordering?'有效交叉次数':'新价格权重',ordering?crosses:`${f(2/(period+1)*100)}%`]]}/>
    <LabNote>{ordering?`短均线当前${fast.at(-1)>slow.at(-1)?'高于':'低于'}长均线；这段样本发生 ${crosses} 次上下交叉。震荡中可能反复出现信号，交叉数量不是交易机会或胜率。`:`本例此前 EMA 为 100：新值 = ${f(2/(period+1))} × ${last} + ${f(1-2/(period+1))} × 100 = ${f(fast.at(-1))}。短周期对同一新价格反应更快。`}</LabNote><p className="fl-caption">教学周期 3 / 5 / 9，不是参数建议。首 N 个收盘价的简单平均作初值，之后权重为 2 ÷ (N + 1)；样本前 10 个值均为 100。</p></>;
}

export function BollingerLab() {
  const [amplitude,setAmplitude]=useState(1),[price,setPrice]=useState(106);
  const prices=Array.from({length:20},(_,i)=>100+(i%2?amplitude:-amplitude)),band=bollinger(prices);
  return <><LabRange label="历史波动幅度" min={1} max={5} value={amplitude} onChange={setAmplitude}/><LabRange label="新一根未收盘价格" min={90} max={110} value={price} onChange={setPrice}/><LabChart series={[{label:'20 个历史收盘价',values:[...prices,null]},{label:'新观测价',tone:'teal',values:[...Array(20).fill(null),price]}]} band={{low:band.lower,high:band.upper}} levels={[{label:'中轨',value:band.middle,tone:'purple'}]} label="固定历史窗口计算通道，再观察新价格"/><LabMetrics items={[["下轨 / 上轨",`${f(band.lower)} / ${f(band.upper)}`],["带宽 / 中轨",`${f(band.width)}%`],["观测位置",price>band.upper?'高于上轨':price<band.lower?'低于下轨':'通道内']]}/><LabNote>均价同为 100，波动扩大时通道也变宽。价格触及或越过轨道，只描述相对位置，不能直接推导“该反转了”。</LabNote><p className="fl-caption">20 个收盘价在 100 ± 幅度间交替。中轨为简单均值，上下轨为均值 ± 2 倍总体标准差；新观测价尚未收盘，不计入本窗口。</p></>;
}

export function ZoneLab() {
  const [width,setWidth]=useState(1),[price,setPrice]=useState(100);
  const lows=[99.2,100.4,99.8,100.9],inside=lows.filter(v=>Math.abs(v-100)<=width).length;
  return <><LabRange label="观察区域半宽" min={0} max={3} step={0.5} value={width} onChange={setWidth}/><LabRange label="新的假设收盘价" min={95} max={105} step={0.5} value={price} onChange={setPrice}/><LabChart series={[{label:'已知低点',values:[...lows,null]},{label:'新收盘',values:[null,null,null,null,price],tone:'teal'}]} band={{low:100-width,high:100+width}} label="围绕 100 观察多次低点，不只盯一条线"/><LabMetrics items={[["观察范围",`${100-width}–${100+width}`],["覆盖的已知低点",`${inside} / 4`],["新收盘位置",price<100-width?'区域下方':price>100+width?'区域上方':'区域内']]}/><LabNote>{price<100-width?'新收盘已在当前区域下方。先承认原先观察条件改变，不能为了保住判断而事后无限扩大区域。':'区域容纳了不同价位的反应，但覆盖更多低点不代表支撑更可靠。范围越宽，失效距离和仓位预算也需要重算。'}</LabNote><p className="fl-caption">四个低点是教学样本，连线只用于定位，不代表完整价格路径。观察区域没有确定的保护作用。</p></>;
}

export function FibonacciLab() {
  const [high,setHigh]=useState(120),[direction,setDirection]=useState('up');
  const levels=[0.382,0.5,0.618].map(r=>({label:`${r*100}%`,value:retracement(100,high,r,direction),tone:r===0.5?'teal':'purple'}));
  return <><LabChoices label="所选波段方向" items={[["up","100 → 高点 · 上涨段"],["down","高点 → 100 · 下跌段"]]} value={direction} onChange={setDirection}/><LabRange label="所选高点锚定" min={110} max={140} value={high} onChange={setHigh}/><LabChart series={[{label:'所选波段',values:direction==='up'?[100,high]:[high,100]}]} levels={levels} label="换一个锚点，整组参考位置都会改变"/><LabMetrics items={levels.map(level=>[level.label,f(level.value)])}/><LabNote>{direction==='up'?`${high} − (${high} − 100) × 38.2%`:`100 + (${high} − 100) × 38.2%`} = {f(levels[0].value)}。先说明周期和端点，再讨论参考位置；不能先选想要的结果，再倒推锚点。</LabNote><p className="fl-caption">50% 是常用附加回撤位，并非斐波那契比率。各条线只是选定波段的比例位置，不给出反弹概率。</p></>;
}

export function ContextLab() {
  const [scenario,setScenario]=useState(0),[layer,setLayer]=useState('oi');
  const rows=[{oi:'+5%',volume:'1.8×',liquidation:'空单清算较多',note:'价格上涨、合约张数增加：未平仓规模扩大，但每份合约同时有多空双方，不能只归因为新增多头。'},{oi:'−5%',volume:'1.8×',liquidation:'空单清算较多',note:'价格同样上涨，但未平仓张数减少。平仓或去杠杆可能参与其中，不能单凭这组数字确定谁在主动推动。'},{oi:'缺失',volume:'未对齐',liquidation:'数据延迟',note:'先保留“价格上涨”的已知事实；窗口或数据缺失时，不补写资金和清算故事。'}];
  const row=rows[scenario];
  return <><LabChoices label="市场语境情景" items={[[0,'情景 A'],[1,'情景 B'],[2,'情景 C · 缺数据']]} value={scenario} onChange={setScenario}/><LabMetrics items={[["同一小时价格",'+3%'],['OI · 合约张数变化',row.oi],['成交量 / 前期均量',row.volume]]}/><LabChoices label="补充观察层" items={[["oi","OI 与价格"],["liquidation","清算记录"],["profile","成交分布"]]} value={layer} onChange={setLayer}/><LabNote>{layer==='oi'?row.note:layer==='liquidation'?`${row.liquidation}。清算数据记录已经触发的强制平仓，不是未来会被触发的仓位地图。不同平台覆盖也不完整。`:scenario===2?'成交分布也缺少对齐样本，暂不展示分布。切换情景 A 或 B，再观察已成交量的分布。':'教学区间 98–100 / 100–102 / 102–104 的已成交数量为 30 / 60 / 10。中间区间成交更集中，只能说明过去在哪里成交较多，不能代表还挂在那里等待成交的买单。'}</LabNote><p className="fl-caption">全为假设的单一平台、同一小时样本。OI 使用合约张数，避免把价格上涨导致的名义金额变化误当成开仓增加。</p></>;
}
