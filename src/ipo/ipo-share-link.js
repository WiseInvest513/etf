import { ipoMarketLabel } from './ipo-seo.js';

const FILTERS = new Set([
  'market', 'days', 'from', 'to', 'mode', 'point', 'month', 'order', 'page', 'size', 'group',
  'thousand', 'status', 'performance', 'q', 'metric', 'segment', 'ascending', 'rankPage', 'week',
  'compare', 'exchange', 'venue', 'metricMap', 'filterMap', 'tile',
]);

// Link only to this installation, including local preview. Never include account,
// calculator or tracking parameters. A search term belongs to the copied URL only.
export function ipoShareUrl(current, path) {
  const page = new URL(current);
  const source = new URL(path || current, page);
  const dest = new URL('/ipo', page.origin);
  if (!/^\/ipo(?:\/[a-zA-Z0-9._-]+){0,2}\/?$/.test(source.pathname)) return dest.href;
  dest.pathname = source.pathname;
  for (const [key, value] of source.searchParams) {
    if (FILTERS.has(key)) dest.searchParams.set(key, value);
  }
  if (/^#ipo-[a-z0-9-]{1,60}$/.test(source.hash)) dest.hash = source.hash;
  return dest.href;
}

export function shareHeading({ kind, market, record, label, month }) {
  const prefix = ipoMarketLabel(market) || '跨市场';
  if (kind === 'detail') return record.name + ' · ' + ipoMarketLabel(record.market) + ' IPO';
  if (kind === 'calendar') return prefix + ' IPO 周历';
  if (kind === 'ranking') return prefix + '新股' + label + '榜';
  if (kind === 'history') return [month, prefix + ' IPO 首日表现'].filter(Boolean).join(' · ');
  return '新股发行对比';
}

export function shareFilename({ kind, market, record, month, metric, mode, date }) {
  return ['WiseTicks', 'IPO', record?.market || market, record?.symbol || kind, date || month, metric || mode]
    .filter(Boolean).join('-').replace(/[^a-zA-Z0-9_.-]/g, '-');
}
