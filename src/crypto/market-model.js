export const isNumber = value => typeof value === 'number' && Number.isFinite(value);
export const changeClass = value => !isNumber(value) || value === 0 ? 'cm-neutral' : value > 0 ? 'cm-up' : 'cm-down';
export const shareText = value => isNumber(value) ? `${value.toFixed(2)}%` : '—';
export function freshAt(value, seconds, now = Date.now()) {
  const age = now - new Date(value || '').getTime();
  return Number.isFinite(age) && age >= -60000 && age <= seconds * 1000;
}
export function sentimentName(value) {
  if (!isNumber(value) || value < 0 || value > 100) return '暂无指数';
  return value <= 25 ? '极度恐惧' : value <= 46 ? '恐惧' : value <= 54 ? '中性' : value <= 75 ? '贪婪' : '极度贪婪';
}
export function marketBreadth(universe = []) {
  const sample = universe.filter(row => row.group === 0).slice(0, 500);
  const valid = sample.filter(row => isNumber(row.change_24h_pct));
  return { total: sample.length, valid: valid.length, up: valid.filter(row => row.change_24h_pct > 0).length,
    down: valid.filter(row => row.change_24h_pct < 0).length, flat: valid.filter(row => row.change_24h_pct === 0).length };
}
export function marketStage(payload, { now = Date.now(), failed = false } = {}) {
  const data = payload?.data, global = data?.global, sentiment = data?.sentiment?.at(-1), liq = data?.liquidation;
  const breadth = marketBreadth(data?.universe), day = liq?.periods?.['24h'];
  const available = payload?.status === 'fresh' && !failed && freshAt(data?.as_of, 300, now)
    && freshAt(global?.as_of, 1800, now) && freshAt(sentiment?.as_of, 172800, now) && freshAt(liq?.as_of, 900, now)
    && isNumber(global?.change_24h_pct) && isNumber(sentiment?.value) && isNumber(day?.total_usd)
    && day.total_usd > 0 && isNumber(day.long_usd) && breadth.valid >= 50 && breadth.valid / breadth.total >= .8;
  if (!available) return { title: '等待有效数据', tone: 'neutral', description: '行情、情绪或清算数据缺失 / 延迟时，暂停阶段判断。下方保留各指标原始时间。', breadth };
  const fear = sentiment.value, change = global.change_24h_pct, up = breadth.up / breadth.valid, down = breadth.down / breadth.valid;
  const longShare = day.long_usd / day.total_usd;
  let title = '分歧 · 震荡观察', tone = 'neutral', description = '情绪、涨跌家数与总市值暂未形成一致方向，继续观察信号是否收敛。';
  if (fear <= 25 && change < 0 && down >= .6 && longShare >= .65) {
    title = '恐惧 · 多头去杠杆'; tone = 'down'; description = '低情绪、普遍下跌与多单清算占优同时出现，市场正在承受下行压力；尚不能据此确认底部。';
  } else if (fear < 47 && change < 0 && down >= .55) {
    title = '防御 · 下行承压'; tone = 'down'; description = '情绪偏弱，总市值回落且下跌资产占多数，风险偏好仍偏低。';
  } else if (fear >= 75 && change > 0 && up >= .6) {
    title = '贪婪 · 追涨升温'; tone = 'up'; description = '高情绪与普遍上涨同向，市场热度升高；关注上涨能否延续及杠杆波动。';
  } else if (fear < 55 && change > 0 && up >= .55) {
    title = '修复观察'; tone = 'up'; description = '价格与涨跌家数先行改善，情绪仍未明显转热，需要后续数据验证持续性。';
  } else if (fear >= 55 && change > 0 && up >= .55) {
    title = '风险偏好回升'; tone = 'up'; description = '情绪与市场广度同向改善，当前更接近偏强运行状态。';
  }
  return { title, tone, description, breadth, longShare, available: true };
}
export function newsPath({ channel = 'main', coin = '', query = '', before = '' } = {}) {
  return `news?${new URLSearchParams({ channel, limit: '20', ...(coin ? { coin } : {}), ...(query ? { query } : {}), ...(before ? { before } : {}) })}`;
}
// Group adjacent weights into rows that minimize the worst rectangle aspect ratio.
export function marketTiles(rows, balanced = true, width = 1000, height = 440) {
  const entries = rows.filter(row => isNumber(row.market_cap_usd) && row.market_cap_usd > 0)
    .map(row => ({ ...row, weight: balanced ? Math.sqrt(row.market_cap_usd) : row.market_cap_usd }))
    .sort((a, b) => b.weight - a.weight);
  const total = entries.reduce((sum, row) => sum + row.weight, 0);
  const pending = entries.map(row => ({ ...row, area: row.weight / total * width * height }));
  const output = [];
  let x = 0, y = 0, w = width, h = height, index = 0;
  function score(group, side) {
    const sum = group.reduce((value, row) => value + row.area, 0), areas = group.map(row => row.area);
    return Math.max(side * side * Math.max(...areas) / (sum * sum), sum * sum / (side * side * Math.min(...areas)));
  }
  while (index < pending.length) {
    const group = [pending[index++]], side = Math.min(w, h);
    while (index < pending.length && score([...group, pending[index]], side) <= score(group, side)) group.push(pending[index++]);
    const area = group.reduce((sum, row) => sum + row.area, 0);
    let offset = 0;
    if (w >= h) {
      const column = area / h;
      for (const row of group) { const size = row.area / column; output.push({ ...row, x, y: y + offset, w: column, h: size }); offset += size; }
      x += column; w = Math.max(0, w - column);
    } else {
      const height = area / w;
      for (const row of group) { const size = row.area / height; output.push({ ...row, x: x + offset, y, w: size, h: height }); offset += size; }
      y += height; h = Math.max(0, h - height);
    }
  }
  return output;
}
