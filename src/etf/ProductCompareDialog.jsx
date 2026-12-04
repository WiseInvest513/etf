import { Dialog } from '../platform/PlatformUI.jsx';
import { productRoute } from '../product/product-detail-model.js';
import { queryState } from '../tools/tools-model.js';
import './product-compare.css';

const date=value=>value?String(value).slice(0,10):'日期待确认';
const number=(value,digits=2)=>Number.isFinite(value)?value.toFixed(digits):'—';
const percentage=value=>Number.isFinite(value)?`${value>0?'+':''}${number(value)}%`:'—';
const isEtf=row=>row.product_type==='etf'||row._cat?.includes('场内');
const dated=(value,asOf)=><>{value}<small>{date(asOf)}</small></>;

export default function ProductCompareDialog({list,onClose}) {
  const rows=[
    ['类别',row=>row._cat||(isEtf(row)?'场内 ETF':'场外基金')],
    ['运作费率',row=>Number.isFinite(row.fee_rate)?`${row.fee_rate}%`:'—'],
    ['规模（亿）',row=>dated(number(row.scale),row.scale_as_of||row.scale_report_date)],
    ['近一年收益',row=>dated(percentage(row.rolling_1y),row.rolling_1y_as_of||row.nav_date)],
    ['近一年回撤',row=>dated(percentage(row.max_drawdown_1y),row._risk?.data?.as_of)],
    ['跟踪误差',row=>dated(Number.isFinite(row.track_error)?`${row.track_error}%`:'—',row.track_error_as_of)],
    ['单位净值',row=>dated(number(row.nav,4),row.nav_as_of||row.nav_date)],
    ['代销 / 平台额度',row=>isEtf(row)?'交易所买卖':dated(row.daily_limit||'—',row.subscription_as_of)],
    ['申购快照状态',row=>isEtf(row)?'交易所买卖':queryState(row).label],
    ['场内价格',row=>isEtf(row)?dated(number(row.market_price,4),row.quote_as_of):'—'],
    ['折溢价参考',row=>isEtf(row)?dated(percentage(row.premium),row.premium_as_of||row.quote_as_of):'—'],
  ];
  return <Dialog title="产品资料对比" className="etf-compare-dialog" onClose={onClose}>
    <p className="etf-compare-note">各项资料保留自己的日期。历史收益、回撤和折溢价仅供对照，实际交易请核对渠道信息。</p>
    <div className="etf-compare-scroll" role="region" aria-label="产品资料对比表，可横向滚动" tabIndex="0"><table>
      <thead><tr><th scope="col">比较项目</th>{list.map(row=><th scope="col" key={row.code}><a href={productRoute({...row,product_type:isEtf(row)?'etf':'fund'})}>{row.code}</a><span>{row.name}</span></th>)}</tr></thead>
      <tbody>{rows.map(([label,render])=><tr key={label}><th scope="row">{label}</th>{list.map(row=><td key={row.code}>{render(row)}</td>)}</tr>)}</tbody>
    </table></div>
    <p className="etf-compare-note">运作费率不含申购费、佣金及税费；规模、收益和误差采用已披露口径，缺失显示“—”。</p>
  </Dialog>;
}
