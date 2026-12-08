import { bollinger, emaSeries, mean } from './advanced-learning-model.js';

// Indicators are calculated on the entire dated warm-up series, before any
// display window/replay cut. Each value uses only this candle and its past.
export function historicalSeries(candles) {
  const closes=candles.map(row=>row.close),fast=emaSeries(closes,10),slow=emaSeries(closes,20);
  let previousSign=0;
  return candles.map((row,index)=>{
    const sign=fast[index]===null||slow[index]===null?0:Math.sign(fast[index]-slow[index]);
    const cross=sign&&previousSign&&sign!==previousSign?(sign>0?'golden':'death'):null;
    if(sign)previousSign=sign;
    return {...row,ema10:fast[index],ema20:slow[index],cross,
      bb:index<19?null:bollinger(closes.slice(index-19,index+1)),
      change:index?(row.close/candles[index-1].close-1)*100:null,
      volumeRatio:index<20?null:row.volume/mean(candles.slice(index-20,index).map(item=>item.volume)),
    };
  });
}

export function caseSeries(series, study, through=study.end) {
  return series.filter(row=>row.date>=study.start&&row.date<=study.end&&row.date<=through);
}

export const BTC_CASES = [
  {id:'rally',label:'上行与放量',period:'2024.01–03',start:'2024-01-20',end:'2024-03-15',focus:'2024-02-28',
    title:'BTC 上行时，均线与布林带怎么变化？',
    events:[
      {date:'2024-02-01',title:'EMA 金叉',note:'EMA10 在这根日线收盘后上穿 EMA20。交叉描述已经发生的价格变化，此时并不知道后面会涨到哪里。'},
      {date:'2024-02-08',title:'收盘越过上轨',note:'收盘 45,269.1，高于当日布林上轨约 45,127.3。上轨由过去 20 根收盘计算，越过上轨并不自动等于“应该卖出”。'},
      {date:'2024-02-28',title:'放量与带宽扩大',note:'这一天收盘上涨约 9.48%，最高 64,300，最低 56,730.1。把成交量与之前 20 日比较，再观察布林带扩张，不把高成交量直接当成买方净流入。'},
      {date:'2024-03-05',title:'新高后的长影线',note:'日内最高 69,350、最低 59,112，收盘 63,747.4。日线记录了范围，却不能说明先到高点还是先到低点；不能用它判定一笔止盈止损谁先触发。'},
    ]},
  {id:'pullback',label:'回落与修复',period:'2024.04–05',start:'2024-04-01',end:'2024-05-25',focus:'2024-04-13',
    title:'急跌之后，价格与指标会同时修复吗？',
    events:[
      {date:'2024-04-13',title:'EMA 死叉',note:'EMA10 下穿 EMA20，当天最低 59,652.5，收盘回到 63,939.7。均线在价格下跌后才发生交叉；它不是提前知道最低价的信号。'},
      {date:'2024-05-01',title:'再次探低',note:'最低 56,537.7、收盘 58,307.6，收盘位于布林下轨之外。跌破下轨表示相对近期分布的偏离，不保证下一根马上反弹。'},
      {date:'2024-05-16',title:'重新金叉',note:'EMA10 重新上穿 EMA20，收盘 65,217.7。比较它与 5 月 1 日低点的时间差，理解平滑指标如何以滞后换取更少的日间噪声。'},
    ]},
  {id:'shock',label:'急跌与反复交叉',period:'2024.07–08',start:'2024-07-10',end:'2024-08-31',focus:'2024-08-05',
    title:'BTC 急跌、反弹，为什么信号会相互矛盾？',
    events:[
      {date:'2024-08-03',title:'EMA 死叉',note:'EMA10 下穿 EMA20，当日收盘 60,684.6。用“只看到这一天”隐藏后续，再逐日观察；当时仍不能由死叉确定下跌幅度。'},
      {date:'2024-08-05',title:'急跌与下影线',note:'最低 48,888、最高 58,286.9、收盘 54,003.1；成交约 128.20 万 BTC。收盘较前日下跌约 7.12%，但日内波动更大，不能只用收盘跌幅估计持仓风险。'},
      {date:'2024-08-08',title:'大涨，短均线仍在下方',note:'收盘 61,659.8，较前日上涨约 11.90%，但 EMA10 仍低于 EMA20。价格反弹与均线结构可以暂时不一致，先区分观察周期。'},
      {date:'2024-08-23',title:'重新金叉',note:'收盘 64,019.9，EMA10 再次上穿 EMA20。先停在这里写下观察，再揭开后续，检验“一次交叉就确认趋势”的想法。'},
      {date:'2024-08-29',title:'六天后又死叉',note:'收盘 59,323.2，EMA10 再次下穿 EMA20。间隔很短的反向交叉说明信号可能反复；一段历史案例不能用来证明交叉策略的长期胜率。'},
    ]},
];

const LESSON_FOCUS = {
  12:['shock','2024-08-05','把这根长下影线拆成开、高、低、收。收盘跌幅能代表日内最大波动吗？'],
  13:['rally','2024-03-05','这是一根已闭合的 UTC 日线。高低点先后顺序能从日线确定吗？需要什么更细的数据？'],
  14:['rally','2024-02-28','比较当日成交量与此前 20 日均量；放量说明交易更活跃，能证明买方净流入吗？'],
  15:['pullback','2024-05-01','先标记更低的高点和低点，再看之后的修复。单根反弹足以改变日线结构吗？'],
  16:['rally','2024-02-08','打开 EMA10 / EMA20，比较两条线对上涨的反应。哪个更快，为什么仍有滞后？'],
  17:['shock','2024-08-23','停在 8 月 23 日金叉，逐日揭开后续。六天内会发生什么？交叉能保证趋势延续吗？'],
  18:['rally','2024-02-28','打开布林带，比较 2 月 8 日与 28 日的带宽。触及上轨后，为什么价格还能沿上轨运行？'],
  19:['pullback','2024-05-01','观察多根 K 线反复经过的价格范围。区分盘中穿越和收盘位置，不用一条精确价格线替代区域。'],
  20:['pullback','2024-05-04','固定 4 月 8 日高点，切换 4 月 13 日与 5 月 1 日低点，38.2% 参考价会变多少？锚点变化为什么会影响判断？'],
  21:['shock','2024-08-05','这张图只有成交价与成交量。它能证明 OI 下降或发生了多少强平吗？缺少的数据，应明确保留为空。'],
  22:['shock','2024-08-29','比较 8 月 23 日和 29 日两次相反交叉，再与 2 月的上行片段对照。相同指标在不同环境里有什么差异？'],
  23:['shock','2024-08-08','上涨 11.90% 与 EMA10 仍在 EMA20 下方同时成立。分别记录价格、均线和成交量证据，避免把同一价格变化算成三票。'],
  24:['shock','2024-08-23','用“只看到这一天”停在金叉当日。先写触发条件、等待确认的证据与失效条件，再揭开下一天。'],
  25:['shock','2024-08-03','从 8 月 3 日收盘开始逐日回看。每揭开一根，比较实际变化与原先判断；日线不能还原日内成交顺序。'],
  26:['shock','2024-08-23','选一个案例，用自己的话说明：当时看到了什么、缺少什么、什么会推翻判断。再回到原理练习完成毕业检查。'],
};

export function lessonCase(order) {
  const [id,date,prompt]=LESSON_FOCUS[order]||['shock','2024-08-05','结合这段实际日线，再回到原理练习核对风险。成交价 K 线不能还原标记价格、强平或订单成交。'];
  return {study:BTC_CASES.find(item=>item.id===id),date,prompt};
}
