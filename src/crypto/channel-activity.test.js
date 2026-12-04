import assert from 'node:assert/strict';
import test from 'node:test';
import { channelLatest, channelTime, newsDay } from './channel-activity.js';

const now = Date.parse('2026-11-25T00:30:00+08:00');

test('channel clocks use the Beijing calendar across midnight, retaining full timestamps', () => {
  assert.equal(channelTime('2026-11-24T16:12:00Z', now).text, '00:12');
  assert.equal(channelTime('2026-11-24T15:59:00Z', now).text, '昨 23:59');
  assert.equal(channelTime('2026-11-23T10:00:00Z', now).text, '11/23');
  assert.equal(channelTime(null, now).text, '—');
  assert.equal(channelTime('bad date', now).text, '—');
  assert.equal(channelTime('2026-11-25T12:00:00Z', now).text, '—');
  assert.match(channelTime('2026-11-24T15:59:00Z', now).title, /2026\/11\/24 23:59/);
  assert.deepEqual(newsDay('2026-11-24', now), { date: '11/24', weekday: '周二', relative: '昨天', year: '2026' });
});

test('fresh channel feed supplements a shared summary without regressing dates or mutating cache', () => {
  const summary = { main: { latest_at: '2026-11-24T15:59:00Z' }, cz: { latest_at: null } };
  const items = [
    { published_at: '2026-11-24T16:12:00Z', channels: ['cz'] },
    { published_at: '2026-11-23T10:00:00Z', channels: ['main'] },
    { published_at: 'invalid', channels: ['elon'] },
    { published_at: '2026-11-26T16:12:00Z', channels: ['elon'] },
  ];
  const latest = channelLatest(summary, items, 'cz', now);
  assert.equal(latest.main.latest_at, summary.main.latest_at);
  assert.equal(latest.cz.latest_at, items[0].published_at);
  assert.equal(latest.elon, undefined);
  assert.equal(summary.cz.latest_at, null);
});
