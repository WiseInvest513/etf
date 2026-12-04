export const INDEX_CONTENT=[
  {key:'NDX',name:'纳斯达克100',ticker:'QQQ',symbol:'NDX',tone:'blue',tagline:'非金融龙头 · 成长与科技',method:'修正市值加权',summary:'衡量在纳斯达克上市的大型非金融企业的表现。成分覆盖科技、通信和消费等领域，单一行业与大型公司对指数的影响较明显。',risk:'成分和行业相对集中，成长股估值与企业盈利变化会影响波动。',source:'Nasdaq',sourceUrl:'https://indexes.nasdaq.com/docs/methodology_NDX.pdf',list:'/nasdaq'},
  {key:'SPX',name:'标普500',ticker:'VOO',symbol:'SPX',tone:'teal',tagline:'美国大盘 · 行业覆盖更广',method:'自由流通市值加权',summary:'由美国大型上市公司组成，覆盖多个行业。公司可供交易的股票市值影响其权重；大公司对指数的影响通常更大。',risk:'行业较分散，仍存在美股整体下跌、市场集中度和汇率风险。',source:'S&P Dow Jones Indices',sourceUrl:'https://www.spglobal.com/spdji/en/indices/equity/sp-500/',list:'/sp500'},
  {key:'DJI',name:'道琼斯工业指数',ticker:'DIA',symbol:'DJI',tone:'purple',tagline:'30家蓝筹企业',method:'价格加权',summary:'由30家美国蓝筹企业组成。采用价格加权，股票价格较高的成分通常有更高的指数权重；价格变化和拆股的处理由指数规则确定。',risk:'成分数量较少，价格加权与市值加权的结果不同，不代表整个美股市场。',source:'S&P Dow Jones Indices',sourceUrl:'https://www.spglobal.com/spdji/en/research-insights/index-literacy/the-sp-500-and-the-dow/',list:'/etf'},
];
export const INDEX_COLORS=['#3477ff','#20b3aa','#8359eb','#efa52e','#e577a1','#6388d6','#41a579','#ed8159','#a6a24b','#63b6e9'];
export function indexContent(key){return INDEX_CONTENT.find(item=>item.key===key)||INDEX_CONTENT[0];}
export function encyclopediaHref(key='NDX'){return `/etf/encyclopedia?index=${key}`;}
