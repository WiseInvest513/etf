import { etfPremiumView } from '../data/model.js';

function validDate(stamp) {
  if (typeof stamp !== 'string') return false;
  const day = stamp.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(stamp))
    && new Date(day).toISOString().slice(0, 10) === day;
}

// Same basis as the rendered badge. An explicit row status always wins.
export function premiumQuality(row) {
  const view = etfPremiumView(row);
  if (!Number.isFinite(view.value) || !view.available || view.kind === 'unavailable'
    || !validDate(view.quoteAsOf) || !validDate(view.referenceAsOf)) return null;
  const status = view.source === 'iopv' ? row.iopv_premium_status
    : row.premium_status || row.premium_snapshot_status;
  if (['misaligned', 'stale'].includes(status) || view.alignment === 'misaligned') return 'history';
  return status === 'fresh' && view.alignment !== 'unknown' ? 'fresh' : null;
}

export function etfOutcome(status, total, matches) {
  if (status === 'loading') return 'loading';
  if (!total || !['fresh', 'stale', 'partial'].includes(status)) return 'etf_unavailable';
  if (!matches.length) return status === 'partial' ? 'etf_unavailable' : 'etf_no_match';
  const quality = matches.map(premiumQuality);
  if (status === 'fresh' && quality.includes('fresh')) return 'etf_result_fresh';
  if (quality.includes('history') || (status === 'stale' && quality.includes('fresh'))) {
    return 'etf_result_history';
  }
  return 'etf_unavailable';
}

const modal = 'dialog[open], [aria-modal="true"]';
export function marketBlocked(doc, target) {
  return doc.hidden || Boolean(target?.closest?.(modal)) ||
    [...doc.querySelectorAll(modal)].some(el => el.getClientRects().length > 0);
}
