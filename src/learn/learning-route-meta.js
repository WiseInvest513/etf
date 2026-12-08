export const ETF_LEARNING_META = {
  path: '/learn/etf',
  directoryLabel: 'ETF',
  title: 'ETF 入门学习路线｜指数基金、溢价和购买路径 - WiseTicks',
  heading: '从零读懂 ETF',
  description: '从认识 ETF 与指数开始，学习比较纳指和标普基金，核对净值、溢价和费用，再看场内场外购买与长期持有。',
};

export const STOCKS_LEARNING_META = {
  path: '/learn/stocks',
  directoryLabel: '美股',
  title: '从零读懂美股｜美股入门学习路线 - WiseTicks',
  heading: '从零读懂美股',
  description: '从一股代表什么，到读懂一家公司、一张财报和一笔订单。即使没有券商账户，也可以从第一课开始。',
};

export const CRYPTO_LEARNING_META = {
  path: '/learn/crypto',
  directoryLabel: '加密',
  title: '加密货币入门学习路线｜比特币、现货交易、链上钱包与转账 - WiseTicks',
  heading: '从零读懂加密资产',
  description: '从比特币、以太币和稳定币开始，分清平台账户与链上钱包，学会读现货订单、核对转账网络和到账记录。入门练习无需开户或转账。',
};

export const OPTIONS_LEARNING_META = {
  path: '/learn/options',
  directoryLabel: '期权',
  title: '美股期权入门｜期权链怎么看、到期盈亏怎么算 - WiseTicks',
  heading: '美股期权入门',
  description: '从零了解美股 Call、Put 和权利金，学会看期权链的到期日、行权价和买卖报价。用示例试算到期盈亏和回本价，再做选约、平仓与行权练习。',
  updatedAt: '2026-12-08',
};

export const FUTURES_LEARNING_META = {
  path: '/learn/futures',
  directoryLabel: '合约',
  title: '合约学习｜BTC 真实 K 线、指标与风险练习 - WiseTicks',
  heading: '合约学习',
  description: '结合 BTC 历史日线学习 K 线、EMA、布林带与风险管理，逐日回看真实案例，再动手验证原理。',
  robots: 'noindex,follow',
};

export const LEARNING_ROUTE_META = [ETF_LEARNING_META, STOCKS_LEARNING_META, CRYPTO_LEARNING_META, OPTIONS_LEARNING_META, FUTURES_LEARNING_META];
// Navigation stays lightweight; protected contract lessons are loaded separately.
export const LEARNING_DIRECTIONS = LEARNING_ROUTE_META.map((page, index) => ({
  ...page, heroArt: ['etf', 'stocks', 'crypto', 'book', 'hold'][index],
}));
