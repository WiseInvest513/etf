import { wiseArrival } from '../navigation/wise-arrival.js';

const opened = new Map([
  ['availability', 'query_opened'],
  ['compare', 'comparison_opened'],
  ['entry', 'cost_opened'],
]);

// Keep event properties independent of tool inputs, product rows and URLs.
/** @param {string} name @param {Record<string, string>} props */
function track(name, props) {
  try {
    const client = /** @type {Window & {a7s?: (name: string, props: Record<string, string>) => void}} */ (window);
    client.a7s?.(name, props);
  } catch {
    // Analytics must never interrupt navigation or downloads.
  }
}

/** @param {string} id @param {boolean} fromWorkspace */
export function trackToolOpen(id, fromWorkspace) {
  const name = opened.get(id);
  if (name) track(name, { source: fromWorkspace ? 'workspace' : 'directory' });
}

/** @param {'change' | 'download'} action @param {string} mode */
export function trackQueryAction(action, mode) {
  if (mode !== 'quota' && mode !== 'premium') return;
  if (action === 'change') track('query_mode_changed', { mode });
  if (action === 'download') track('query_csv_requested', { mode });
}

export function trackQueryResult(source, mode, action) {
  if (source !== 'tools' && source !== 'etf') return;
  if (mode !== 'premium' && (source !== 'tools' || mode !== 'quota')) return;
  if (action !== 'search' && action !== 'filter') return;
  track('query_success', { source, mode, action });
  wiseArrival?.record('query_success');
}

const etfEvents = new Set([
  'etf_market_view', 'etf_rank_open', 'etf_rank_detail', 'etf_list_detail',
  'etf_search', 'etf_filter', 'etf_no_match', 'etf_result_fresh',
  'etf_result_history', 'etf_unavailable', 'etf_sort', 'etf_history_view',
  'etf_compare_add',
]);

// Only history uses a fixed source label. Never forward event objects or user input.
export function trackEtf(name, source) {
  if (!etfEvents.has(name)) return;
  if (name === 'etf_history_view') {
    if (['rank','list','detail'].includes(source)) {
      track(name,{source});
      wiseArrival?.record('history_view');
    }
    return;
  }
  track(name, {});
  if (name === 'etf_compare_add') wiseArrival?.record('compare_add');
}

// Only fixed actions, once per public page visit. Use the in-memory visit
// object as a weak key: neither the route nor product or input values leave it.
const readingActions = new Set([
  'macro_basis', 'macro_range', 'macro_table',
  'qdii_detail', 'qdii_notice', 'qdii_filter',
  'etf_detail', 'etf_compare_view',
]);
const seenReads = new WeakMap();

export function trackReading(visit, event, name) {
  const action = event?.nativeEvent ?? event;
  if (!visit || typeof visit !== 'object' || !readingActions.has(name)
    || action?.isTrusted !== true || action.defaultPrevented || action.target?.ownerDocument?.hidden) return;
  const primary = action.type === 'click' && action.button === 0;
  const middle = action.type === 'auxclick' && action.button === 1 && name === 'qdii_notice';
  const change = action.type === 'change' && (name === 'qdii_filter' || name === 'etf_compare_view');
  if (!primary && !middle && !change) return;
  const seen = seenReads.get(visit) || new Set();
  if (seen.has(name)) return;
  seen.add(name);
  seenReads.set(visit, seen);
  track(name, {});
}
