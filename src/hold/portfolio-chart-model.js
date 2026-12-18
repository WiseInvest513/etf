// The same security keeps its Wise HOLD colour in both quarters and in the comparison.
export const colors = [
  '#3478f6','#9566de','#ef716c','#eab83d','#42acb0','#6889c7','#c17eb7','#b58b48','#6b9c6c','#748597',
  '#d18055','#7584db','#bf697d','#7d9b43','#659baf','#a091cf','#a66b52','#c59f21','#598d88','#8b7c70',
];

function visibleRow(row, i) {
  // A confidential omission is not a disclosed zero position.
  const currentHidden = row.state === 'omitted';
  const priorHidden = row.state === 'disclosed';
  return {
    ...row, color: colors[i],
    ...(currentHidden && {value:null, weight:null, shares:null}),
    ...(priorHidden && {priorValue:null, priorWeight:null, priorShares:null}),
    weightChange: currentHidden || priorHidden ? null : row.weightChange,
  };
}

export function topPositionKeys(rows) {
  const top = field => rows.filter(row => row[field] > 0)
    .sort((a,b) => b[field] - a[field]).slice(0,10);
  return new Set([...top('value'), ...top('priorValue')].map(row => row.key));
}

export function portfolioChartModel(rows, summary) {
  const keys = topPositionKeys(rows);
  // Keep the comparison order from stats() (current value, then prior value).
  const positions = rows.filter(row => keys.has(row.key)).map(visibleRow);
  const other = {key:'other', color:'var(--portfolio-other)', displayName:'其他持仓', aggregate:true};
  for (const [value,weight] of [['value','weight'],['priorValue','priorWeight']]) {
    const total = summary[value];
    const amount = rows.reduce((sum,row) => keys.has(row.key) ? sum : sum + (row[value] || 0), 0);
    other[value] = total == null ? null : amount;
    other[weight] = total == null ? null : total ? 100 * amount / total : 0;
  }
  const slices = [...positions];
  if (other.value > 0 || other.priorValue > 0) {
    other.weightChange = other.weight == null || other.priorWeight == null ? null : other.weight - other.priorWeight;
    slices.push(other);
  }
  const peak = Math.max(...positions.flatMap(row => [row.weight, row.priorWeight]), 0);
  const step = peak > 30 ? 10 : peak <= 5 ? 1 : 5;
  const scale = Math.min(100, Math.max(step, Math.ceil(peak * 1.15 / step) * step));
  return {positions, slices, scale};
}

export function ringSegments(slices, field) {
  const visible = slices.filter(row => row[field] > 0);
  let offset = 0;
  return visible.map(row => {
    const span = row[field];
    const gap = visible.length > 1 ? Math.min(span * .12, .24) : 0;
    const start = offset + gap / 2;
    offset += span;
    return {row, start, length:span - gap};
  });
}
