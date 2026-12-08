import { useCallback, useEffect, useRef, useState } from 'react';
import { marketDataIssue } from './crypto-model.js';
import { cryptoClient, CRYPTO_REFRESH_MS } from './crypto-client.js';

export function useCryptoResource(path, { delay = 0, interval = CRYPTO_REFRESH_MS, enabled = true } = {}) {
  const [resource, setResource] = useState({ path: null, data: null, loading: true, error: null });
  const refreshRef = useRef(() => {});
  useEffect(() => {
    if (!enabled) return;
    let active = true, timer, running = false, failures = 0, due = Date.now() + delay;
    const available = () => !document.hidden && navigator.onLine !== false;
    const schedule = () => {
      clearTimeout(timer);
      if (active && available()) timer = setTimeout(() => run(), Math.max(0, due - Date.now()));
    };
    const run = async (force = false) => {
      if (!active || running || !available()) return;
      running = true;
      clearTimeout(timer);
      let next = interval;
      try {
        const data = await cryptoClient.fetch(path, { force });
        const issue = path === 'market' ? marketDataIssue(data) : null;
        failures = issue || data.status === 'stale' ? failures + 1 : 0;
        if (failures) next = interval >= 86400000 ? 1800000 : Math.min(300000, interval * 2 ** Math.min(failures - 1, 3));
        else if (interval >= 86400000) next = Math.max(10000, Math.min(interval, (cryptoClient.peek(path)?.expires || Date.now() + interval) - Date.now()));
        if (active) setResource(previous => ({ path, data: issue && previous.path === path && previous.data && !marketDataIssue(previous.data) ? previous.data : data, loading: false, error: issue }));
      } catch (error) {
        failures += 1;
        next = interval >= 86400000 ? 1800000 : Math.max((error.retryAfter || 30) * 1000, Math.min(300000, 30000 * 2 ** Math.min(failures - 1, 4)));
        if (active) setResource(previous => ({ path, data: previous.path === path ? previous.data : cryptoClient.peek(path)?.data, loading: false, error: error.message }));
      } finally {
        running = false;
        // Spread returning readers over a small window instead of one synchronized burst.
        due = Date.now() + next + Math.random() * 5000;
        schedule();
      }
    };
    refreshRef.current = () => run(true);
    const resume = () => { if (available()) schedule(); else clearTimeout(timer); };
    schedule();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    window.addEventListener('offline', resume);
    return () => {
      active = false; clearTimeout(timer); refreshRef.current = () => {};
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', resume);
    };
  }, [path, delay, interval, enabled]);
  const refresh = useCallback(() => refreshRef.current(), []);
  const cached = cryptoClient.peek(path)?.data;
  return { ...(resource.path === path ? resource : { data: cached || null, loading: !cached, error: null }), refresh };
}
