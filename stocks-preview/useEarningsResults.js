import {usePublicSnapshot} from '../src/data/usePublicSnapshot.js';
export function useEarningsResults(enabled=true) {
  return usePublicSnapshot('/api/market/earnings-results',{enabled,interval:30*60*1000});
}
