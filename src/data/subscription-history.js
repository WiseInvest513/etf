const VALID_CHANNELS = new Set(["agency"]);
const VALID_STATUS = new Set(["open", "limited", "suspended"]);

function isWeekday(value) {
  if (!value || typeof value !== "string") return false;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const weekday = date.getUTCDay();
  return weekday > 0 && weekday < 6 && date.toISOString().slice(0,10) === value;
}

export function chartPointsForChannel(points, channel) {
  return (Array.isArray(points) ? points : [])
    .filter((item) => item?.channel === channel && VALID_STATUS.has(item.status) && isWeekday(item.date || item.full_date))
    .map((item) => {
      const date = item.date || item.full_date;
      const parts = String(date).split("-");
      const label = parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : date;
      const amount = item.status === "limited" && Number.isFinite(item.daily_limit_cny) && item.daily_limit_cny>0
        ? Number(item.daily_limit_cny)
        : null;
      return {
        date,
        label,
        channel,
        status: item.status,
        daily_limit: item.daily_limit || null,
        daily_limit_cny: amount,
        source: item.source || null,
        first_observed_at:item.first_observed_at,
      };
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

export function historyEventsFromPayload(payload, { channel = null, includeRecorded = true } = {}) {
  const events = Array.isArray(payload?.events) ? payload.events : [];
  return events.filter((event) => {
    if (channel && event.channel !== channel) return false;
    if (!includeRecorded && event.kind === "recorded") return false;
    return Boolean(event.date && event.label);
  });
}

export function emptyHistoryCopy() {
  return "限额变化图将从本次起按工作日记录，此前没有存档的日期会留空，不会补造历史点。";
}

export function splitHistoryChannels(payload) {
  const points = Array.isArray(payload?.data) ? payload.data : [];
  const agency = chartPointsForChannel(payload?.channels?.agency || points, "agency");
  const direct = chartPointsForChannel(payload?.channels?.direct || points, "direct");
  return { agency, direct };
}

export function isValidHistoryChannel(channel) {
  return VALID_CHANNELS.has(channel);
}

// A blank is a break in the series, not a measured zero. Weekends do not add samples.
export function limitSeries(points,today) {
  const days = new Map();
  for (const p of chartPointsForChannel(points,'agency')) {
    if (p.date>today) continue;
    days.set(p.date,days.has(p.date)?null:p);
  }
  const output=[];
  let previous;
  for (const [date,point] of days) {
    if(previous) {
      const next=new Date(previous.date);
      next.setUTCDate(next.getUTCDate()+(next.getUTCDay()===5?3:1));
      if (date!==next.toISOString().slice(0,10) || previous.source!==point?.source) {
        output.push({date:null,label:'',chart_value:null});
      }
    }
    output.push(point ? {...point,chart_value:point.source==='eastmoney_basic'?point.daily_limit_cny:null}
      : {date,label:date.slice(5),chart_value:null});
    previous=point;
  }
  return output;
}

export function seenOn(points,day) {
  const rows=Array.isArray(points)?points.filter(p=>p?.channel==='agency' && p.date===day):[];
  const at=rows.length===1 && rows[0].first_observed_at;
  return typeof at==='string' && at.startsWith(day+'T') && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\+08:00$/.test(at)
    ? day+' '+at.slice(11,19)+'（北京时间）' : day+'（原档仅到日）';
}

// An observation is a platform status, never evidence that a trade could settle.
// The caller supplies the Shanghai calendar day, also used by the static build.
export function agencyWindow(points, today) {
  const end = Date.parse(today);
  if (!Number.isFinite(end) || new Date(end).toISOString().slice(0, 10) !== today) return "";
  const dayAt = offset => new Date(end + offset * 86400000).toISOString().slice(0, 10);
  const days = new Map();
  for (const p of chartPointsForChannel(points, "agency")) {
    if (p.date > today) continue;
    const previous = days.get(p.date);
    const conflict = days.has(p.date) && (previous?.status !== p.status ||
      previous.daily_limit_cny !== p.daily_limit_cny || previous.daily_limit !== p.daily_limit);
    const valid = p.source === "eastmoney_basic" && (p.status !== "limited" || p.daily_limit_cny != null);
    days.set(p.date, valid && !conflict ? p : null);
  }
  const latest = [...days.values()].reverse().find(Boolean)?.date;
  const count = { open: 0, limited: 0, suspended: 0 };
  let missing = 0, weekends = 0, resumed;
  for (let offset = -29; offset <= 0; offset++) {
    const day = dayAt(offset);
    if (!isWeekday(day)) { weekends++; continue; }
    const point = days.get(day);
    if (!point) { missing++; continue; }
    count[point.status]++;
    const prior = dayAt(offset - (new Date(day).getUTCDay() === 1 ? 3 : 1));
    if (point.status !== "suspended" && days.get(prior)?.status === "suspended") resumed = day;
  }
  const start = dayAt(-29);
  const sameYear = start.slice(0, 4) === today.slice(0, 4);
  const display = day => (sameYear ? day.slice(5) : day).replaceAll("-", "/");
  const range = `近 30 天（北京时间 ${display(start)}–${display(today)}，周末不计）`;
  const timing = latest && latest !== today ? `存档截至 ${latest}。` : "";
  const observed = 30 - missing - weekends;
  const labels = { open: "不限额", limited: "限额", suspended: "暂停" };
  const states = Object.entries(count).filter(([, n]) => n).map(([key, n]) => `${labels[key]} ${n} 天`);
  if (missing) states.push(`缺记录 ${missing} 天`);
  const summary = observed ? `代销记录 ${observed} 天，` : "暂无有效代销记录，";
  return range + summary + states.join("、") + "。" + (resumed ? `${display(resumed)} 观察到恢复。` : "") + timing;
}
