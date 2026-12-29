// Shared UI contract: docs/ui-constraints.md. All pages reuse these two nav levels.
import {legacyDestination} from '../navigation/legacy-routes.js';
import {COST_TOOL_SEO,EARNINGS_SEO,MACRO_SEO,TODAY_PAGE_META} from '../seo/seo-content.js';
import {LEARNING_ROUTE_META} from '../learn/learning-route-meta.js';
import {IPO_PAGE_META} from '../ipo/ipo-seo.js';
import {MACRO_PAGES} from '../../stocks-preview/macro-pages.js';
import {STOCK_COMPANY_PAGES} from '../../stocks-preview/company-seo.js';
import {CRYPTO_ASSET_PAGES} from '../crypto/crypto-seo.js';
export const PRIMARY_NAV=[['ETF','/indices'],['美股','/stocks'],['持仓','/hold'],['IPO','/ipo'],['Web3','/crypto'],['工具','/tools'],['学习','/learn']];
export const IPO_NAV=[['IPO 总览','/ipo'],['美股 IPO','/ipo/us'],['港股 IPO','/ipo/hk'],['A 股 IPO','/ipo/cn'],['上市历史','/ipo/history']];
export const HOLD_NAV=[['名人持仓','/hold'],['机构持仓','/hold/institutions'],['七巨头','/hold/mag7'],['共同持仓','/hold/common'],['公司反查','/hold/companies'],['公开动态','/hold/activity'],['特朗普','/hold/trump']];
export const CRYPTO_VIEWS=[['news','快讯'],['market','行情'],['analysis','深入分析']];
// Stock research views share this model; the event calendar is a utility entry.
export const STOCK_VIEWS=[['news','快讯'],['macro','宏观'],['earnings','财报'],['sectors','赛道'],['companies','公司'],['observations','观察']];
export const STOCK_CALENDAR_VIEW=['events','事件日历'];
export const PLATFORM_PAGE_META=[
  {path:'/changelog',title:'ETF、基金与市场工具更新日志 - WiseTicks',heading:'WiseTicks 更新日志',description:'按发布日期查看 WiseTicks 场内 ETF 折溢价、QDII 申购额度、美股财报、持仓与新股研究的功能和维护记录，直接进入对应工具。'},
  {path:'/etf/encyclopedia',title:'ETF百科：三大指数40年走势、回撤与回本时间 - WiseTicks',heading:'ETF 百科',description:'详细了解纳斯达克100、标普500、道琼斯，查看40年真实日线统计、累计涨幅、最大回撤、历史高点回本时间及参考ETF持仓。'},
  {path:'/indices',title:'ETF 总览：指数表现、估值与基金筛选 - WiseTicks',heading:'ETF 总览',description:'查看指数表现、估值、基金申购与场内溢价，从纳指、标普和主动基金进入产品比较。'},
  {path:'/crypto',title:'加密快讯、人物动态与市场状态 - WiseTicks',heading:'加密快讯与行情',description:'跟踪加密新闻、CZ 与何一、马斯克推文和理财提醒；查看市值矩阵、恐惧与贪婪指数、清算数据及有依据的市场阶段观察。'},
  {path:'/learn',title:'ETF、美股、加密、期权与合约学习路线 - WiseTicks',heading:'ETF、美股、加密、期权与合约学习路线',description:'在 WiseTicks 学习 ETF、美股、加密资产、期权与合约，从基础概念读起，按章节做练习，并前往 Wise Invest 阅读进阶教程。'},
  {path:'/tools',title:'基金查询、产品对比与买入成本计算 - WiseTicks',heading:'投资工具',description:'查询跨分类基金申购额度，并排比较基金与ETF的公开资料，按示例参数计算申购费、佣金与溢价成本。数据保留原始日期，不预测收益。',robots:'noindex,follow'},
  COST_TOOL_SEO,
  {path:'/stocks',title:'美股快讯、财报与公司研究 - WiseTicks',heading:'美股研究',description:'查看美股快讯、宏观日程、财报、赛道、公司档案与持续观察。行情和新闻保留来源与快照日期，区分官方确认、日历估计和研究底稿。'},
  EARNINGS_SEO,
  MACRO_SEO,
  ...MACRO_PAGES,
  ...STOCK_COMPANY_PAGES,
  ...CRYPTO_ASSET_PAGES,
];
export const PLATFORM_ROUTE_META=[...PLATFORM_PAGE_META,...Object.values(TODAY_PAGE_META),...LEARNING_ROUTE_META,...IPO_PAGE_META];
export const ETF_NAV=[['纳指基金','/nasdaq'],['标普基金','/sp500'],['主动基金','/active'],['场内 ETF','/etf'],['QDII 估值','/qdii'],['ETF 百科','/etf/encyclopedia'],['购买路径','/guide'],['链上美股','/onchain']];
// Functional icons for the shared category navigation (not product brands).
export const SECTION_NAV_ICONS={
  '/hold':'observations','/hold/institutions':'macro','/hold/common':'network','/hold/companies':'search','/hold/celebrities':'observations','/hold/mag7':'companies','/hold/activity':'news','/hold/trump':'recap',
  '/nasdaq':'market','/sp500':'funds','/active':'active','/etf':'macro',
  '/qdii':'estimate','/etf/encyclopedia':'learn','/guide':'buy','/onchain':'network',
  '/ipo':'calendar','/ipo/us':'market','/ipo/hk':'market','/ipo/cn':'market','/ipo/history':'recap',
  news:'news',market:'market',analysis:'search',learn:'learn',
};
export const TOOL_LINKS=[
  {icon:'⚖️',tone:'blue',title:'比较基金与 ETF',description:'并排查看公开资料、费率与数据日期。',href:'/tools?view=compare'},
  {icon:'💰',tone:'teal',title:'跨分类查申购额度',description:'查询纳指、标普、主动基金并导出当前筛选。',href:'/today/qdii-limits'},
  {icon:'📊',tone:'amber',title:'按溢价查看场内 ETF',description:'在场内 ETF 列表直接排序，保留两侧日期。',href:'/etf?sort=premium&direction=desc'},
  {icon:'🧮',tone:'blue',title:'买入成本计算',description:'按示例参数计算申购费、佣金和溢价。',href:COST_TOOL_SEO.path},
];
export const LEARNING_LINKS=[
  {icon:'🧺',tone:'blue',title:'ETF 与指数学习',description:'理解指数与基金、净值与溢价，再用站内工具对比产品和购买路径。',href:'/learn/etf',label:'开始 ETF 学习'},
  {icon:'📈',tone:'purple',title:'美股入门',description:'从认识股票和读财报，到了解账户、资金和第一笔订单。',href:'/learn/stocks',label:'开始美股学习'},
  {icon:'🪙',tone:'amber',title:'加密资产入门',description:'认识加密资产和钱包，学习核对现货订单与链上到账。',href:'/learn/crypto',label:'开始加密学习'},
  {icon:'📚',tone:'teal',title:'教程与深入研究',description:'信息在这里汇合，完整文章和教程在主站继续。',href:'https://www.wise-invest.org/articles',label:'前往 Wise Invest'},
];

// The shared footer links directly to current workspaces, never retired screens.
export const FOOTER_NAV_GROUPS=[
  {id:'etf',title:'ETF 与基金',links:[
    ...ETF_NAV.filter(([,href])=>['/nasdaq','/sp500','/etf'].includes(href)).map(([label,href])=>({label,href})),
    {label:'QDII 估值',href:'/qdii',separate:true},
    {label:'申购额度查询',href:'/today/qdii-limits'},
    {label:'ETF 百科',href:'/etf/encyclopedia'},
  ]},
  {id:'markets',title:'市场与工具',links:[
    {label:'美股研究',href:'/stocks'},
    {label:'IPO 日历与上市历史',href:'/ipo'},
    {label:'加密快讯',href:'/crypto'},
    {label:'加密行情',href:'/crypto?view=market'},
    {label:'产品对比',href:'/tools?view=compare',description:'比较基金与 ETF',separate:true},
    {label:'买入成本计算',href:COST_TOOL_SEO.path},
    {label:'学习中心',href:'/learn'},
    {label:'更新日志',href:'/changelog'},
  ]},
  {id:'wise',title:'我的生态',links:[
    {label:'Wise 主站',href:'https://www.wise-invest.org/',description:'文章、教程与系统学习',icon:'/wiseticks/brands/wise-invest.svg?v=orbit-c1'},
    {label:'Wise HOLD',href:'/hold',description:'名人持仓、机构 13F 与公开披露',icon:'/wiseticks/brands/wise-hold.svg'},
    {label:'Wise VIP',href:'https://vip.wise-invest.org/join',description:'会员内容与研究服务',icon:'/wiseticks/brands/wise-vip.webp'},
  ]},
  {id:'social',title:'社媒平台',wechat:{name:'庆辩',image:'/wiseticks/community/qingbian-wechat.png',preview:'/wiseticks/community/qingbian-wechat-preview.webp'},links:[
    {label:'X',href:'https://x.com/WiseInvest513',description:'WiseInvest513 的 X 主页',icon:'/wiseticks/social/x.svg'},
    {label:'YouTube',href:'https://www.youtube.com/@WiseInvest513',description:'WiseInvest513 的视频频道',icon:'/wiseticks/social/youtube.svg'},
    {label:'小红书',href:'https://www.xiaohongshu.com/user/profile/6373a8ba0000000024014988',description:'Wise Invest 的小红书主页',icon:'/wiseticks/social/xiaohongshu.svg'},
    {label:'哔哩哔哩',href:'https://space.bilibili.com/347066091',description:'Wise Invest 的哔哩哔哩主页',icon:'/wiseticks/social/bilibili.svg'},
  ]},
];
export function activeSection(path) {
  const destination=legacyDestination(path);
  if(destination)return activeSection(destination.split('?')[0]);
  if(path==='/changelog')return '更新日志';
  if(path==='/'||path==='/overview')return '总览';
  if(path==='/lazy'||path.startsWith('/learn'))return '学习';
  if(path.startsWith('/crypto'))return 'Web3';
  if(path==='/hold'||path.startsWith('/hold/'))return '持仓';
  if(path.startsWith('/stocks'))return '美股';
  if(path==='/ipo'||path.startsWith('/ipo/'))return 'IPO';
  if(path==='/tools'||path===COST_TOOL_SEO.path||path==='/chooser'||path.startsWith('/today/'))return '工具';
  return 'ETF';
}
