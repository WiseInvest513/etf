import catalog from './taxonomy.json' with {type:'json'};

export const NAMES = {NVDA:'英伟达',AMD:'超威半导体',AVGO:'博通',MU:'美光科技',INTC:'英特尔',MSFT:'微软',GOOGL:'谷歌',AMZN:'亚马逊',META:'Meta',AAPL:'苹果',TSLA:'特斯拉',ORCL:'甲骨文',TSM:'台积电',VRT:'维谛技术',GEV:'GE Vernova'};
export const EXTRA_NAMES={MRVL:'迈威尔',ASML:'阿斯麦',AMAT:'应用材料',LRCX:'拉姆研究',SNDK:'闪迪',WDC:'西部数据',SIMO:'慧荣科技',RMBS:'Rambus',DELL:'戴尔',SMCI:'超微电脑',APLD:'Applied Digital',IREN:'IREN',LITE:'Lumentum',COHR:'Coherent',AAOI:'应用光电',ANET:'Arista',ETN:'伊顿',PWR:'Quanta',CEG:'星座能源',VST:'Vistra',NRG:'NRG Energy',NEE:'新纪元能源',OKLO:'Oklo',SMR:'NuScale',CCJ:'Cameco',LEU:'Centrus',BWXT:'BWX Technologies',FLNC:'Fluence',SNOW:'Snowflake',PLTR:'Palantir',MDB:'MongoDB',DDOG:'Datadog',PANW:'Palo Alto',CRWD:'CrowdStrike',NET:'Cloudflare',CRM:'Salesforce',NOW:'ServiceNow',APP:'AppLovin',SHOP:'Shopify',TER:'泰瑞达',HSAI:'禾赛',RKLB:'火箭实验室',ASTS:'AST SpaceMobile',LUNR:'Intuitive Machines',PL:'Planet Labs',LMT:'洛克希德马丁',NOC:'诺斯罗普格鲁曼',RTX:'RTX',BA:'波音',WMT:'沃尔玛',DE:'迪尔',BIDU:'百度',BILI:'哔哩哔哩',PDD:'拼多多',LI:'理想汽车',COST:'好市多',ZM:'Zoom',INTU:'Intuit',WDAY:'Workday',HPQ:'惠普'};

const primary = new Set(catalog.sectors.flatMap(sector => sector.primary_symbols));
const catalogProducts = catalog.sectors.flatMap(sector => sector.products.map(product => ({...product,sectorId:sector.id})));
// Existing CHAIN catalog company labels for secondary candidates; where unavailable,
// the security code is used without guessing a company name.
const CANDIDATE_NAMES = {
  ARM:'ARM Holdings',QCOM:'高通',KLAC:'科磊',AMKR:'安靠科技',ENTG:'Entegris',
  NTAP:'NetApp',PSTG:'Pure Storage',HPE:'慧与',CLS:'Celestica',CORZ:'Core Scientific',
  AXTI:'AXT',DUK:'Duke Energy',SO:'Southern Company',TLN:'Talen Energy',
  NNE:'NANO Nuclear Energy',UEC:'Uranium Energy',DNN:'Denison Mines',NXE:'NexGen Energy',
  UUUU:'Energy Fuels',BE:'Bloom Energy',ADBE:'Adobe',RDW:'Redwire',HON:'霍尼韦尔',
  HWM:'Howmet Aerospace',KTOS:'Kratos',LHX:'L3Harris',
};
export const knownCompanyName = symbol => NAMES[symbol] || EXTRA_NAMES[symbol] || CANDIDATE_NAMES[symbol];
export const STOCK_COMPANIES = catalog.companies.map(company => ({
  ...company,
  name: knownCompanyName(company.symbol) || company.symbol,
  primary: primary.has(company.symbol),
  sector: catalog.sectors.find(sector => sector.id === company.primary_sector_id),
  products: catalogProducts.filter(product => product.company_symbols.includes(company.symbol)),
}));
export const COMPANY_DIRECTORY = STOCK_COMPANIES.filter(company => company.primary);
export const COMPANY_CATALOG_DATE = catalog.updated;

// Shared with the visible company overview, so the static introduction follows the same research scope.
export function companyIntroduction(symbol, name, products) {
  const candidate = STOCK_COMPANIES.find(company => company.symbol === symbol)?.observation_status === '候选';
  if (symbol === 'MU') return '美光面向数据中心、终端与汽车等场景，提供 DRAM、NAND 和 NOR 存储产品。观察它时，需要分别看 HBM 的交付、传统存储价格和资本开支。';
  return products.length
    ? `在当前研究目录中，${name}${candidate ? '（候选观察）' : ''}关联${products.slice(0,4).map(product => product.label).join('、')}。下列产品帮助定位业务，完整经营范围仍以公司披露为准。`
    : '公司概览待补充，可先查看已收录财报日程与相关新闻。';
}
