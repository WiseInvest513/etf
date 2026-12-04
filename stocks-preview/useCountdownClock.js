import {useSyncExternalStore} from 'react';
import {dateKey} from './stock-data-helpers.js';

// One clock for all visible earnings badges; no API, database writes, or per-row timers.
const subscribers = new Set();
let snapshot = Date.now();
let timer;
function tick() {
  snapshot = Date.now();
  subscribers.forEach(notify => notify());
}
function syncVisibility() {
  clearInterval(timer);
  timer = undefined;
  if (!document.hidden) {
    tick();
    timer = setInterval(tick, 60_000);
  }
}
function subscribe(notify) {
  subscribers.add(notify);
  if (subscribers.size === 1) {
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
  }
  return () => {
    subscribers.delete(notify);
    if (!subscribers.size) {
      clearInterval(timer);
      timer = undefined;
      document.removeEventListener('visibilitychange', syncVisibility);
    }
  };
}
const getSnapshot = () => snapshot;
export function useCountdownClock() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

// Live calendar labels must not reuse the date of a stored research snapshot.
export function useMarketDate() {
  return dateKey(useCountdownClock());
}
