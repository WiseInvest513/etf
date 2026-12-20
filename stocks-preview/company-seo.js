import {STOCK_COMPANIES,COMPANY_CATALOG_DATE,companyIntroduction} from './company-catalog.js';
import {matchEarningsResources,officialBusinessResource} from './earnings-resource-model.js';
import {HOLD_COMPANIES} from '../src/hold/company-coverage.js';

export const STOCK_COMPANY_PAGES = STOCK_COMPANIES.map(company => {
  const {symbol,name,sector,products,primary,observation_status:observationStatus}=company;
  const identity = name === symbol ? symbol : `${name}（${symbol}）`;
  const heading = `${identity} 公司档案`;
  const status = primary ? '公司研究' : '候选观察';
  const updatedAt = [COMPANY_CATALOG_DATE,...matchEarningsResources(symbol,[],undefined,[]).map(item=>item.published)].sort().at(-1);
  return {
    path:`/stocks/companies/${symbol}`,
    title:`${identity} · ${status}、业务与财报 - WiseTicks`,
    heading,
    description:`${identity}属于 WiseTicks ${sector.label}研究目录${primary?'':'（候选观察）'}，关联${products.slice(0,3).map(product=>product.label).join('、')}。查看公司业务、财报与国内基金披露资料。`,
    symbol,name,sector,products,primary,observationStatus,
    updatedAt,
  };
});

const pagesBySymbol = new Map(STOCK_COMPANY_PAGES.map(page => [page.symbol,page]));
export function getStockCompanyPage(symbol) {
  return typeof symbol === 'string' ? pagesBySymbol.get(symbol.toUpperCase()) : undefined;
}

export function stockCompanyPageFromPath(pathname) {
  const match = /^\/stocks\/companies\/([a-zA-Z0-9._-]+)\/?$/.exec(pathname);
  return match ? getStockCompanyPage(match[1]) : undefined;
}

const sectorHref = (sectorId, productId) => `/stocks?${new URLSearchParams({view:'sectors',sector:sectorId,...(productId?{product:productId}:{})})}`;

export function companyFallback(page,navHtml,escape) {
  const {symbol,name,sector,products,primary}=page;
  const sources = sector.sources || [];
  const research = matchEarningsResources(symbol,[],undefined,[]);
  const official = officialBusinessResource(symbol);
  const peers = STOCK_COMPANY_PAGES.filter(other => other.symbol !== symbol && other.sector.id === sector.id);
  const link = (url,label) => `<a href="${escape(url)}">${escape(label)}</a>`;
  const status = primary ? page.observationStatus : '候选观察';
  return `${navHtml}
<section class="hero"><h1>${escape(page.heading)}</h1><p class="lead">${escape(page.description)}</p><p>${escape(sector.label)} · ${escape(status)} · 研究目录版本日期 ${escape(COMPANY_CATALOG_DATE)}</p></section>
<section><h2>公司业务与关联产品</h2><p>${escape(companyIntroduction(symbol,name,products))}</p>
<div class="faq">${products.map(product=>`<article><h3>${link(sectorHref(product.sectorId,product.id),product.label)}</h3><p>${escape(product.examples_and_scope)}</p></article>`).join('')}</div><p class="note">产品介绍保留赛道范围；研究目录仅代表本站收录的业务观察，具体项目状态、订单关系与收入以公司披露为准。${primary?'':'候选观察主体尚待进一步核验。'}</p></section>
<section><h2>研究资料与出处</h2><ul>${official?`<li>${link(official.url,official.title)} · ${escape(official.reason)}</li>`:''}${sources.filter(source=>source.url!==official?.url).map(source=>`<li>${link(source.url,source.title)}（赛道参考）</li>`).join('')}${research.map(item=>`<li>${link(item.url,item.title)} · ${escape(item.casePeriod)} · ${escape(item.reason)}</li>`).join('')}</ul></section>
<section><h2>财报、基金与资讯</h2><p>财报日程与实际披露分别记录。公司报价、财报结果和基金持仓须以有日期的公开快照及权限为准。</p><div class="links">${link(`${page.path}?tab=earnings`,'财报拆解')}${link(`${page.path}?tab=funds`,'国内基金')}${link(`${page.path}?tab=news`,'相关新闻')}${link('/stocks/earnings','美股财报日历')}${link(HOLD_COMPANIES.includes(symbol)?`/hold/companies/${symbol}`:'/hold/companies','机构持仓查询')}${link('/learn/stocks','公司与财报学习')}</div></section>
<section><h2>同赛道公司</h2><div class="links">${link(sectorHref(sector.id),sector.label+'赛道')}${peers.map(peer=>link(peer.path,`${peer.name===peer.symbol?peer.symbol:peer.name+' '+peer.symbol}${peer.primary?'':'（候选）'}`)).join('')}${link('/stocks?view=companies','全部公司目录')}</div></section>`;
}
