import { referenceAgainstClose } from './premium-reference.js';
import HistoryTable from './HistoryTable.jsx';
import { closingHistory, premiumCost } from './premium-insights.js';
import { premiumRanks } from './premium-ranks.js';
import './premium-ranks.css';

export function BudgetGap({value}) {
  const cost = premiumCost(value);
  if (cost === null) return <>价差待确认</>;
  return <>{cost < 0 ? '折价估算' : cost > 0 ? '溢价估算' : '平价差额'} {Math.abs(cost).toFixed(2)} 元</>;
}

export function PeerReading({rows,code,status}) {
  if (!['fresh','stale','partial'].includes(status)) return null;
  const group = premiumRanks(rows,status !== 'fresh').find(g=>g.items.some(item=>item.row.code===code));
  if (!group) return <p className="wt-premium-note">同指数、价格日、参考日及口径一致的产品不足两只，暂不比较。</p>;
  const {value} = group.items.find(item=>item.row.code===code);
  const diff = value - group.low.value;
  return <div className="wt-premium-reading">
    <strong>{group.old?'历史参考':'同组对照'} · {group.index} {group.items.length} 只</strong>
    <p>本只 {value.toFixed(2)}%，{diff===0?'处于组内最低值':<>比最低的 <a href={'/etf/'+group.low.row.code}>{group.low.row.code}</a> 高 {diff.toFixed(2)} 个百分点</>}。总支出 1 万元，<BudgetGap value={value}/>。</p>
    <p className="wt-premium-note">价格 {group.quote} · {group.source==='iopv'?'IOPV':'净值'} {group.ref} · {group.quote!==group.ref && '跨日参考，'}非实时。价差按总支出 × 折溢价率 ÷（1 + 折溢价率）估算，不含手续费。</p>
  </div>;
}

export function ClosingReading({points,meta,quote}) {
  const model = closingHistory(points,meta);
  if (model.reason) return <p className="wt-premium-note">{model.reason}</p>;
  const {latest,stats,stale}=model;
  const reference=referenceAgainstClose(quote,latest);
  return <div className="wt-premium-reading">
    {reference && <p>{reference}</p>}
    <strong>{latest.date} 同日收盘 {latest.premium.toFixed(2)}% · 历史分位{stale?'（存档）':''}</strong>
    {stats.map(s=><p key={s.window}>近 {s.window} 个交易日 · {s.start} 起 · {s.count} 个有效样本{ s.mean===null
      ? '，不足 '+s.minPoints+' 个，暂不计算均值与分位。'
      : <> · 均值 {s.mean.toFixed(2)}% · 第 {s.percentile} 百分位 · 区间 {s.min.toFixed(2)}% 至 {s.max.toFixed(2)}%</>}</p>)}
    <p className="wt-premium-note">{points.length<90 && `仅列可核实的 ${points.length} 个同日样本。`}{meta.provider && (meta.provider+'收盘价 · 天天基金净值。')}仅按同日收盘价与净值配对，取最近有效交易日样本，缺失日不补值。分位为不高于末日数值的样本占比，包含末日。跨日估算及盘中参考值不参与。</p>
    {meta.provider && <HistoryTable rows={points} type="etf"/>}
  </div>;
}
