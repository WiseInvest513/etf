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
