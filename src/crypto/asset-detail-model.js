// Only BTC / ETH are supported by the existing API's coin filter.
export function assetNewsFilter(row) {
  return ['BTC', 'ETH'].includes(row.symbol)
    ? { coin: row.symbol }
    : { query: row.name || row.symbol };
}

export function selectAssetNews(items = [], row) {
  const symbol = row.symbol.toUpperCase();
  const name = (row.name || '').toLowerCase();
  const seen = new Set();
  return items.filter(item => {
    if (!item?.id || !item.title || !Number.isFinite(Date.parse(item.published_at)) || seen.has(item.id)) return false;
    const text = `${item.title} ${item.text || ''}`;
    const tokens = text.toUpperCase().match(/[A-Z0-9]+/g) || [];
    const tagged = (item.coins || []).some(coin => coin.toUpperCase() === symbol);
    const matches = tagged || (symbol.length >= 2 && tokens.includes(symbol)) || (name.length >= 4 && text.toLowerCase().includes(name));
    if (matches) seen.add(item.id);
    return matches;
  }).sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
}

// Explicit editorial grouping, checked against the existing feed on 2026-12-06.
// Never infer an event from a shared ticker or a similar headline. Missing,
// changed or old source records hide the thread instead of inventing updates.
const EVENT_THREADS = [{
  symbol: 'BTC',
  title: '早期 BTC 转移与地址标签争议',
  query: 'Arkham',
  steps: [
    { id: '20359', reference: 'https://eqn.news/main/20359', contains: ['30,178', 'Satoshi'], label: '标签受到质疑', summary: '报道质疑地址的 Satoshi 标签，钱包身份仍需核对。' },
    { id: '20365', reference: 'https://eqn.news/main/20365', contains: ['ARKHAM', '6,550'], label: '出现后续回应', summary: '后续快讯转述 Arkham 说法：转移可能与早期矿工有关。' },
  ],
}];

export function assetEventThread(items, symbol, now = Date.now()) {
  for (const thread of EVENT_THREADS.filter(item => item.symbol === symbol)) {
    const steps = thread.steps.map(step => {
      const story = items.find(item => String(item.id) === step.id && item.url === step.reference && step.contains.every(term => item.title?.includes(term)));
      return story ? { ...step, story } : null;
    });
    if (steps.some(step => !step)) continue;
    const dates = steps.map(step => Date.parse(step.story.published_at));
    if (dates.some(date => !Number.isFinite(date) || date > now || now - date > 7 * 86400000) || dates[0] >= dates[1]) continue;
    return { ...thread, steps };
  }
  return null;
}
