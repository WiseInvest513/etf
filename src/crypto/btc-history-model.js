const DAY = 86400000;
const GENESIS = Date.parse('2009-01-03T00:00:00Z');
export const HALVINGS = [
  { date: '2012-11-28', height: 210000, reward: 25 },
  { date: '2016-07-09', height: 420000, reward: 12.5 },
  { date: '2020-05-11', height: 630000, reward: 6.25 },
  { date: '2024-04-20', height: 840000, reward: 3.125 },
];
export const dayTime = day => Date.parse(`${day}T00:00:00Z`);
export const elapsedDays = (a, b) => Math.round((dayTime(b) - dayTime(a)) / DAY);

export function historyModel(rows = []) {
  const points = rows.filter(([date, price]) => Number.isFinite(dayTime(date)) && Number.isFinite(price) && price > 0)
    .map(([date, price]) => ({ date, price, time: dayTime(date) }));
  if (points.length < 1000 || points.some((p, i) => i > 0 && p.time <= points[i - 1].time)) return null;
  const last = points.at(-1), peak = points.reduce((a, b) => a.price > b.price ? a : b);
  const recent = points.filter(p => last.time - p.time < 200 * DAY);
  const ma200 = recent.length === 200 ? recent.reduce((sum, p) => sum + p.price, 0) / 200 : null;
  const latestHalving = HALVINGS.filter(event => event.date <= last.date).at(-1);
  const xs = points.map(p => Math.log10((p.time - GENESIS) / DAY));
  const ys = points.map(p => Math.log10(p.price));
  const mean = values => values.reduce((sum, n) => sum + n, 0) / values.length;
  const mx = mean(xs), my = mean(ys);
  const variance = xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
  if (!variance) return null;
  const slope = xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0) / variance;
  const intercept = my - slope * mx;
  const sigma = Math.sqrt(mean(xs.map((x, i) => (ys[i] - intercept - slope * x) ** 2)));
  const fitted = time => intercept + slope * Math.log10((time - GENESIS) / DAY);
  const cycles = HALVINGS.flatMap((event, i) => {
    const base = points.find(p => p.date === event.date);
    if (!base) return [];
    const end = HALVINGS[i + 1]?.date;
    const series = points.filter(p => p.date >= event.date && (!end || p.date < end))
      .map(p => ({ ...p, day: elapsedDays(event.date, p.date), multiple: p.price / base.price }));
    return [{ ...event, year: event.date.slice(0, 4), current: event === latestHalving, points: series }];
  });
  return { points, last, peak, ma200, latestHalving, cycles, slope, intercept, sigma, fitted,
    daysSinceHalving: latestHalving ? elapsedDays(latestHalving.date, last.date) : null,
    drawdown: (last.price / peak.price - 1) * 100,
    maDistance: ma200 ? (last.price / ma200 - 1) * 100 : null };
}

// Keep all actual observations. Split visible lines at missing dates; never
// invent a price, extend an unfinished cycle, or interpolate a missing day.
export function lineSegments(points, x, y) {
  return points.map((p, i) => `${i === 0 || p.time - points[i - 1].time > DAY * 1.5 ? 'M' : 'L'}${x(p).toFixed(2)},${y(p).toFixed(2)}`).join('');
}
