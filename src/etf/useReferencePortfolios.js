import {usePublicSnapshot} from '../data/usePublicSnapshot.js';
import {INDEX_COLORS} from './index-content.js';

export function useReferencePortfolios({keys=['NDX','SPX','DJI'],enabled=true}={}){
  const ndx=usePublicSnapshot('/api/index-reference/NDX',{enabled:enabled&&keys.includes('NDX'),interval:900000});
  const spx=usePublicSnapshot('/api/index-reference/SPX',{enabled:enabled&&keys.includes('SPX'),interval:900000});
  const dji=usePublicSnapshot('/api/index-reference/DJI',{enabled:enabled&&keys.includes('DJI'),interval:900000});
  return {NDX:ndx,SPX:spx,DJI:dji};
}
export function portfolioModel(resource){
  const data=resource?.data;
  if(!data)return null;
  return {ticker:data.ticker,asOf:data.as_of,source:data.source,url:data.source_url,status:resource.error?'stale':resource.meta?.status,
    holdings:data.holdings.map((row,index)=>[row.symbol,row.name,row.weight,INDEX_COLORS[index%INDEX_COLORS.length]])};
}
