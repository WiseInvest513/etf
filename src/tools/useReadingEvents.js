import { useCallback } from 'react';
import { pageVisits } from '../navigation/page-navigation.js';
import { trackReading } from './tool-events.js';

// SiteApp already owns the visit subscription. Read its current snapshot on
// the gesture, including after a BFCache restore. No listeners or timers.
export function useReadingEvents() {
  return useCallback((event, name) => trackReading(pageVisits?.getSnapshot(), event, name), []);
}
