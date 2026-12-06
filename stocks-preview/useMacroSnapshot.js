import {usePublicSnapshot} from '../src/data/usePublicSnapshot.js';
// This polls the shared read-only snapshot, never the upstream data sources.
export function useMacroSnapshot(enabled){return usePublicSnapshot('/api/market/macro',{interval:900000,enabled});}
