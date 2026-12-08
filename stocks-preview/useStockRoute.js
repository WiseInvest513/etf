import {useEffect,useSyncExternalStore} from 'react';
import {PAGE_NAVIGATION_EVENT} from '../src/navigation/page-navigation.js';
import {SITE_ORIGIN} from '../src/seo/seo-content.js';
import {canonicalEarningsHref,stockRoute,stockViewHref} from './stock-routing.js';

const events = ['popstate',PAGE_NAVIGATION_EVENT];
const subscribe = notify => {
  events.forEach(event => window.addEventListener(event,notify));
  return () => events.forEach(event => window.removeEventListener(event,notify));
};
const snapshot = () => `${window.location.pathname}${window.location.search}`;
const serverSnapshot = () => '/stocks';

export function useStockRoute() {
  const location = useSyncExternalStore(subscribe,snapshot,serverSnapshot);
  const {pathname,search} = new URL(location,SITE_ORIGIN);

  useEffect(() => {
    const href = canonicalEarningsHref(pathname,search,window.location.hash);
    if (!href) return;
    window.history.replaceState(window.history.state,'',href);
    window.dispatchEvent(new Event(PAGE_NAVIGATION_EVENT));
  },[pathname,search]);

  return stockRoute(pathname,search);
}

export function navigateStock(view,params = {},options = {}) {
  const href = stockViewHref(view,params);
  if (href !== snapshot()) {
    if (options.replace) window.history.replaceState(window.history.state,'',href);
    else window.history.pushState(null,'',href);
    window.dispatchEvent(new Event(PAGE_NAVIGATION_EVENT));
  }
  if (options.scroll !== false) window.scrollTo({top:0,behavior:'instant'});
}
