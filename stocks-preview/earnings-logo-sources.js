export const EARNINGS_LOGO_ATTRIBUTION = 'https://www.allinvestview.com/tools/ticker-logos/';

const CDN = 'https://cdn.tickerlogos.com/';

// Domains and direct image URLs are vetted per issuer. No image files are stored here.
const logoDomains = {
  AAPL: {domain: 'apple.com', names: ['Apple', '苹果']},
  ABM: {domain: 'abm.com', names: ['ABM Industries']},
  ABVX: {domain: 'abivax.com', names: ['Abivax SA']},
  ACN: {domain: 'accenture.com', names: ['Accenture']},
  ADBE: {domain: 'adobe.com', names: ['Adobe']},
  AIV: {domain: 'aimco.com', names: ['Apartment Investment and Management Company']},
  AMD: {domain: 'amd.com', names: ['Advanced Micro Devices', '超威半导体']},
  AMZN: {domain: 'amazon.com', names: ['Amazon.com', '亚马逊']},
  ASTS: {domain: 'ast-science.com', names: ['AST SpaceMobile']},
  AVAV: {domain: 'avinc.com', names: ['AeroVironment']},
  AVGO: {domain: 'broadcom.com', names: ['Broadcom', '博通']},
  BDL: {domain: 'flanigans.net', names: ["Flanigan's Enterprises"]},
  BHP: {domain: 'bhp.com', names: ['BHP Group']},
  BILI: {domain: 'bilibili.com', names: ['Bilibili', '哔哩哔哩']},
  BIRK: {domain: 'birkenstock-holding.com', names: ['Birkenstock Holding']},
  CAG: {domain: 'conagrabrands.com', names: ['Conagra Brands']},
  CASY: {domain: 'caseys.com', names: ['Caseys General Stores']},
  CCL: {domain: 'carnivalcorp.com', names: ['Carnival Corporation Ltd.', 'Carnival Corporation & plc']},
  CHWY: {domain: 'chewy.com', names: ['Chewy']},
  CIEN: {domain: 'ciena.com', names: ['Ciena']},
  COE: {domain: '51talk.com', names: ['51Talk Online Education Group']},
  COHR: {domain: 'coherent.com', names: ['Coherent']},
  COST: {domain: 'costco.com', names: ['Costco Wholesale', '好市多']},
  CRWD: {domain: 'crowdstrike.com', names: ['CrowdStrike Holdings', 'CrowdStrike']},
  CSPI: {domain: 'cspi.com', names: ['CSP']},
  CTAS: {domain: 'cintas.com', names: ['Cintas']},
  DAKT: {domain: 'daktronics.com', names: ['Daktronics']},
  DE: {domain: 'deere.com', names: ['Deere & Company', '迪尔']},
  DRI: {domain: 'darden.com', names: ['Darden Restaurants']},
  EDSA: {domain: 'edesabiotech.com', names: ['Edesa Biotech']},
  EH: {domain: 'ehang.com', names: ['EHang Holdings']},
  EPAC: {domain: 'enerpactoolgroup.com', names: ['Enerpac Tool Group']},
  FIZZ: {domain: 'nationalbeverage.com', names: ['National Beverage']},
  GIS: {domain: 'generalmills.com', names: ['General Mills']},
  GME: {domain: 'gamestop.com', names: ['GameStop']},
  GNSS: {domain: 'genasys.com', names: ['Genasys']},
  GOOGL: {domain: 'abc.xyz', names: ['Alphabet', '谷歌']},
  HEI: {domain: 'heico.com', names: ['Heico']},
  'HEI.A': {domain: 'heico.com', names: ['Heico']},
  HPQ: {domain: 'hp.com', names: ['HP', '惠普']},
  HUBG: {domain: 'hubgroup.com', names: ['Hub Group']},
  JBL: {domain: 'jabil.com', names: ['Jabil']},
  JOUT: {domain: 'johnsonoutdoors.com', names: ['Johnson Outdoors']},
  KEP: {domain: 'kepco.co.kr', names: ['Korea Electric Power']},
  LEN: {domain: 'lennar.com', names: ['Lennar']},
  'LEN.B': {domain: 'lennar.com', names: ['Lennar']},
  LI: {domain: 'lixiang.com', names: ['Li Auto', '理想汽车']},
  LITE: {domain: 'lumentum.com', names: ['Lumentum Holdings', 'Lumentum']},
  LULU: {domain: 'lululemon.com', names: ['lululemon athletica']},
  LW: {domain: 'lambweston.com', names: ['Lamb Weston Holdings']},
  MLKN: {domain: 'millerknoll.com', names: ['MillerKnoll']},
  MOMO: {domain: 'ir.hellogroup.com', names: ['Hello Group']},
  MSFT: {domain: 'microsoft.com', names: ['Microsoft', '微软']},
  MTN: {domain: 'vailresorts.com', names: ['Vail Resorts']},
  NDSN: {domain: 'nordson.com', names: ['Nordson']},
  NKE: {domain: 'nike.com', names: ['Nike']},
  NVDA: {domain: 'nvidia.com', names: ['NVIDIA', '英伟达']},
  ODC: {domain: 'oildri.com', names: ['Oil-Dri Corporation Of America']},
  OGI: {domain: 'organigram.ca', names: ['Organigram Global']},
  ORCL: {domain: 'oracle.com', names: ['Oracle', '甲骨文']},
  OTLK: {domain: 'outlooktherapeutics.com', names: ['Outlook Therapeutics']},
  PAYX: {domain: 'paychex.com', names: ['Paychex']},
  PL: {domain: 'planet.com', names: ['Planet Labs']},
  PLAB: {domain: 'photronics.com', names: ['Photronics']},
  RH: {domain: 'rh.com', names: ['RH']},
  RKLB: {domain: 'rocketlabcorp.com', names: ['Rocket Lab', '火箭实验室']},
  SGU: {domain: 'stargrouplp.com', names: ['Star Group, L.P.']},
  SNDK: {domain: 'sandisk.com', names: ['Sandisk', '闪迪']},
  SNPS: {domain: 'synopsys.com', names: ['Synopsys']},
  TER: {domain: 'teradyne.com', names: ['Teradyne', '泰瑞达']},
  TOL: {domain: 'tollbrothers.com', names: ['Toll Brothers']},
  TTC: {domain: 'thetorocompany.com', names: ['Toro Company (The)', 'The Toro Company']},
  UEC: {domain: 'uraniumenergy.com', names: ['Uranium Energy']},
  VIRC: {domain: 'virco.com', names: ['Virco Manufacturing']},
  VRSA: {domain: 'versabank.com', names: ['Versa Bancorp']},
  VRT: {domain: 'vertiv.com', names: ['Vertiv Holdings', '维谛技术']},
  WDAY: {domain: 'workday.com', names: ['Workday']},
  WGO: {domain: 'winnebagoind.com', names: ['Winnebago Industries']},
  ZDGE: {domain: 'zedge.net', names: ['Zedge']},
  ZM: {domain: 'zoom.us', names: ['Zoom Communications', 'Zoom Video Communications', 'Zoom']},
};

const directImages = {
  AZO: {
    url: 'https://logoapi.sh/icon/autozone.com.png?size=128&fallback=404',
    names: ['AutoZone'],
  },
  CPB: {
    url: 'https://www.thecampbellscompany.com/wp-content/uploads/2021/03/favicon.png',
    names: ["The Campbell's Company"],
  },
  CURR: {
    url: 'https://static.wixstatic.com/media/5053b0_1e31897dfbb04fb9b2ed967b652f146b~mv2.png/v1/fill/w_248,h_86,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/5053b0_1e31897dfbb04fb9b2ed967b652f146b~mv2.png',
    names: ['Currenc Group'],
  },
  LOT: {
    url: 'https://www.lotuscars.com/dist/portal-site/favicon.png',
    names: ['Lotus Technology'],
  },
  SAIL: {
    url: 'https://www.sailpoint.com/icon.png?icon.43cvd27n5co6j.png',
    names: ['SailPoint'],
  },
  SUNB: {
    url: 'https://ir.sunbeltrentals.com/_assets/_9586f062e4b011ba1ebab98a73b26959/sunbeltrentals/files/theme/images/favicons/apple-touch-icon.png',
    names: ['Sunbelt Rentals Holdings'],
  },
  MU: {
    url: 'https://www.micron.com/content/dam/micron/global/favicon/apple-icon-180x180.png',
    names: ['Micron Technology', '美光科技'],
  },
};

function normalizeName(name) {
  return name.normalize('NFKC').toLowerCase()
    .replace(/['’]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/(?: (?:incorporated|inc|corporation|corp|company|co|limited|ltd|plc|pbc))+$/u, '');
}

export function getEarningsLogo(symbol, name) {
  if (typeof symbol !== 'string' || typeof name !== 'string') return null;

  const ticker = symbol.trim().toUpperCase();
  const source = Object.hasOwn(directImages, ticker) ? directImages[ticker]
    : Object.hasOwn(logoDomains, ticker) ? logoDomains[ticker] : null;
  const issuer = normalizeName(name);
  if (!source || !issuer || !source.names.some(alias => normalizeName(alias) === issuer)) return null;

  return source.url
    ? {url: source.url}
    : {url: `${CDN}${source.domain}`, attribution: EARNINGS_LOGO_ATTRIBUTION};
}
