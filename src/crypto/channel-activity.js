const DAY = 86400000;
const SHANGHAI_OFFSET = 8 * 60 * 60 * 1000;
const dayNumber = time => Math.floor((time + SHANGHAI_OFFSET) / DAY);

export function channelTime(value, now = Date.now()) {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time) || time > now + 60000) return { text: '—', title: '尚未收录最近发布时间' };
  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(time);
  const age = dayNumber(now) - dayNumber(time);
  const date = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit' }).format(time);
  const full = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(time);
  return { text: age === 0 ? clock : age === 1 ? `昨 ${clock}` : date, title: `最近已收录：${full} · 北京时间`, dateTime: new Date(time).toISOString() };
}

export function channelLatest(summary, items = [], currentChannel, now = Date.now()) {
  const latest = { ...summary };
  for (const item of items) {
    const time = Date.parse(item.published_at);
    if (!Number.isFinite(time) || time > now + 60000) continue;
    for (const key of new Set([...(item.channels || []), currentChannel].filter(Boolean))) {
      if (!(Date.parse(latest[key]?.latest_at) >= time)) latest[key] = { latest_at: item.published_at };
    }
  }
  return latest;
}

export function newsDay(value, now = Date.now()) {
  const time = Date.parse(`${value}T00:00:00+08:00`);
  const age = dayNumber(now) - dayNumber(time);
  return {
    date: value.slice(5).replace('-', '/'),
    weekday: new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'short' }).format(time),
    relative: age === 0 ? '今天' : age === 1 ? '昨天' : '',
    year: value.slice(0, 4),
  };
}
