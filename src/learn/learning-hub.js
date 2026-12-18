import {
  CRYPTO_LEARNING_META,
  ETF_LEARNING_META,
  FUTURES_LEARNING_META,
  OPTIONS_LEARNING_META,
  STOCKS_LEARNING_META,
} from './learning-route-meta.js';

// /learn is the learning hub: it lists the learning directions and links to each course page.
// Course bodies stay on /learn/etf, /learn/stocks, /learn/crypto and /learn/options.
export const LEARN_HUB_ENTRIES = [
  { ...ETF_LEARNING_META, label: 'ETF 学习路线', action: '开始 ETF 学习' },
  { ...STOCKS_LEARNING_META, label: '美股入门', action: '开始美股学习' },
  { ...CRYPTO_LEARNING_META, label: '加密资产入门', action: '开始加密学习' },
  { ...OPTIONS_LEARNING_META, label: '美股期权入门', action: '开始期权学习' },
  { ...FUTURES_LEARNING_META, label: '合约学习', action: '查看合约学习', note: '需登录后查看' },
];

export const LEARN_HUB_MAIN_SITE = [
  { href: 'https://www.wise-invest.org/articles/series/nasdaq-investing', label: '纳指与标普：从入门到长期持有' },
  { href: 'https://www.wise-invest.org/articles/series/us-stock-zero-to-one', label: '从 0 到 1，开始购买美股' },
  { href: 'https://www.wise-invest.org/articles/series/crypto-basics', label: '加密货币从 0 到 1：买币、交易与转账入门' },
  { href: 'https://www.wise-invest.org/articles', label: 'Wise Invest 全部文章' },
];
