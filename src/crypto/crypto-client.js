import { marketDataIssue } from './crypto-model.js';

export const CRYPTO_REFRESH_MS = 60000;
export const CHANNEL_REFRESH_MS = 300000;
export const HISTORY_REFRESH_MS = 86400000;

export function createCryptoClient({ fetcher = (...args) => fetch(...args), now = Date.now } = {}) {
  const entries = new Map();
  const pending = new Map();
  const remember = (path, entry) => {
    entries.delete(path);
    entries.set(path, entry);
    while (entries.size > 48) entries.delete(entries.keys().next().value);
  };
  return {
    peek: path => entries.get(path),
    fetch(path, { force = false } = {}) {
      if (pending.has(path)) return pending.get(path);
      const cached = entries.get(path), time = now();
      // Switching views/tabs and repeated refresh clicks reuse the same snapshot.
      if (cached?.error && time < cached.retryAt) return Promise.reject(cached.error);
      if (cached?.data && ((!force && time < cached.expires) || time - cached.attempt < 10000)) return Promise.resolve(cached.data);
      const headers = { Accept: 'application/json' };
      if (cached?.etag) headers['If-None-Match'] = cached.etag;
      const request = Promise.resolve().then(() => fetcher(`/api/crypto/${path}`, {
        headers, credentials: 'omit', signal: AbortSignal.timeout(15000),
      })).then(async response => {
        let data;
        if (response.status === 304 && cached?.data) data = cached.data;
        else {
          if (!response.ok) {
            const error = new Error('暂时无法更新，请稍后重试');
            error.retryAfter = Number(response.headers.get('Retry-After')) || 30;
            throw error;
          }
          data = await response.json();
        }
        const incomplete = path === 'market' && marketDataIssue(data);
        remember(path, { data, etag: response.status === 304 ? cached?.etag : response.headers.get('ETag'), time: now(),
          attempt: time, expires: now() + (incomplete ? 10000 : path === 'btc-history' ? (data.status === 'fresh' ? HISTORY_REFRESH_MS : 1800000) : path === 'channels' ? CHANNEL_REFRESH_MS : 55000) });
        return data;
      }).catch(error => {
        remember(path, { ...cached, attempt: time, error, retryAt: now() + Math.max(10000, (error.retryAfter || 30) * 1000) });
        throw error;
      }).finally(() => pending.delete(path));
      pending.set(path, request);
      return request;
    },
  };
}

export const cryptoClient = createCryptoClient();
export const fetchCryptoResource = (path, options) => cryptoClient.fetch(path, options);
