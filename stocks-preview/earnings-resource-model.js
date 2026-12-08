// Curated links only: a topic mention does not make an article company research.
// Add a company article only after its published URL and access level are checked.
export const EARNINGS_RESOURCES = [
  {
    id:'nvidia-business-earnings',kind:'company',symbols:['NVDA'],status:'published',access:'public',
    title:'英伟达财报怎么看？从计算、网络到毛利率与现金回款',
    url:'https://www.wise-invest.org/articles/us-stocks/nvidia-earnings-analysis',published:'2026-12-06',
    casePeriod:'FY2026 Q3',
    reason:'用历史财报串起计算、网络、毛利率和营运资金。',
  },
  {
    id:'micron-business-earnings',kind:'company',symbols:['MU'],status:'published',access:'public',
    title:'美光靠什么赚钱？从 DRAM、NAND 到 HBM，怎样读懂它的财报',
    url:'https://www.wise-invest.org/articles/us-stocks/micron-memory-business',published:'2026-12-06',
    casePeriod:'FY2025',
    reason:'用全年财报理解产品组合、存储周期与扩产投入。',
  },
  {
    id:'broadcom-business-earnings',kind:'company',symbols:['AVGO'],status:'published',access:'public',
    title:'博通靠什么赚钱？定制芯片、网络与软件业务怎么拆开看',
    url:'https://www.wise-invest.org/articles/us-stocks/broadcom-business-model',published:'2026-12-06',
    casePeriod:'FY2025',
    reason:'拆开定制计算、网络与 VMware，再对照收入确认和现金流。',
  },
  {
    id:'microsoft-ai-earnings',kind:'company',symbols:['MSFT'],status:'published',access:'public',
    title:'微软的 AI 投入怎样变成收入？Azure、软件订阅与资本开支怎么读',
    url:'https://www.wise-invest.org/articles/us-stocks/microsoft-ai-capex',published:'2026-12-06',
    casePeriod:'FY2026 Q1',
    reason:'从 Azure 用量和软件订阅出发，理解资本开支、折旧与现金回报。',
  },
  {
    id:'overlapping-holdings',kind:'method',symbols:[],topics:['overlap'],status:'published',access:'public',
    title:'纳指和标普 500 有什么区别？重叠持仓后该怎么选',
    url:'https://www.wise-invest.org/articles/etf/nasdaq-100-vs-sp500',published:'2026-11-06',
    reason:'同一家公司可能出现在多只基金中。对照自己实际持有的产品，检查是否重复集中于相同公司。',
  },
  {
    id:'fund-selection',kind:'method',symbols:[],topics:['fund-exposure'],status:'published',access:'public',
    title:'纳指与标普基金怎么选？三类购买渠道与产品筛选指南',
    url:'https://www.wise-invest.org/articles/etf/nasdaq-sp500-fund-selection',published:'2026-04-10',
    reason:'确认产品实际跟踪什么，再核对披露持仓；基金名称相似，不代表公司权重相同。',
  },
  {
    id:'premium-nav',kind:'method',symbols:[],topics:['price-nav'],status:'published',access:'public',
    title:'QDII 限购和 ETF 溢价怎么看？买得到不等于值得买',
    url:'https://www.wise-invest.org/articles/etf/qdii-premiums',published:'2026-11-06',
    reason:'公司财报之后，把基金净值、汇率与场内成交价分开，避免将溢价变化归因于企业业绩。',
  },
  {
    id:'holding-review',kind:'method',symbols:[],topics:['holding-review'],status:'published',access:'public',
    title:'纳指与标普进阶问答：资金安排、回撤应对与持有检查',
    url:'https://www.wise-invest.org/articles/etf/index-portfolio-review',published:'2026-04-10',
    reason:'把本次财报放回持有检查，记录原有依据是否改变，而不是只看一次涨跌。',
  },
];

const DEFAULT_TOPICS=['fund-exposure','price-nav','holding-review'];

export function matchEarningsResources(symbol, productIds=[], resources=EARNINGS_RESOURCES, topics=DEFAULT_TOPICS) {
  const key=String(symbol||'').trim().toUpperCase();
  const products=new Set(productIds);
  const ranked=resources.flatMap(item=>{
    if(item.status!=='published'||item.access!=='public'||!item.url?.startsWith('https://www.wise-invest.org/'))return [];
    const exact=item.kind==='company'&&key&&item.symbols?.includes(key);
    const business=item.kind==='industry'&&item.productIds?.some(id=>products.has(id));
    const method=item.kind==='method'&&item.topics?.some(topic=>topics.includes(topic));
    if(!exact&&!business&&!method)return [];
    const topicRank=method?Math.min(...item.topics.filter(topic=>topics.includes(topic)).map(topic=>topics.indexOf(topic))):0;
    return [{...item,match:exact?'company':business?'industry':'method',rank:exact?0:business?1:2+topicRank/10}];
  }).sort((a,b)=>a.rank-b.rank);
  const seen=new Set();
  return ranked.filter(item=>{if(seen.has(item.id))return false;seen.add(item.id);return true;}).slice(0,3);
}

const OFFICIAL_BUSINESS = {
  MU:{title:'HBM 产品与技术',url:'https://www.micron.com/products/memory/hbm',reason:'先确认高带宽内存的产品用途，再核对财报实际披露；产品介绍不等于收入数据。'},
  AVGO:{title:'Custom Silicon · 定制芯片',url:'https://www.broadcom.com/products/custom-silicon',reason:'理解定制芯片业务所处环节，再区分客户项目、交付与确认收入。'},
  NVDA:{title:'数据中心产品与系统',url:'https://www.nvidia.com/en-us/data-center/',reason:'对照计算、网络与系统产品，帮助拆解财报中的业务描述。'},
  MSFT:{title:'Azure 产品目录',url:'https://azure.microsoft.com/en-us/products/',reason:'先定位云服务具体产品；资本开支、收入与利润仍需回到公司财报核对。'},
};
export function officialBusinessResource(symbol) {
  const key=String(symbol||'').trim().toUpperCase();
  return Object.hasOwn(OFFICIAL_BUSINESS,key)?OFFICIAL_BUSINESS[key]:null;
}

export function companyBusinessTerms(symbol, sectors=[]) {
  const key=String(symbol||'').trim().toUpperCase();
  return sectors.flatMap(sector=>(sector.products||[])
    .filter(product=>product.company_symbols?.includes(key))
    .map(product=>({...product,sectorId:sector.id,sectorLabel:sector.label})));
}

export function businessTermUrl(term) {
  const params=new URLSearchParams({view:'sectors',sector:term.sectorId,product:term.id});
  return `/stocks?${params}`;
}
