// Tutorial destinations are from Wise Invest's published series, checked 2026-11-25.
// These are editorial links, not recommendations or promises of account eligibility.
const articles = 'https://www.wise-invest.org/articles';
export const article = path => `${articles}/${path}`;
export const series = {
  nasdaq: article('series/nasdaq-investing'),
  stocks: article('series/us-stock-zero-to-one'),
  crypto: article('series/crypto-basics'),
};
export const brands = {
  alipay: { name:'支付宝', href:article('etf/alipay-index-funds') },
  galaxy: { name:'银河证券', href:article('etf/galaxy-etf-commission') },
  fosun: { name:'复星证券', href:article('cross-border/fosun-securities-account') },
  chief: { name:'致富证券', href:article('cross-border/chief-securities-account') },
  giga: { name:'腾达证券', href:article('cross-border/tengda-account') },
  ibkr: { name:'盈透 IBKR', href:article('cross-border/ibkr-account') },
  schwab: { name:'嘉信 Schwab', href:article('cross-border/schwab-international-account'), action:'开户教程' },
  bbae: { name:'BBAE 必贝', href:article('cross-border/bbae-account') },
  firstrade: { name:'第一证券 Firstrade', href:article('cross-border/firstrade-account'), action:'开户教程' },
  bit: { name:'BIT', href:article('cross-border/bit-stock-account') },
  binance: { name:'币安 Binance', href:article('crypto/binance-register') },
  okx: { name:'欧易 OKX', href:article('crypto/okx-register') },
  bitget: { name:'Bitget', href:article('crypto/bitget-register') },
  gate: { name:'Gate', href:'https://www.gate.com/help/guide' },
};
export const indices = [
  { id:'QQQ', name:'纳斯达克100', short:'纳指100', query:'nasdaq', otc:true },
  { id:'VOO', name:'标普500', short:'标普500', query:'sp500', otc:true },
  // No known OTC product/tutorial in the current catalog: don't reuse Nasdaq funds.
  { id:'DIA', name:'道琼斯工业指数', short:'道琼斯', index:'DJI', otc:false },
];
export const cryptoAssets = [
  { id:'BTC', name:'比特币', icon:'/wiseticks/brands/bitcoin.png' },
  { id:'ETH', name:'以太坊', icon:'/wiseticks/brands/ethereum.png' },
];
export const exchanges = [
  { id:'binance', tone:'amber', steps:['注册与安全设置','入金与资金核对','现货买入与记录'], action:'阅读币安教程' },
  { id:'okx', tone:'blue', steps:['注册与安全设置','C2C 订单与到账','现货成交核对'], action:'阅读 OKX 教程' },
  { id:'bitget', tone:'teal', steps:['注册与身份认证','链上转入与到账','现货买卖与费用'], action:'阅读 Bitget 教程' },
  { id:'gate', tone:'purple', steps:['平台与现货入口','入金和交易帮助'], note:'主站买币教程待补充', action:'查看官方入门帮助' },
];
