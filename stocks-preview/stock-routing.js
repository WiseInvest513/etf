import {STOCK_CALENDAR_VIEW,STOCK_VIEWS} from '../src/platform/platform-model.js';
import {EARNINGS_SEO,MACRO_SEO} from '../src/seo/seo-content.js';

const STOCKS_PATH = '/stocks';
const dedicatedPaths = { earnings: EARNINGS_SEO.path, macro: MACRO_SEO.path };
function dedicatedView(pathname) {
  const path = pathname.replace(/\/+$/, '');
  return Object.keys(dedicatedPaths).find(view => dedicatedPaths[view] === path);
}
const views = new Set([...STOCK_VIEWS.map(([view]) => view), STOCK_CALENDAR_VIEW[0]]);
const normalizeView = view => view === 'recap' ? 'observations' : view;

export function stockRoute(pathname, search = '') {
  const params = new URLSearchParams(search);
  const requested = normalizeView(params.get('view'));
  const view = dedicatedView(pathname) || (views.has(requested) ? requested : 'news');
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
  const dedicatedPath = Object.hasOwn(dedicatedPaths, next) ? dedicatedPaths[next] : null;
  if (!dedicatedPath) search.set('view', next);
  for (const [key, value] of Object.entries(params)) {
    if (key !== 'view' && value) search.set(key, value);
  }
  return `${dedicatedPath || STOCKS_PATH}${search.size ? `?${search}` : ''}`;
}

export function canonicalStockHref(pathname, search, hash = '') {
  const params = new URLSearchParams(search);
  const path = pathname.replace(/\/+$/, '');
  const view = path === STOCKS_PATH ? params.get('view') : dedicatedView(path);
  if (!params.has('view') || !Object.hasOwn(dedicatedPaths, view)) return null;
  params.delete('view');
  return `${dedicatedPaths[view]}${params.size ? `?${params}` : ''}${hash}`;
}
