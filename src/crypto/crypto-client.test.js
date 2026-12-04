import assert from 'node:assert/strict';
import test from 'node:test';
import { createCryptoClient } from './crypto-client.js';

const snapshot = { data: { items: [] }, status: 'fresh', checked_at: '2026-11-25T00:00:00Z' };
test('daily history survives view switches for 24 hours and delayed history retries after 30 minutes', async () => {
  let time = 100000, calls = 0, status = 'fresh';
  const client = createCryptoClient({ now: () => time, fetcher: async () => {
    calls++; return new Response(JSON.stringify({ ...snapshot, status }));
  } });
  await client.fetch('btc-history'); time += 86399999;
  await client.fetch('btc-history'); assert.equal(calls, 1);
  status = 'stale'; time += 2;
  await client.fetch('btc-history'); assert.equal(calls, 2);
  time += 1799999; await client.fetch('btc-history'); assert.equal(calls, 2);
  time += 2; await client.fetch('btc-history'); assert.equal(calls, 3);
});
test('channel switches reuse the shared activity batch for five minutes', async () => {
  let time = 100000, calls = 0;
  const client = createCryptoClient({ now: () => time, fetcher: async () => {
    calls++; return new Response(JSON.stringify(snapshot));
  } });
  await Promise.all(Array.from({ length: 9 }, () => client.fetch('channels')));
  time += 299999;
  await client.fetch('channels');
  assert.equal(calls, 1);
  time += 2;
  await client.fetch('channels');
  assert.equal(calls, 2);
});

test('parallel consumers and rapid refresh clicks share one response', async () => {
  let calls = 0, time = 100000;
  const client = createCryptoClient({ now: () => time, fetcher: async () => { calls++; return new Response(JSON.stringify(snapshot), { headers: { ETag: 'W/"one"' } }); } });
  await Promise.all(Array.from({ length: 100 }, () => client.fetch('news?channel=main')));
  await client.fetch('news?channel=main', { force: true });
  assert.equal(calls, 1);
  time += 11000;
  await client.fetch('news?channel=main', { force: true });
  assert.equal(calls, 2);
  time += 40000;
  await client.fetch('news?channel=main');
  assert.equal(calls, 2);
});

test('conditional polling handles 304 without fabricating newer timestamps', async () => {
  let calls = 0, time = 100000;
  const client = createCryptoClient({ now: () => time, fetcher: async (_url, options) => {
    calls++;
    assert.equal(options.credentials, 'omit');
    if (calls === 1) return new Response(JSON.stringify(snapshot), { headers: { ETag: 'W/"one"' } });
    assert.equal(options.headers['If-None-Match'], 'W/"one"');
    return new Response(null, { status: 304, headers: { ETag: 'W/"one"' } });
  } });
  const first = await client.fetch('news?channel=main'); time += 60000;
  const next = await client.fetch('news?channel=main');
  assert.strictEqual(first, next); assert.equal(next.checked_at, snapshot.checked_at);
});

test('Retry-After blocks repeat clicks while retaining the last good snapshot', async () => {
  let time = 100000, calls = 0;
  const client = createCryptoClient({ now: () => time, fetcher: async () => {
    calls++;
    return calls === 1 ? new Response(JSON.stringify(snapshot)) : new Response('{}', { status: 503, headers: { 'Retry-After': '45' } });
  } });
  await client.fetch('news'); time += 60000;
  await assert.rejects(client.fetch('news'));
  for (let i = 0; i < 10; i++) await assert.rejects(client.fetch('news', { force: true }));
  assert.equal(calls, 2); assert.deepEqual(client.peek('news').data, snapshot);
  time += 45001; await assert.rejects(client.fetch('news')); assert.equal(calls, 3);
});
