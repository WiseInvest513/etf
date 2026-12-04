import test from 'node:test';
import assert from 'node:assert/strict';
import { homeNews, upcomingHomeEvents, stockResearchHref } from './home-model.js';

test('home agenda removes elapsed timestamps but retains a date-only NY event', () => {
  const now = Date.parse('2026-11-26T02:00:00Z'); // still Nov 25 in New York
  const base = { confirmation: 'confirmed', date: '2026-11-25' };
  const rows = [{ ...base, id: 'day' }, { ...base, id: 'elapsed', at: '2026-11-25T13:30:00Z' },
    { ...base, id: 'cancelled', status: 'cancelled' }, { ...base, id: 'estimate', confirmation: 'estimated' },
    { ...base, id: 'meeting', date: '2026-11-24', endDate: '2026-11-26' }];
  assert.deepEqual(upcomingHomeEvents(rows, now).map(row => row.id), ['meeting', 'day']);
  assert.deepEqual(upcomingHomeEvents(rows, Date.parse('2026-11-27T12:00:00Z')), []);
});

test('news validates URLs, deduplicates and keeps independent feeds visible', () => {
  const stocks = Array.from({length: 5}, (_, i) => ({id: i, title: `stock ${i}`, publishedAt: `2026-11-25T0${i}:00:00Z`, url: `https://example.org/s/${i}`}));
  const crypto = [{id: 1, title: 'crypto', published_at: '2026-11-24T01:00:00Z', url: 'https://example.org/c'},
    {id: 2, title: 'duplicate', published_at: '2026-11-23', url: 'https://example.org/c'},
    {id: 3, title: 'unsafe', published_at: '2026-11-25', url: 'javascript:alert(1)'}];
  const rows = homeNews(stocks, crypto);
  assert.equal(rows.length, 4);
  assert.equal(rows.at(-1).channel, 'crypto');
  assert.equal(rows[0].title, 'stock 4');
  assert.equal(homeNews(stocks, crypto, 'stocks').length, 5);
  assert.equal(homeNews(stocks, crypto, 'crypto').length, 1);
});

test('production homepage never links to an unpublished prototype entry', () => {
  assert.equal(stockResearchHref('companies', {symbol: 'MU'}), '/stocks');
  assert.equal(stockResearchHref('companies', {symbol: 'MU'}, true), '/stocks-preview/?view=companies&symbol=MU');
});
