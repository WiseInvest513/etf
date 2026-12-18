// Shared by IPO guides, the purchase tool and course examples.
const shared = {
  binance: '/brands/binance.svg',
  bitget: '/brands/bitget-wallet.jpeg',
  okx: '/crypto/exchanges/okx.jpeg',
};

export function channelLogo(id) {
  return Object.hasOwn(shared, id) ? shared[id] : '/brands/' + id + '.jpg';
}
