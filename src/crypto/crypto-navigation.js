import { CRYPTO_VIEWS } from '../platform/platform-model.js';

export const CRYPTO_NAVIGATION_EVENT = 'wise:crypto-navigation';
export function currentCryptoView() {
  const value = new URLSearchParams(window.location.search).get('view');
  return CRYPTO_VIEWS.some(([key]) => key === value) ? value : 'news';
}
export function subscribeCryptoView(listener) {
  const events = ['popstate', 'wise:page-navigation', CRYPTO_NAVIGATION_EVENT];
  events.forEach(event => window.addEventListener(event, listener));
  return () => events.forEach(event => window.removeEventListener(event, listener));
}
