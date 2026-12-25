import { useEffect, useRef, useState } from 'react';
import { trackQueryResult } from './tool-events.js';

// Only an explicit edit arms the timer. Mount, URL restoration, data refresh
// and sorting cannot create another result for an already settled action.
export function useQueryResult(source, mode, selection, ready) {
  const [intent, setIntent] = useState(null);
  const settled = useRef(null);
  useEffect(() => {
    if (!intent || settled.current === intent) return;
    if (!ready || selection !== intent.selection || mode !== intent.mode) {
      settled.current = intent;
      return;
    }
    const timer = setTimeout(() => {
      settled.current = intent;
      trackQueryResult(source, mode, intent.action);
    }, 600);
    return () => clearTimeout(timer);
  }, [intent, source, mode, selection, ready]);
  return (action, next) => setIntent(next ? { action, mode, selection: next } : null);
}
