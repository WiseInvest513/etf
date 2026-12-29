import { etfPremiumView } from '../data/model.js';
import { BudgetGap } from './PremiumInsights.jsx';
import { premiumRanks } from './premium-ranks.js';
import './premium-ranks.css';

const pct = value => value.toFixed(2) + '%';

export default function PremiumRanks({rows,hrefFor,historical,onHistory,onCompare,compareList}) {
  const groups = premiumRanks(rows,historical);
  if (!rows.length) return null;
  const mismatches = rows.map(row=>({row,view:etfPremiumView(row)}))
    .filter(({view})=>view.alignment==='misaligned' || view.kind==='misaligned');
  return <section className="pm-premium-ranks" aria-label="同指数折溢价排行">
    {mismatches.length>0 && <details>
      <summary><strong>{mismatches.length} 只日期错位</strong> · 不参加排行，查看价格与参考日</summary>
      <p className="wt-premium-note">净值与收盘价相隔超过一个工作日，或参考时间不匹配。请核对原始日期，历史参考不代表实时折溢价。</p>
      <ul className="wt-rank-mismatches">{mismatches.map(({row,view})=><li key={row.code}>
        <a href={hrefFor(row)}><span>{row.code}</span> {row.name}</a>
        {view.dateNote && <span className="wt-rank-dates">
          {view.dateNote.split(' · ').map(note=><span key={note}>{note}</span>)}
        </span>}
      </li>)}</ul>
    </details>}
    {!groups.length && <span>当前筛选中，同指数、同日期及同口径的产品不足两只，暂不排名。</span>}
    {groups.map(({key,index,items,low,high,gap,old,source,quote,ref})=>
      <details key={key}>
        <summary>
          <strong>{index} · {items.length} 只</strong>{' '}
          {old && <b>历史参考 </b>}
          <span>最低 {low.row.code} · {pct(low.value)}</span>{' '}
          <span>最高 {high.row.code} · {pct(high.value)}</span>{' '}
          <span>相差 {gap.toFixed(2)} 个百分点</span>{' '}
          <small>{source==='iopv'?'IOPV 参考':quote===ref?'同日收盘':'跨日估算'} · 价格 {quote} · {source==='iopv'?'IOPV':'净值'} {ref}</small>{' '}
          <em>折溢价排行</em>
        </summary>
        <p className="wt-premium-note">以本组最低折溢价率为基准。总支出 1 万元的参考价差 = 1 万元 × 折溢价率 ÷（1 + 折溢价率），不含手续费。{quote!==ref && '价格与参考值跨日，'}仅供对照，非实时。</p>
        <ol>{items.map(({row,value})=>{
          const selected = compareList.some(item=>item.code===row.code);
          const full = compareList.length >= 4 && !selected;
          return <li key={row.code}><div className="wt-rank-row">
            <a href={hrefFor(row)}>{row.code} {row.name}</a>
            <strong>{pct(value)}</strong>
            <span>{value===low.value?'组内最低':'高 '+(value-low.value).toFixed(2)+' 个百分点'}</span>
            <span><BudgetGap value={value}/></span>
            <div>
              <button type="button" className="pm-button" onClick={event=>onHistory(row.code,event)}>看历史</button>
              <button type="button" className="pm-button" disabled={full} aria-pressed={selected} onClick={()=>onCompare(row)}>
                {selected?'取消对比':full?'对比已满':'加入对比'}
              </button>
            </div>
          </div></li>;
        })}</ol>
      </details>)}
  </section>;
}
