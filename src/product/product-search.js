// Match index abbreviations against the tracked benchmark, even when the
// product name uses a different spelling. Keep code and name searches literal.
function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '')
    .replace(/纳斯达克|nasdaq-?/g, '纳指').replace(/s&p/g, '标普')
    .replace(/^ndx$/, '纳指100').replace(/^spx$/, '标普500');
}

export function matchesProductText(row, search) {
  const query = normalize(search);
  if (!query) return true;
  if (/^(纳指|纳指100|标普|标普500)etf$/.test(query) && row.product_type !== 'fund') {
    return normalize(row.tracking_index || row.name).includes(query.slice(0, -3));
  }
  return [row.code, row.name, row.tracking_index].some(value => normalize(value).includes(query));
}
