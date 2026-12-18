import { issueUnit } from './ipo-security.js';
import {
  IPO_PAGE_META, IPO_SEO_MARKETS, ipoDate, ipoDetailPath, ipoMarketLabel, ipoNumber,
  ipoRecordStatus, ipoSourceUrl, ipoStatusLabel,
} from './ipo-seo.js';
import { IPO_GUIDES, IPO_SERVICE_URL } from './ipo-guides.js';
import { comparableIssues, comparisonUrl, issuerLinks } from './ipo-research.js';
import { historySeries, performanceSummary } from './ipo-history-model.js';
import { firstDayReturn, isCurrentIssuance, recordEvents } from './ipo-model.js';

const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const h = value => String(value ?? '').replace(/[&<>"']/g, char => ESCAPE[char]);
const FIELD_LABELS = {
  listingDate: '上市日期', applyDate: '申购开始', applyEndDate: '申购截止', applyCode: '申购代码',
  price: '发行价', sharesOffered: '发行股数', firstDayGain: '首日涨跌幅', firstDayOpenPremium: '首日开盘涨跌幅',
  ballotRate: '中签率', subscriptionMultiple: '认购倍数', issuePE: '发行市盈率', industryPE: '行业市盈率',
  mainBusiness: '主营业务', underwriter: '承销商', exchange: '交易所', board: '板块', fullName: '公司全称',
};

function link(href, label) {
  return `<a href="${h(href)}">${h(label)}</a>`;
}

function number(value, suffix = '') {
  const numeric = ipoNumber(value);
  return numeric === null ? '待确认' : `${numeric.toLocaleString('zh-CN', { maximumFractionDigits: 4 })}${suffix}`;
}

function price(value, currency) {
  return ipoNumber(value) === null ? '待确认' : `${number(value)} ${currency || '币种待确认'}`;
}

function offerPrice(record) {
  if (ipoNumber(record.price) > 0) return price(record.price, record.currency);
  if (ipoNumber(record.priceLow) > 0 && ipoNumber(record.priceHigh) > 0) return `${number(record.priceLow)}–${price(record.priceHigh, record.currency)}（发行价区间）`;
  return '待确认';
}

function dates(market, record) {
  return recordEvents({ ...record, market }).filter(event => ipoDate(event.date)).sort((a, b) => a.date.localeCompare(b.date)).map(event => `${event.label} ${event.date}`);
}

function sourceLabel(source, sourceUrl) {
  if (typeof source !== 'string' || !source) return '来源待确认';
  const url = ipoSourceUrl(sourceUrl);
  return url ? link(url, source) : h(source);
}

function snapshotNote(snapshot) {
  const state = snapshot.status === 'stale' ? '部分数据更新延迟或失败，保留最近已收录的资料。'
    : snapshot.status === 'unavailable' ? '当前无可用更新。' : '已收录数据仅对应标注时点。';
  return `<p>来源 ${sourceLabel(snapshot.source, snapshot.sourceUrl)} · 最近成功快照 ${h(snapshot.updatedAt || '待确认')}${snapshot.partialUpdatedAt ? ` · 部分资料补充 ${h(snapshot.partialUpdatedAt)}` : ''}${snapshot.attemptedAt ? ` · 最近尝试 ${h(snapshot.attemptedAt)}` : ''}。${state}${snapshot.warning ? ` ${h(snapshot.warning)}` : ''}</p>`;
}

function recordLabel(market, record) {
  const label = `${record.name || '公司名称待确认'}${record.symbol ? `（${record.symbol}）` : ''}`;
  const href = ipoDetailPath(market, record);
  return href ? link(href, label) : h(label);
}

function firstDayLabel(market, record) {
  if (firstDayReturn({...record,market}) === null) return '待确认';
  const value = number(record.firstDayGain, '%');
  const source = ipoSourceUrl(record.firstDaySourceUrl);
  const date = ipoDate(record.firstDayAsOf) || ipoDate(record.listingDate);
  return `${source ? link(source, value) : h(value)}${date ? `（${h(date)}）` : ''}`;
}

function recordTable(market, records, caption = '已收录样本') {
  if (!records.length) return '<p>暂无符合本页口径的已收录记录。</p>';
  const rows = records.map(record => `<tr><th scope="row">${recordLabel(market, record)}</th><td>${h(ipoStatusLabel(market, record))}</td><td>${h(dates(market, record).join(' / ') || '待确认')}</td><td>${h(offerPrice(record))}</td><td>${firstDayLabel(market, record)}</td><td>${sourceLabel(record.source, record.sourceUrl)}${Object.keys(record.retainedFields || {}).length ? '（部分字段沿用已收录旧值）' : ''}</td></tr>`).join('');
  return `<div class="ipo-static-scroll"><table><caption>${h(ipoMarketLabel(market))} IPO ${h(caption)}</caption><thead><tr><th scope="col">公司</th><th scope="col">状态</th><th scope="col">日程日期</th><th scope="col">发行价</th><th scope="col">首日涨跌幅</th><th scope="col">信息来源</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function recordDate(record) {
  return ipoDate(record.listingDate) || ipoDate(record.expectedDate) || ipoDate(record.applyDate) || ipoDate(record.pricingDate) || ipoDate(record.filingDate) || ipoDate(record.prospectusDate) || ipoDate(record.expectedPricingDate) || '';
}

function sortRecords(records) {
  return [...records].sort((a, b) => recordDate(b).localeCompare(recordDate(a)));
}

function marketSection(snapshot, { history = false, compact = false } = {}) {
  const market = snapshot.market;
  const label = ipoMarketLabel(market);
  const groups = Object.groupBy(snapshot.records, record => ipoRecordStatus(market, record));
  const listed = sortRecords(groups.listed || []);
  const scheduled = sortRecords(snapshot.records.filter(record => isCurrentIssuance({ ...record, market }))).reverse();
  const priced = sortRecords((groups.priced || []).filter(record => !isCurrentIssuance({ ...record, market })));
  const unconfirmed = sortRecords(groups.unconfirmed || []);
  const stats = performanceSummary(listed.map(record => ({...record,market})));
  const listingSummary = listed.length ? `已确认上市 ${listed.length} 条` : '暂无已收录确认上市资料';
  const scheduleSummary = scheduled.length ? `可核实预计发行或申购日程 ${scheduled.length} 条` : '暂无可核实的近期发行或申购日程';
  const resultSummary = stats.count
    ? `首日样本 ${stats.count} 只，${stats.wins} 只上涨、${stats.flat} 只平盘、${stats.losses} 只破发。打新胜率 ${stats.winRate.toFixed(2)}%，首日涨跌幅中位数 ${stats.median.toFixed(2)}%。胜率按首日收盘高于发行价的样本占比计算，未计中签率和费用`
    : '暂无可核实的首日涨跌幅样本';
  const classified = priced.filter(record => record.legacyDateUnverified).length;
  const scope = history ? `${listingSummary}，${resultSummary}。` : `已收录 ${snapshot.records.length} 条。${scheduleSummary}，${listingSummary}，已定价且上市待确认 ${priced.length} 条，其他状态待核实 ${unconfirmed.length} 条。${resultSummary}。${classified ? `定价资料中 ${classified} 条为原始日历分类，实际定价日期待核实。` : ''}`;
  const tableGroup = (heading, records, limit) => `<h3>${heading}</h3>${recordTable(market, compact ? records.slice(0, limit) : records, heading)}`;
  const tables = history ? recordTable(market, listed, '已确认上市历史') : [
    tableGroup('近期申购与预计发行', scheduled, 5),
    tableGroup('已确认上市', listed, 4),
    tableGroup('已定价、上市待确认', priced, 3),
    tableGroup('其他状态待核实', unconfirmed, 2),
  ].join('');
  return `<section data-ipo-market="${h(market)}"><h2>${h(label)}${history ? '已确认上市历史' : ' IPO 发行与日程'}</h2><p>${scope}上述数字仅统计本市场快照。</p>${snapshotNote(snapshot)}${history ? monthlyTable(listed.map(r=>({...r,market})),market) : ''}${tables}<div class="links">${link(`/ipo/${market}`, `查看${label} IPO 全部资料`)}</div></section>`;
}

function guideSection(market) {
  const items = IPO_GUIDES.filter(item => !market || item.market === market);
  const guides = items.map(guide => `<li>${link(guide.href, guide.label)} · ${h(guide.description)}</li>`).join('');
  return `<section><h2>IPO 学习与研究入口</h2><ul>${guides}</ul><div class="links">${link(IPO_SERVICE_URL, 'Wise Invest IPO 服务与教程')}${link('/etf/encyclopedia','ETF 百科')}${link('/learn/stocks', '美股学习')}${link('/stocks?view=companies', '美股公司档案')}${link('/stocks?view=events', '统一市场事件日历')}</div></section>`;
}

function channelNavigation() {
  return `<nav aria-label="IPO 栏目">${IPO_PAGE_META.map(page => link(page.path, page.heading)).join('')}</nav>`;
}

function monthlyTable(records, market) {
  const series = historySeries(records);
  const months = series.monthly.slice().reverse();
  if (!months.length) return '';
  const title = ipoMarketLabel(market) || '跨市场';
  const rows = months.map(({date,mean,median,wins,count,winRate,losses})=>{
    const href = '/ipo/history?' + (market ? 'market='+market+'&' : '')+'mode=mean&point='+date+'&month='+date+'#ipo-history-trend';
    return '<tr><th scope="row">'+link(href,date)+'</th><td>'+count+'</td><td>'+mean.toFixed(2)+'%</td><td>'+median.toFixed(2)+'%</td><td>'+wins+'</td><td>'+winRate.toFixed(2)+'%</td><td>'+losses+'</td></tr>';
  }).join('');
  return '<div class="ipo-static-scroll"><table><caption>'+h(title)+' IPO 首日涨幅与打新胜率</caption><thead><tr>'+
    ['上市月份','样本','月均涨幅','涨幅中位数','上涨家数','月度胜率','破发家数'].map(name=>'<th scope="col">'+name+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function peerSection(record, market, snapshot) {
  const row = {...record,market};
  const {peers, reason} = comparableIssues(row,snapshot.records);
  if (!peers.length) return '';
  return '<section><h2>同市场新股对照</h2><p>'+h(reason)+'</p>'+
    recordTable(market,peers,'相近新股')+link(comparisonUrl([row,...peers.map(r=>({...r,market}))]),'横向对比发行条款和上市表现')+'</section>';
}

function quoteTable(row) {
  const points = Object.entries(row.milestones || {}).filter(([,p])=>ipoSourceUrl(p.sourceUrl));
  if (!points.length) return '';
  const rows = points.map(([n,p])=>'<tr><th scope="row">第 '+h(n)+' 个交易日</th><td>'+link(p.sourceUrl,p.date)+'</td><td>'+h(price(p.close,row.currency))+'</td><td>'+h(number(p.gain,'%'))+'</td></tr>').join('');
  return '<div class="ipo-static-scroll"><table><caption>上市后跟踪 · 收盘相对发行价，未计费用和分红</caption><thead><tr><th scope="col">交易日</th><th scope="col">日期及行情来源</th><th scope="col">收盘价</th><th scope="col">累计涨跌</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function detailBody(page, snapshot) {
  const { record, market } = page;
  const unit = issueUnit({...record,market});
  const estimated = market !== 'hk' && !record.offerAmount && ipoNumber(record.price)>0 && ipoNumber(record.sharesOffered)>0;
  const first = firstDayReturn({...record,market});
  const facts = [
    ...[record.sic && ['SEC 行业分类',record.sic+' · '+record.secIndustry],record.fullNameZh && ['公司全称',record.fullNameZh],record.nameEn && record.nameEn!==record.name && ['英文名',record.nameEn]].filter(Boolean),
    ['证券代码', record.symbol], ['所属市场', ipoMarketLabel(market)], ['交易所', record.exchange], ['板块', record.board], ['行业', record.industry], ['证券类型', record.securityType],
    ['发行价格', offerPrice(record)], [unit==='股' ? '发行股数' : '发行数量', number(record.sharesOffered, ' '+unit)],
    estimated ? ['估算发行额（发行价 × 数量）',price(record.price*record.sharesOffered,record.currency)] : ['发行规模', price(record.offerAmount, record.currency)],
    ['认购倍数', number(record.subscriptionMultiple, ' 倍')], ['中签率', number(record.ballotRate, '%')],
  ];
  if (record.underwriter) facts.push([market==='hk' ? '保荐人' : '承销商',record.underwriter]);
  if (market==='cn') {
    if (ipoNumber(record.issuePE)>0) facts.push(['发行市盈率',number(record.issuePE,' 倍')]);
    if (ipoNumber(record.industryPE)>0) facts.push(['行业市盈率',number(record.industryPE,' 倍')]);
    if (ipoNumber(record.issuePE)>0 && ipoNumber(record.industryPE)>0) facts.push(['相对行业估值差',number((record.issuePE/record.industryPE-1)*100,'%')]);
  }
  const legacyMinimum = /最低申请股数/.test(record.lotSizeBasis || '');
  const minimumApplication = record.minApplicationShares ?? (legacyMinimum ? record.lotSize : null);
  if (ipoNumber(minimumApplication) > 0) facts.push(['最低申请股数', number(minimumApplication, ' 股')]);
  if (!legacyMinimum && ipoNumber(record.lotSize) > 0) facts.push(['每手股数', number(record.lotSize, ' 股')]);
  const isListed = ipoRecordStatus(market, record) === 'listed';
  if (isListed) {
    const firstDayDate = ipoDate(record.firstDayAsOf) || ipoDate(record.listingDate);
    facts.push(['首日涨跌幅', first === null ? '待确认' : `${number(record.firstDayGain, '%')}${firstDayDate ? `（${firstDayDate}）` : ''}`]);
    if (first !== null && ipoNumber(record.firstDayClose) > 0 && firstDayDate) facts.push(['上市首日收盘价', `${price(record.firstDayClose, record.currency)}（${firstDayDate}）`]);
    facts.push(['后续价格', ipoNumber(record.latestPrice) > 0 && ipoDate(record.latestPriceAsOf) ? `${price(record.latestPrice, record.currency)}（${ipoDate(record.latestPriceAsOf)}）` : '待确认']);
  }
  const factHtml = facts.map(([label, value]) => `<div><dt>${h(label)}</dt><dd>${h(value || '待确认')}</dd></div>`).join('');
  const schedule = dates(market, record).map(date => `<li>${h(date)}</li>`).join('');
  const recordTime = [record.sourceKind === 'official' && '官方资料', record.sourceKind === 'aggregated' && '聚合资料', record.statusAsOf && `状态日期 ${record.statusAsOf}`, record.retrievedAt && `采集时间 ${record.retrievedAt}`, record.updatedAt && `记录更新 ${record.updatedAt}`].filter(Boolean).join(' · ');
  const quoteSources = isListed ? [
    first !== null && ipoSourceUrl(record.firstDaySourceUrl) && link(ipoSourceUrl(record.firstDaySourceUrl), '首日收盘报价来源'),
    ipoNumber(record.latestPrice) > 0 && ipoDate(record.latestPriceAsOf) && ipoSourceUrl(record.latestPriceSourceUrl) && link(ipoSourceUrl(record.latestPriceSourceUrl), '后续价格来源'),
  ].filter(Boolean).join(' · ') : '';
  const retainedNote = Object.entries(record.retainedFields || {}).filter(([field]) => FIELD_LABELS[field]).map(([field, date]) => `${FIELD_LABELS[field]}（原采集日期 ${ipoDate(date) || '未收录'}）`).join('、');
  const prospectusSource = ipoSourceUrl(record.prospectusSourceUrl);
  const sources = [
    [record.identitySourceUrl,'发行人名称'],[record.industrySourceUrl,'行业资料'],[record.profileSourceUrl,'业务与行业资料'],[record.listingSourceUrl,'首个交易日'],
    [record.securitySourceUrl,'证券条款'],
  ].filter(([url])=>ipoSourceUrl(url)).map(([url,name])=>link(url,name));
  const related = issuerLinks({...record,market}).map(([url,name])=>link(url,name));
  return `<section data-ipo-detail="${h(record.id)}"><h2>发行资料</h2><p>记录状态 ${h(ipoStatusLabel(market, record))}。${record.mainBusiness ? h(record.mainBusiness) : ''}</p><dl class="ipo-static-facts">${factHtml}</dl><h2>已收录的日程</h2><ul>${schedule}</ul><p>资料来源 ${sourceLabel(record.source, record.sourceUrl)}${recordTime ? ` · ${h(recordTime)}` : ''}。${isListed ? '上市后表现按已收录的原始数据字段显示。' : '预计日程可能变化，上市状态以确认资料为准。'}</p>${prospectusSource ? `<p>此前申购条款来源 ${link(prospectusSource, '原始招股章程')}。</p>` : ''}${retainedNote ? `<p>本次返回缺失的下列字段沿用此前已收录资料，保留原有时点：${h(retainedNote)}。</p>` : ''}${quoteSources ? `<p>${quoteSources}。首日涨跌幅与后续股价保留实际行情日期。</p>` : ''}${record.securityNote ? '<p>'+h(record.securityNote)+'</p>' : ''}<div class="links">${sources.join(' ')}${related.join(' ')}</div>${isListed ? quoteTable(record) : ''}${snapshotNote(snapshot)}</section>${peerSection(record, market, snapshot)}<div class="links">${link(`/ipo/${market}`, `${ipoMarketLabel(market)} IPO 日历`)}${link('/ipo/history', 'IPO 历史与上市后跟踪')}</div>${guideSection(market)}`;
}

export function ipoFallback(page, snapshots, siteNav) {
  const market = IPO_SEO_MARKETS.includes(page.path.slice(5)) ? page.path.slice(5) : null;
  const selected = (market ? [market] : IPO_SEO_MARKETS).map(key=>snapshots[key]).filter(s=>Array.isArray(s?.records));
  const body = page.record ? detailBody(page, snapshots[page.market])
    : `${page.path==='/ipo/history' ? '<h2>各月首日表现如何？</h2><p>按实际上市月份统计，首日收盘高于发行价的家数除以有首日表现的家数得到胜率。平盘计入样本，缺失数据不计。行情日期和来源列在各市场明细中。</p>'+monthlyTable(selected.flatMap(s=>s.records.map(r=>({...r,market:s.market})))) : ''}${selected.map(snapshot => marketSection(snapshot, { history: page.path === '/ipo/history', compact: page.path === '/ipo' })).join('')}${market === 'hk' ? `<section><h2>港股 IPO 申购成本</h2><p>测算按输入的招股价、手数、每手股数与费用、融资金额和期限计算；真实认购结果和通道收费以实际安排为准。</p>${link('/ipo/hk#ipo-hk-cost', '打开港股 IPO 申购成本工具')}</section>` : ''}${guideSection(market)}`;
  return `<style>.seo-ipo nav{flex-wrap:wrap}.seo-ipo .ipo-static-scroll{max-width:100%;overflow-x:auto}.seo-ipo table{width:100%;border-collapse:collapse;text-align:left}.seo-ipo caption{text-align:left;font-weight:600;margin:8px 0}.seo-ipo th,.seo-ipo td{padding:9px 12px;border-bottom:1px solid #e7ebf1;font-size:14px;vertical-align:top}.seo-ipo .ipo-static-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.seo-ipo dd{margin:4px 0;font-weight:600}.seo-ipo dt{font-size:14px;color:#667389}</style><main class="seo-fallback seo-ipo" data-wise-ipo="true">${siteNav}${channelNavigation()}<section class="hero"><h1>${h(page.heading)}</h1><p class="lead">${h(page.description)}</p></section>${body}</main>`;
}

export function ipoStructuredData(page, origin, image) {
  const r = page.record;
  const sources = r && [...new Set([r.sourceUrl,r.profileSourceUrl,r.identitySourceUrl,r.listingSourceUrl,r.securitySourceUrl,
    r.firstDaySourceUrl,...Object.values(r.milestones || {}).map(p=>p.sourceUrl)].map(ipoSourceUrl).filter(Boolean))];
  const trail = [{ name: 'WiseTicks', path: '/' }, { name: 'IPO', path: '/ipo' }];
  if (page.record) trail.push({ name: ipoMarketLabel(page.market), path: `/ipo/${page.market}` });
  if (page.path !== '/ipo') trail.push({ name: page.heading, path: page.path });
  return {
    '@context': 'https://schema.org', '@type': page.record ? 'WebPage' : 'CollectionPage',
    name: page.heading, description: page.description, url: `${origin}${page.path}`,
    inLanguage:'zh-CN',
    ...(image && {image}),
    ...(r && {
      about:{'@type':'Organization',name:r.fullNameZh || r.name, alternateName:[...new Set([r.name,r.nameHant,r.nameEn].filter(Boolean))],
        ...(r.mainBusiness && {description:r.mainBusiness})},
      citation:sources,
      ...(ipoDate(r.materialUpdatedAt || r.updatedAt) && {dateModified:r.materialUpdatedAt || r.updatedAt}),
    }),
    isPartOf: { '@type': 'WebSite', name: 'WiseTicks', url: origin },
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: trail.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: `${origin}${item.path}` })) },
  };
}
