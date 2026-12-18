import { mainSiteOrigin } from '../navigation/main-site.js';
const MAIN_SITE = mainSiteOrigin();

export const IPO_SERVICE_URL = `${MAIN_SITE}/ipo`;

// Canonical article URLs from the main site's article-url-registry.json (six migrated guides).
export const IPO_GUIDES = [
  { id: 'tengda-broker', market: 'hk', label: '腾达证券开户与入金', href: `${MAIN_SITE}/articles/cross-border/tengda-account`, description: '核对开户、同名入金和产品权限。' },
  { id: 'zhifu', market: 'hk', label: '致富证券开户与费用', href: `${MAIN_SITE}/articles/cross-border/chief-securities-account`, description: '了解申请材料、渠道权益和收费条件。' },
  { id: 'futu-broker', market: 'hk', label: '复星证券开户', href: `${MAIN_SITE}/articles/cross-border/fosun-securities-account`, description: '核对账户权限、开户材料和费用说明。' },
  { id: 'ifas-fuxing', market: 'hk', label: '复星证券入金', href: `${MAIN_SITE}/articles/cross-border/fosun-deposit-za-ifast`, description: '众安 eDDA、iFAST 汇款及到账核对。' },
  { id: 'StockCoin', market: 'hk', label: 'StockCoin 港股申购与 IPO 产品', href: `${MAIN_SITE}/articles/crypto/stockcoin-ipo`, description: '阅读产品协议、份额确认、锁定和赎回条件。' },
  { id: 'stablestock', market: 'hk', label: 'StableStock 香港监管警示', href: `${MAIN_SITE}/articles/crypto/stablestock-hong-kong-stocks`, description: '核对监管警示、旧版账户和退出凭据。' },
];
