import { premiumRanks } from './premium-ranks.js';
import './premium-ranks.css';

const pct = value => value.toFixed(2) + '%';

export default function PremiumRanks({rows,hrefFor,historical}) {
  const groups = premiumRanks(rows,historical);
  if (!rows.length) return null;
  return <section className="pm-premium-ranks" aria-label="同指数折溢价排行">
    {!groups.length && <span>当前筛选中，同指数、同日期及同口径的产品不足两只，暂不排名。</span>}
    {groups.map(({key,index,items,low,high,gap,old,source,quote,ref})=>
      <details key={key}>
        <summary>
          <strong>{index} · {items.length} 只</strong>{' '}
          {old && <b>历史参考 </b>}
          <span>最低 {low.row.code} · {pct(low.value)}</span>{' '}
          <span>最高 {high.row.code} · {pct(high.value)}</span>{' '}
          <span>相差 {gap.toFixed(2)} 个百分点</span>{' '}
          <small>价格 {quote} · {source==='iopv'?'IOPV':'净值'} {ref}</small>{' '}
          <em>折溢价排行</em>
        </summary>
        <ol>{items.map(({row,value})=><li key={row.code}><a href={hrefFor(row)}>{row.code} {row.name}</a> · {pct(value)}</li>)}</ol>
      </details>)}
  </section>;
}
