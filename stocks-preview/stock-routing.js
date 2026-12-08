import {STOCK_CALENDAR_VIEW,STOCK_VIEWS} from '../src/platform/platform-model.js';
import {EARNINGS_SEO} from '../src/seo/seo-content.js';

const STOCKS_PATH = '/stocks';
const views = new Set([...STOCK_VIEWS.map(([view]) => view), STOCK_CALENDAR_VIEW[0]]);
const normalizeView = view => view === 'recap' ? 'observations' : view;

export function stockRoute(pathname, search = '') {
  const params = new URLSearchParams(search);
  const requested = normalizeView(params.get('view'));
  const view = pathname.replace(/\/+$/, '') === EARNINGS_SEO.path ? 'earnings' : views.has(requested) ? requested : 'news';
  return {
    view,
    symbol: params.get('symbol')?.toUpperCase() || '',
    tab: params.get('tab') || 'overview',
    sector: params.get('sector') || 'ai_chip',
    product: params.get('product') || '',
    mode: params.get('mode') || '',
    topic: params.get('topic') || '',
    kind: params.get('kind') || 'all',
    date: params.get('date') || '',
  };
}

export function stockViewHref(view, params = {}) {
  const next = normalizeView(view);
  const search = new URLSearchParams();
  const isEarnings = next === 'earnings';
  if (!isEarnings) search.set('view', next);
  for (const [key, value] of Object.entries(params)) {
    if (key !== 'view' && value) search.set(key, value);
  }
  return `${isEarnings ? EARNINGS_SEO.path : STOCKS_PATH}${search.size ? `?${search}` : ''}`;
}

export function canonicalEarningsHref(pathname, search, hash = '') {
  const params = new URLSearchParams(search);
  const path = pathname.replace(/\/+$/, '');
  const legacyEarnings = path === STOCKS_PATH && params.get('view') === 'earnings';
  const reservedView = path === EARNINGS_SEO.path && params.has('view');
  if (!legacyEarnings && !reservedView) return null;
  params.delete('view');
  return `${EARNINGS_SEO.path}${params.size ? `?${params}` : ''}${hash}`;
}
