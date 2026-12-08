import { useId, useState } from 'react';
import CourseIcon from '../../learn/CourseIcon.jsx';

const FIDELITY='https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/';
const CROSS_SOURCE='https://www.cmcmarkets.com/en-gb/technical-analysis/golden-cross-and-death-cross-explained';
const TOPICS={
  support:{label:'支撑与压力',icon:'order',title:'支撑与压力：先圈价格区域，再看价格如何回应',
    intro:'支撑是下跌曾放缓或反弹的区域；压力（阻力）是上涨曾受阻或回落的区域。它们是观察位置，不是价格一定守住的墙。',
    points:['先找已经出现的低点或高点，再看相邻价位是否有多次反应。影线、实体和周期不同，画出的区域也会不同，没有唯一的精确价格。','接近区域后，分开看盘中是否触及、收盘留在哪一侧，以及后来有没有回测。支撑跌破后可能转为压力，但需要新的反应来验证。'],
    takeaway:'下方先用三根真实 K 线的低点或高点圈区。切换影线与实体，观察边界变化；圈区是教学选择，不是自动识别出的买卖信号。',source:'https://www.cmegroup.com/education/courses/technical-analysis/support-and-resistance'},
  fibonacci:{label:'斐波那契回撤',icon:'fund',title:'斐波那契回撤：把一段涨跌按比例分成参考位置',
    intro:'先选一段已经发生的上涨或下跌，用它的起点和终点作尺子。23.6%、38.2%、61.8% 来自斐波那契比率；常用的 50% 是补充参考，不是斐波那契比率。',
    points:['上涨后往回跌：从高点减去这段涨幅的相应比例。下跌后反弹：从低点加回这段跌幅的相应比例。本图 0% 在末点、100% 在起点。','比如回撤 38.2%，说的是回吐或回补这段价差的 38.2%，不是资产价格跌了 38.2%，更不是反弹概率。先交代锚点和周期，再比较水平线。'],
    takeaway:'换一组锚点，参考价就会改变。接近某条线只值得继续观察，并不保证反转；不能用未来出现的高低点补画过去的判断。',source:FIDELITY+'fibonacci-retracement'},
  volume:{label:'成交量、OI 与清算',icon:'market',title:'成交量看成交了多少，OI 看还有多少合约未平仓',
    intro:'成交量累计一段时间内的交易；未平仓量（OI）记录某个时点尚未了结的合约。清算是保证金触发交易所规则后的强制减仓或平仓，三者不是同一个数据。',
    points:['本图柱子是 Binance BTCUSDT 永续合约的日成交量，单位 BTC；用当日量除以前 20 日均量，比较同一口径的活跃程度，不代表买方净流入。','OI 需要独立快照，并核对交易所、合约、单位与时间；一笔未平仓合约有多空两方。OI 增加不等于多头更多，清算规模也不能从成交量或长影线推算。','价格在哪些区间成交最密集，需要逐笔或更细的成交分布。单根日线只有全天总量，不能把整根成交量塞进收盘价来画成交密集区。'],
    takeaway:'下面先对照真实成交量，再判断哪些结论仍缺证据。这份历史样本没有 OI 与清算记录，缺失不填成零。',source:'https://www.cmegroup.com/education/courses/introduction-to-futures/open-interest'},
  ema:{label:'先认均线',icon:'market',title:'EMA：把价格起伏平滑成一条线',
    intro:'EMA 叫「指数移动平均线」。它把历史价格加权平均，越近的价格权重越大，帮助你观察价格的大致方向。',
    points:['本图蓝线是 EMA10，紫线是 EMA20；10、20 是计算周期参数。这里每根 K 线是一天，所以按日计算。','EMA10 通常反应更快，EMA20 更平缓。它们不是只把最后 10 / 20 天相加取平均，较早价格仍有逐渐减小的影响。'],
    takeaway:'先认线，再看交叉。均线来自已经发生的价格变化，不能提前知道拐点。',source:FIDELITY+'ema'},
  golden:{label:'什么是金叉',icon:'order',title:'金叉：短均线从下方穿到长均线上方',
    intro:'在这张图里，看蓝色 EMA10 是否原来在紫色 EMA20 下方，随后上穿到它的上方。交叉发生的那一天，标记为「金叉」。',
    points:['它说明近期价格的变化，已经让反应更快的短均线超过较慢的长均线，常被用来观察走势是否转强。','蓝线已经连续在上方，只叫「短均线在上方」，并不是每天都出现一次新金叉。'],
    takeaway:'金叉不等于接下来一定上涨。震荡中可能刚金叉，几天后又死叉。',source:CROSS_SOURCE},
  death:{label:'什么是死叉',icon:'order',title:'死叉：短均线从上方穿到长均线下方',
    intro:'与金叉相反：蓝色 EMA10 原来在紫色 EMA20 上方，随后下穿到它的下方。交叉发生的那一天，标记为「死叉」。',
    points:['它说明反应更快的短均线已落到较慢的长均线下方，常被用来观察走势是否转弱。','交叉看的是两条均线的关系。出现一根阴线，或价格跌破一条均线，都不能单独叫作死叉。'],
    takeaway:'死叉不能告诉你还会跌多少，也不保证继续下跌；它可能出现在价格已经下跌之后。',source:CROSS_SOURCE},
  bands:{label:'什么是布林带',icon:'fund',title:'布林带：围绕均价、随波动伸缩的通道',
    intro:'Bollinger Bands 的中文名是「布林带」。图中的三条青色线组成一个通道，用来观察价格相对近期均价的位置，以及波动范围怎样变化。',
    points:['中轨：最近 20 根收盘价的简单平均（SMA20），与紫色 EMA20 的算法不同。上轨 / 下轨：中轨加 / 减 2 倍标准差。','「20, 2」就是 20 根 K 线、2 倍标准差。标准差衡量这些收盘价有多分散；通道变宽表示分散程度变大，变窄表示收拢。'],
    takeaway:'上轨不是必卖线，下轨不是必买线。强趋势里价格可能沿一侧运行；收窄也不能单独判断突破方向。',source:FIDELITY+'bollinger-bands'},
};

function IndicatorSketch({topic}) {
  if(['support','fibonacci','volume'].includes(topic))return <StructureSketch topic={topic}/>;
  const band=topic==='bands',death=topic==='death',cross=topic==='golden'||death;
  return <figure className="fl-indicator-sketch">
    <svg viewBox="0 0 300 122" role="img" aria-label={band?'布林带关系示意：上轨、中轨、下轨；不代表历史行情':`${TOPICS[topic].title}，关系示意；不代表历史行情`}>
      {band?<g className="wt-tone-teal">
        <path className="fl-primer-band-fill" d="M12 36 Q70 50 122 36 T236 14 L236 109 Q175 83 122 83 T12 99Z"/>
        <path className="fl-primer-band" d="M12 36 Q70 50 122 36 T236 14 M12 99 Q70 83 122 83 T236 109"/>
        <path className="fl-primer-band" strokeDasharray="5 4" d="M12 67 Q70 66 122 59 T236 62"/>
        <text x="244" y="22">上轨</text><text x="244" y="66">中轨</text><text x="244" y="113">下轨</text>
      </g>:<>
        <path className="fl-primer-slow wt-tone-purple" d={cross?'M12 61 H236':'M12 87 Q75 87 130 69 T236 47'}/>
        <path className="fl-primer-fast" d={cross?(death?'M12 18 Q78 18 124 61 T236 105':'M12 105 Q78 105 124 61 T236 18'):'M12 94 Q64 95 100 61 T158 45 T236 17'}/>
        {cross&&<><circle className="fl-primer-dot" cx="124" cy="61" r="5"/><text x="124" y="18" textAnchor="middle">{death?'向下穿过':'向上穿过'}</text></>}
        <text className="fl-primer-fast-label" x="244" y={death?110:22}>短线</text><text className="fl-primer-slow-label wt-tone-purple" x="244" y={cross?66:53}>长线</text>
      </>}
    </svg>
    <figcaption>{band?'青色：布林带三条轨道':'蓝色：EMA10 · 紫色：EMA20'}<small>关系示意 · 非历史行情</small></figcaption>
  </figure>;
}

function StructureSketch({topic}) {
  return <figure className="fl-indicator-sketch"><svg viewBox="0 0 300 142" role="img" aria-label={`${TOPICS[topic].label}关系示意，非历史行情`}>
    {topic==='support'?<>
      <g className="wt-tone-purple"><rect className="fl-primer-band-fill" x="12" y="22" width="220" height="16"/><path className="fl-primer-slow" d="M12 30H232"/><text x="240" y="34">压力</text></g>
      <g className="wt-tone-teal"><rect className="fl-primer-band-fill" x="12" y="100" width="220" height="16"/><path className="fl-primer-band" d="M12 108H232"/><text x="240" y="112">支撑</text></g>
      <path className="fl-primer-fast" d="M14 70 40 105 70 33 99 108 129 30 160 106 190 30 220 64"/>
    </>:topic==='fibonacci'?<>
      {[['0%',24],['38.2%',60],['50%',72],['61.8%',84],['100%',120]].map(([label,y])=><g key={label} className="wt-tone-purple"><path className="fl-primer-band" d={`M12 ${y}H220`} strokeDasharray="4 4"/><text x="230" y={y+4}>{label}</text></g>)}
      <path className="fl-primer-fast" d="M16 120 45 89 63 100 92 65 110 76 143 24 167 61 190 54 212 79"/>
    </>:<>
      <g className="wt-tone-teal">{[30,42,25,35,40,83].map((height,i)=><rect key={i} className="fl-primer-band-fill" x={12+i*24} y={106-height} width="16" height={height}/>)}</g>
      <path className="fl-primer-fast" d="M12 68H154" strokeDasharray="5 4"/><text x="12" y="132">成交量 / 同口径均量</text>
      <text x="176" y="44">OI ≠ 成交量</text><text x="176" y="76">清算 ≠ 跌幅</text><text x="176" y="108">各自需要数据</text>
    </>}
  </svg><figcaption>关系示意 · 非历史行情</figcaption></figure>;
}

export default function IndicatorPrimer({order,points,selectedDate,onLocate,topic,onTopicChange}) {
  const [open,setOpen]=useState(order===14||(order>=16&&order<=21));
  const structure=['support','fibonacci','volume'].includes(topic);
  const keys=(order>=19&&order<=21)||order===14?['support','fibonacci','volume']:['ema','golden','death','bands'];
  const panelId=useId(),item=TOPICS[topic],cross=topic==='golden'||topic==='death';
  // Only the currently revealed series is supplied: the guide cannot reveal a future cross.
  const sample=cross?points.findLast(row=>row.cross===topic):points.find(row=>row.date===selectedDate);
  return <section className="fl-indicator-primer" aria-label="指标入门讲解">
    <button type="button" className="fl-primer-disclosure" aria-expanded={open} aria-controls={panelId} onClick={()=>setOpen(value=>!value)}><CourseIcon name="stock"/><b>先看懂指标</b><span>概念 · 示意 · 真实案例</span><span className="fl-primer-toggle">{open?'收起 −':'展开 +'}</span></button>
    <div id={panelId} hidden={!open}>
      <div className="fl-primer-topics" role="group" aria-label="选择要学习的指标">{keys.map(key=><button key={key} type="button" aria-pressed={topic===key} onClick={()=>onTopicChange(key)}><CourseIcon name={TOPICS[key].icon}/>{TOPICS[key].label}</button>)}</div>
      <div className="fl-primer-body">
        <div><h4>{item.title}</h4><p>{item.intro}</p><ul>{item.points.map(point=><li key={point}>{point}</li>)}</ul></div>
        <IndicatorSketch topic={topic}/>
      </div>
      <p className="fl-primer-takeaway"><CourseIcon name="check"/>{item.takeaway}</p>
      <div className="fl-primer-actions"><div>{structure?<b>在下方真实 K 线上动手验证 ↓</b>:<button type="button" className="wt-button wt-primary" disabled={!sample} onClick={()=>onLocate(topic,sample.date)}>{sample?`在下图看 ${sample.date.slice(5)} ${topic==='bands'?'布林带':topic==='ema'?'两条均线':topic==='golden'?'金叉':'死叉'} →`:'当前已展示范围没有这种交叉'}</button>}{cross&&<small>本课用 EMA10 / 20 演示；常见的 50 / 200 日均线交叉使用不同参数。</small>}</div><a href={item.source} target="_blank" rel="noopener noreferrer">核对指标定义 ↗</a></div>
    </div>
  </section>;
}

const number=value=>value.toLocaleString('en-US',{maximumFractionDigits:1});

export function IndicatorReading({selected,previous,ema,bands}) {
  if(!ema&&!bands)return null;
  const fastAbove=selected.ema10>selected.ema20,fastEqual=selected.ema10===selected.ema20;
  const relation=fastEqual?'重合':fastAbove?'在上方':'在下方';
  const position=selected.close>selected.bb.upper?'收盘在上轨之外':selected.close<selected.bb.lower?'收盘在下轨之外':selected.close>=selected.bb.middle?'收盘在中轨与上轨之间':'收盘在下轨与中轨之间';
  return <div className="fl-indicator-reading" aria-label="用当前日期读指标">
    {ema&&<section><h4><CourseIcon name="order"/>{selected.date.slice(5)} · {selected.cross==='golden'?'发生金叉':selected.cross==='death'?'发生死叉':`短均线${relation}`}</h4>
      <p>{selected.cross?`比较前后两天：蓝色短均线由${fastAbove?'下方穿到上方':'上方穿到下方'}，交叉才成立。`:`蓝色 EMA10 与紫色 EMA20 ${fastEqual?'相等':`相比，${fastAbove?'更高':'更低'}`}，这一天没有新交叉。先区分「位置」与「穿越」。`}</p>
      <dl>{previous&&<div><dt>{previous.date.slice(5)} · 前一日</dt><dd><span className="fl-h-ema-key">{number(previous.ema10)}</span><span> / </span><span className="fl-h-slow-key wt-tone-purple">{number(previous.ema20)}</span></dd></div>}<div><dt>{selected.date.slice(5)} · 当前日</dt><dd><span className="fl-h-ema-key">{number(selected.ema10)}</span><span> / </span><span className="fl-h-slow-key wt-tone-purple">{number(selected.ema20)}</span></dd></div></dl><small>数值依次为 EMA10 / EMA20，单位 USDT。</small>
    </section>}
    {bands&&<section className="wt-tone-teal"><h4><CourseIcon name="fund"/>{selected.date.slice(5)} · {position}</h4><p>收盘 {number(selected.close)}，中轨 {number(selected.bb.middle)}，上轨 {number(selected.bb.upper)}，下轨 {number(selected.bb.lower)} USDT。</p><p>带宽 {selected.bb.width.toFixed(2)}%{previous?.bb?`，较前日${selected.bb.width>previous.bb.width?'扩大':selected.bb.width<previous.bb.width?'收窄':'持平'}`:''}。它描述价格相对近期均价的范围，不表示上涨或下跌的概率。</p></section>}
  </div>;
}
