import { freshAt, isNumber, marketStage } from './market-model.js';

export function relativeStrength(rows = [], period = '24h') {
  const field = period === '7d' ? 'change_7d_pct' : 'change_24h_pct';
  const btc = rows.find(row => row.symbol === 'BTC' && row.group === 0);
  if (!isNumber(btc?.[field])) return { btc, rows: [] };
  // Select by market cap before comparing performance; do not cherry-pick winners.
  const sample = rows.filter(row => row.group === 0 && row.symbol !== 'BTC' && isNumber(row.market_cap_usd))
    .sort((a, b) => b.market_cap_usd - a.market_cap_usd).slice(0, 6);
  return { btc, rows: sample.filter(row => isNumber(row[field])).map(row => ({ ...row, change: row[field], difference: row[field] - btc[field] })).sort((a, b) => b.difference - a.difference) };
}

export function marketObservation(payload, options = {}) {
  const stage = marketStage(payload, options);
  const titles = { '恐惧 · 多头去杠杆': '关注卖压是否缓和', '防御 · 下行承压': '等待价格与情绪共同改善', '贪婪 · 追涨升温': '上涨能否得到更多资产响应', '修复观察': '价格修复，还需要持续性', '风险偏好回升': '观察上涨覆盖面能否延续', '分歧 · 震荡观察': '等待市场信号形成共识' };
  return { ...stage, headline: stage.available ? titles[stage.title] : '等待有效数据，再作判断' };
}

export function recentEvents(items = [], { now = Date.now(), limit = 3 } = {}) {
  const ids = new Set();
  return items.filter(item => {
    if (!item?.id || ids.has(item.id) || !freshAt(item.published_at, 7 * 86400, now)) return false;
    ids.add(item.id); return true;
  }).sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)).slice(0, limit);
}
