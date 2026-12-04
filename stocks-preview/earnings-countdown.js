const DAY = 86_400_000;
const marketDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});
const marketTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function dateKey(value) {
  const parts = Object.fromEntries(marketDate.formatToParts(value).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}
function exactTime(value) {
  // A date or timezone-less string must never turn into a fabricated release time.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) || !validDate(value.slice(0, 10))) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

/** Calendar days use New York; sub-day countdowns require an explicit, zoned timestamp. */
export function earningsCountdown(event, now) {
  const call = event?.eventType === 'call' || event?.subtype === 'call';
  const target = call ? '电话会议' : '财报发布';
  const at = exactTime(event?.at ?? (call ? event?.callAt : event?.releaseAt));
  const date = at !== null ? dateKey(at) : validDate(event?.date) ? event.date : null;
  const session = {before: '盘前', after: '盘后'}[event?.session] || '时刻待定';
  const confirmed = event?.confirmation === 'confirmed';
  const base = {
    target, date, dateTime: at === null ? date : new Date(at).toISOString(),
    schedule: date ? `${date}${at === null ? '' : ` ${marketTime.format(at)}`} 美东` : '日期待核实',
    confirmation: confirmed ? '官方确认' : '日历估计',
    precision: at === null ? `${session}；按美东自然日计算，不代表精确发布时间` : '按已收录的准确时刻计算',
  };
  const result = (label, tone = 'amber', icon = '⏳', active = false) => ({...base, label, tone, icon, active});
  if (event?.status === 'cancelled') return result('已取消', 'amber', '—');
  if (event?.status === 'postponed') return result('已延期', 'amber', '↻');
  if (!call && ['released', 'published'].includes(event?.status)) return result('已发布', 'teal', '✓');
  if (call && event?.status === 'completed') return result('会议已结束', 'teal', '✓');
  if (!date || !Number.isFinite(now)) return result('日期待核实', 'amber', '—');

  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${dateKey(now)}T00:00:00Z`)) / DAY);
  const remaining = at === null ? null : at - now;
  if (remaining !== null && remaining <= 0) return result(call ? '待确认会议状态' : '待确认发布');
  if (remaining === null && days < 0) return result('日程已过 · 待核实');
  const prefix = confirmed ? '' : '预计';
  if (remaining !== null && remaining < DAY) {
    const minutes = Math.ceil(remaining / 60_000), hours = Math.floor(minutes / 60);
    const duration = hours ? `${hours} 小时${minutes % 60 ? ` ${minutes % 60} 分钟` : ''}` : `${minutes} 分钟`;
    return result(`${prefix}还有 ${duration}`, 'amber', '⏳', true);
  }
  if (days === 0) return result(`${prefix}今日${session === '时刻待定' ? ' · 时刻待定' : session}`, 'amber', '⏳', true);
  return result(`${prefix}还有 ${days} 天`, confirmed ? (call ? 'purple' : 'blue') : 'amber', '⏳', true);
}
