import { safeNewsUrl } from './market-session-model.js';

const dateIn = (now, timeZone) => new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(now);

// Date-only schedules belong to the exchange calendar, not the visitor's timezone.
export function upcomingHomeEvents(events, now, limit = 4) {
  const today = dateIn(now, 'America/New_York');
  return events.filter(event => event.confirmation === 'confirmed'
    && !['cancelled', 'completed', 'published', 'released', 'postponed'].includes(event.status)
    && (event.at ? Date.parse(event.at) > now : (event.endDate || event.date) >= today))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.at || `${a.date}T99`).localeCompare(b.at || `${b.date}T99`))
    .slice(0, limit);
}

export function homeNews(stockItems = [], cryptoItems = [], channel = 'all', limit = 6) {
  const rows = [
    ...stockItems.map(row => ({ id: `stock-${row.id}`, title: row.titleZh || row.title,
      publishedAt: row.publishedAt, url: safeNewsUrl(row.url),
      channel: row.channel === 'macro' ? 'macro' : 'stocks', symbols: row.symbols || [], archived: true })),
    ...cryptoItems.map(row => ({ id: `crypto-${row.id}`, title: row.title || row.text,
      publishedAt: row.published_at, url: safeNewsUrl(row.source_url) || safeNewsUrl(row.url),
      channel: 'crypto', symbols: row.coins || [], archived: false })),
  ].filter(row => row.title && row.url && Number.isFinite(Date.parse(row.publishedAt)))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const seen = new Set(), counts = {};
  return rows.filter(row => {
    if (channel !== 'all' && row.channel !== channel) return false;
    // The overview samples each channel; an active feed cannot crowd out every other topic.
    if (seen.has(row.url) || (channel === 'all' && (counts[row.channel] || 0) >= 3)) return false;
    seen.add(row.url); counts[row.channel] = (counts[row.channel] || 0) + 1;
    return true;
  }).slice(0, limit);
}

export function stockResearchHref(view, params = {}, preview = false) {
  return preview ? `/stocks-preview/?${new URLSearchParams({ view, ...params })}` : '/stocks';
}
