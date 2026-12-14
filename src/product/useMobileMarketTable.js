import { useSyncExternalStore } from 'react';

const compactMedia = '(max-width: 760px)';
const mediaMatches = () => window.matchMedia(compactMedia).matches;
const desktopMatch = () => false;

function subscribeToCompactMedia(listener) {
  const media = window.matchMedia(compactMedia);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

export function useMobileMarketTable() {
  return useSyncExternalStore(subscribeToCompactMedia, mediaMatches, desktopMatch);
}
