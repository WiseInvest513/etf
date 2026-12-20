import { CRYPTO_VIEWS } from '../platform/platform-model.js';
import { PAGE_NAVIGATION_EVENT } from '../navigation/page-navigation.js';
import { CRYPTO_ASSET_PAGES, cryptoAssetPageFromPath, getCryptoAssetPage } from './crypto-seo.js';

export const CRYPTO_NAVIGATION_EVENT = 'wise:crypto-navigation';
const defaultAsset = CRYPTO_ASSET_PAGES[0];

const locationPath = (pathname, params, hash) => {
  const query = params.toString();
  return `${pathname}${query ? '?' + query : ''}${hash}`;
};

export function readCryptoNavigation(pathname, search = '') {
  const path = pathname.replace(/\/+$/, '');
  const page = cryptoAssetPageFromPath(path);
  if (page) return { view: 'analysis', symbol: page.symbol };
  if (path.toLowerCase() !== '/crypto') return { view: 'news', symbol: defaultAsset.symbol };
  const params = new URLSearchParams(search);
  const requestedView = params.get('view');
  if (requestedView === 'analysis') {
    const asset = params.has('asset') ? getCryptoAssetPage(params.get('asset')) : defaultAsset;
    return asset ? { view: 'analysis', symbol: asset.symbol } : { view: 'market', symbol: defaultAsset.symbol };
  }
  return { view: CRYPTO_VIEWS.some(([key]) => key === requestedView) ? requestedView : 'news', symbol: defaultAsset.symbol };
}

// Normalize query-based analysis bookmarks and supported path case variants.
// Query parameters used for other filters or links and the hash remain intact.
export function cryptoCanonicalLocation(pathname, search = '', hash = '') {
  const path = pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(search);
  const page = cryptoAssetPageFromPath(path);
  if (!page && !(path.toLowerCase() === '/crypto' && params.get('view') === 'analysis')) return null;
  const { view, symbol } = readCryptoNavigation(path, search);
  const destination = view === 'analysis' ? getCryptoAssetPage(symbol).path : '/crypto';
  params.delete('asset');
  if (view === 'analysis') params.delete('view');
  else params.set('view', 'market');
  const target = locationPath(destination, params, hash);
  return target === `${pathname}${search}${hash}` ? null : target;
}

export function cryptoNavigationDestination(pathname, search, hash, changes) {
  const current = readCryptoNavigation(pathname, search);
  const requestedView = changes.view ?? current.view;
  const asset = requestedView === 'analysis' ? getCryptoAssetPage(changes.symbol ?? current.symbol) : undefined;
  const view = asset ? 'analysis' : requestedView === 'analysis' ? 'market' : requestedView;
  const params = new URLSearchParams(search);
  params.delete('asset');
  if (view === 'news' || asset) params.delete('view');
  else params.set('view', view);
  for (const key of ['channel', 'coin', 'query']) {
    if (!(key in changes)) continue;
    const value = changes[key];
    if (!value || key === 'channel' && value === 'main') params.delete(key);
    else params.set(key, value);
  }
  return locationPath(asset?.path || '/crypto', params, hash);
}

export function currentCryptoUrl() {
  return window.location.href;
}
export function currentCryptoView() {
  return readCryptoNavigation(window.location.pathname, window.location.search).view;
}
export function subscribeCryptoView(listener) {
  const events = ['popstate', 'pageshow', PAGE_NAVIGATION_EVENT, CRYPTO_NAVIGATION_EVENT];
  events.forEach(event => window.addEventListener(event, listener));
  return () => events.forEach(event => window.removeEventListener(event, listener));
}

function applyCryptoLocation(target, replace) {
  const { pathname, search, hash } = window.location;
  if (`${pathname}${search}${hash}` === target) return;
  const next = new URL(target, window.location.href);
  if (replace) window.history.replaceState(window.history.state, '', target);
  else window.history.pushState(null, '', target);
  if (next.pathname !== pathname) window.dispatchEvent(new Event(PAGE_NAVIGATION_EVENT));
  window.dispatchEvent(new Event(CRYPTO_NAVIGATION_EVENT));
}

export function navigateCrypto(changes) {
  const { pathname, search, hash } = window.location;
  const target = cryptoNavigationDestination(pathname, search, hash, changes);
  const previous = readCryptoNavigation(pathname, search);
  const nextUrl = new URL(target, window.location.href);
  const next = readCryptoNavigation(nextUrl.pathname, nextUrl.search);
  const sameView = nextUrl.pathname === pathname && previous.view === next.view && previous.symbol === next.symbol;
  applyCryptoLocation(target, sameView);
}

export function normalizeCryptoLocation() {
  const { pathname, search, hash } = window.location;
  const target = cryptoCanonicalLocation(pathname, search, hash);
  if (target) applyCryptoLocation(target, true);
}
