import { csvCell } from './tools-model.js';
import { quotaView, premiumView } from './tool-public-data.js';
import { querySnapshotState } from './query-table-model.js';

export function querySnapshotCsv(rows,mode='quota') {
  const common = [['代码',r=>r.code],['名称',r=>r.name],['运作费率(%)',r=>r.fee_rate],['规模(亿)',r=>r.scale],['规模报告期',r=>r.scale_as_of],['1年收益(%)',r=>r.rolling_1y],['收益日期',r=>r.rolling_1y_as_of||r.nav_date],['跟踪误差(%)',r=>r.track_error],['误差披露日期',r=>r.track_error_as_of],['单位净值',r=>r.nav],['净值日期',r=>r.nav_as_of||r.nav_date]];
  const fields=mode==='quota'?
    [...common,['本行份额',r=>r.shareLabel],['本行代码代销额度',r=>quotaView(r).value],['快照申购状态',r=>({open:'开放',limited:'限额',suspended:'暂停',unknown:'待确认'})[querySnapshotState(r,'quota')]],['数据状态',r=>quotaView(r).fresh?'有效快照':'历史/待确认'],['额度日期',r=>r.subscription_as_of],['关联份额代码',r=>r.code_c]]:
    [...common,['场内价格',r=>r.market_price],['价格日期',r=>premiumView(r).quoteDate],['折溢价(%)',r=>premiumView(r).value],['折溢价口径',r=>premiumView(r).label==='跨日估算'?'跨日对照（估算）':premiumView(r).label],['净值对照日期',r=>premiumView(r).navDate],['成交额(亿)',r=>r.turnover_cny_100m??r.volume]];
  return '\uFEFF'+[fields.map(([label])=>label),...rows.map(row=>fields.map(([,read])=>read(row)))].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
