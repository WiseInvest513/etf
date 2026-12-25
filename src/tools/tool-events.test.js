import test from 'node:test';
import assert from 'node:assert/strict';
import { trackQueryResult, trackQueryAction, trackToolOpen } from './tool-events.js';

test('tool analytics restricts open, mode and export actions and fixed categories', t => {
  const calls = [];
  globalThis.window = { a7s: (...args) => calls.push(args) };
  t.after(() => { delete globalThis.window; });

  trackToolOpen('availability', false);
  trackQueryAction('change', 'premium');
  trackQueryAction('download', 'quota');
  trackToolOpen('compare', true);
  trackToolOpen('entry', true);
  trackToolOpen('paths', false);
  trackToolOpen('pageview', true);
  trackQueryAction('download', 'unexpected');
  assert.deepEqual(calls, [
    ['query_opened', { source: 'directory' }],
    ['query_mode_changed', { mode: 'premium' }],
    ['query_csv_requested', { mode: 'quota' }],
    ['comparison_opened', { source: 'workspace' }],
    ['cost_opened', { source: 'workspace' }],
  ]);
});

test('a missing or throwing tracker cannot interrupt tool actions', t => {
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  assert.doesNotThrow(() => trackToolOpen('entry', false));
  window.a7s = () => { throw new Error('blocked'); };
  assert.doesNotThrow(() => trackQueryAction('download', 'premium'));
});

test('successful queries send only fixed source, mode and action values', t => {
  const calls = [];
  globalThis.window = { a7s: (...args) => calls.push(args) };
  t.after(() => { delete globalThis.window; });
  trackQueryResult('tools', 'quota', 'search');
  trackQueryResult('etf', 'premium', 'filter');
  trackQueryResult('etf', 'quota', 'search');
  trackQueryResult('tools', 'premium', '513300');
  trackQueryResult('tools', 'bad', 'filter');
  trackQueryResult('/etf', 'premium', 'filter');
  assert.deepEqual(calls, [
    ['query_success', {source:'tools', mode:'quota', action:'search'}],
    ['query_success', {source:'etf', mode:'premium', action:'filter'}],
  ]);
});
