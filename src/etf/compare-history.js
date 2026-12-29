import catalog from '../../catalog/products.v1.json' with {type:'json'};

const etfs=new Map(catalog.products.filter(row=>row.product_type==='etf').map(row=>[row.code,row]));

export function compareInstruments(list) {
  if (list.length<2 || list.length>4 || new Set(list.map(row=>row.code)).size!==list.length) return null;
  if (!list.every(row=>etfs.has(row.code) && (!row.product_type || row.product_type==='etf')
    && (!row._cat || row._cat==='场内ETF'))) return null;
  return list.map(row=>etfs.get(row.code));
}

export function commonCloses(instruments,historyOf) {
  const index=instruments?.[0]?.tracking_index;
  if (!index || instruments.some(row=>row.tracking_index!==index)) return [];
  // Only use rows already checked by closeArchive. Never use current list quotes.
  const maps=instruments.map(({code})=>new Map((historyOf(code)||[]).map(row=>[row.date,row])));
  const points=[];
  for(const date of maps[0].keys()){
    const rows=maps.map(map=>map.get(date));
    if(!rows.every((r,i)=>r?.basis==='same_day_close_vs_same_day_nav' && r.full_date===date
      && (!r.code || r.code===instruments[i].code) && r.source && r.source===rows[0].source
      && Number.isFinite(r.premium))) continue;
    const point={date};
    rows.forEach((r,i)=>{point['p'+instruments[i].code]=r.premium;});
    points.push(point);
  }
  return points.length>=2?points:[];
}
