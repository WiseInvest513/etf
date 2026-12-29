import { premiumHistoryView } from '../data/model.js';
import { entryCosts } from '../tools/tools-model.js';

const basis = 'same_day_close_vs_same_day_nav';

// Treat one yuan of consideration as containing both NAV and premium.
// Outside the calculator's supported range, don't silently clamp a discount.
export function premiumCost(value) {
  if (!Number.isFinite(value) || value <= -100) return null;
  if (value < -99) return 10000 * value / (100 + value);
  return entryCosts({ amount: 10000, premium: value, commission: 0, minimum: 0 }).premium;
}

export function closingHistory(points, {source, status}) {
  if (source === 'reference') return { reason: '仅有参考快照，不计算历史均值和分位。' };
  if (!['cache', 'live', 'lkg'].includes(source) || !['fresh', 'stale'].includes(status)) {
    return { reason: '同日收盘价和净值记录暂不可用。' };
  }
  const days = new Map();
  for (const item of points || []) {
    const date = item?.full_date;
    if (item?.basis !== basis || !Number.isFinite(item.premium) || item.premium <= -100
      || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
      || new Date(date).toISOString().slice(0,10) !== date) continue;
    if (days.has(date) && days.get(date) !== item.premium) days.set(date, null);
    else days.set(date, item.premium);
  }
  const rows = [...days].filter(([,v])=>v !== null).sort(([a],[b])=>a.localeCompare(b))
    .map(([date,premium])=>({date,premium,basis}));
  const latest = rows.at(-1);
  if (!latest) return { reason: '暂无可核对的同日收盘价与净值样本。' };
  const {windows} = premiumHistoryView(rows,{currentPremium:latest.premium,canAlert:true});
  const stats = [30,90].map(n=>{
    const sample = rows.slice(-n);
    const mean = sample.reduce((sum,item)=>sum + item.premium,0) / sample.length;
    return {...windows[n], start:sample[0].date, mean:windows[n].status === 'ok' ? mean : null};
  });
  return {latest, stats, stale:status==='stale'||source==='lkg'};
}
