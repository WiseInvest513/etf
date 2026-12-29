import { useEffect, useRef, useState } from 'react';
import { trackEtf, trackQueryResult } from './tool-events.js';

// An edit arms one attempt. Its value stays local, including during loading.
export function useQueryResult(source, mode, selection, ready, outcome = null) {
  const [intent, setIntent] = useState(null);
  const settled = useRef(null);
  const started = useRef(null);
  useEffect(() => {
    if (!intent || settled.current === intent) return;
    if (selection !== intent.selection || mode !== intent.mode) {
      settled.current = intent;
      return;
    }
    if (source !== 'etf') return;
    const timer = setTimeout(() => {
      if (started.current !== intent) {
        started.current = intent;
        trackEtf(intent.action === 'search' ? 'etf_search' : 'etf_filter');
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [intent, source, mode, selection]);

  useEffect(() => {
    if (!intent || settled.current === intent || outcome === 'loading') return;
    if (source !== 'etf' && !ready) {
      settled.current = intent;
      return;
    }
    const timer = setTimeout(() => {
      settled.current = intent;
      if (source === 'etf') trackEtf(outcome);
      if (ready) trackQueryResult(source, mode, intent.action);
    }, 600);
    return () => clearTimeout(timer);
  }, [intent, source, mode, selection, ready, outcome]);
  return (action, next) => setIntent(next ? { action, mode, selection: next } : null);
}
