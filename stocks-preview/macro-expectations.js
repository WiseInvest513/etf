// No forecasts inferred from revised series, display order, or post-release data.
const timestamp = text => typeof text==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(text) ? Date.parse(text) : NaN;
const expectedUnits = {
  'Nonfarm Payrolls':['K','M'], 'Unemployment Rate':['%'], GDP:['%'], 'Fed Interest Rate Decision':['%'],
};

export function savedForecasts(row, now=Date.now()) {
  if (row?.basis_status!=='identified'||row.text_event||!row.basis||row.source!=='Nasdaq 经济日历') return [];
  const at = timestamp(row.at);
  if (!Number.isFinite(at)) return [];
  const history = Array.isArray(row.pre_release_history) ? [...row.pre_release_history] : [];
  if (!history.length && row.consensus_timing==='pre_release') {
    const recorded = row.consensus_recorded_at || (!row.actual && row.fetched_at);
    history.push({at:row.at,recorded_at:recorded,consensus:row.consensus,basis:row.basis,referencePeriod:row.referencePeriod});
  }
  return history.filter(entry=>{
    const observed = timestamp(entry?.recorded_at);
    const point = entry?.consensus;
    return observed < at && observed <= Number(now) && timestamp(entry.at)===at &&
      entry.basis===row.basis && (entry.referencePeriod||null)===(row.referencePeriod||null) &&
      Number.isFinite(point?.value) && typeof point.unit==='string' &&
      (!Object.hasOwn(expectedUnits,row.name)||expectedUnits[row.name].includes(point.unit)) &&
      (!row.actual || point.unit===row.actual.unit);
  }).sort((a,b)=>timestamp(a.recorded_at)-timestamp(b.recorded_at));
}

export function calendarReading(row, now) {
  if (!row) return row;
  const saved = savedForecasts(row,now).at(-1);
  // Old revisions do not carry per-version timing and basis evidence.
  return {...row,consensus:saved?.consensus||null,consensus_recorded_at:saved?.recorded_at||null,
    consensus_timing:saved?'pre_release':null,surprise:saved?row.surprise:null,
    revisions:row.revisions?.map(r=>({...r,consensus:null}))};
}
