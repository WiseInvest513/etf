import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { IPO_PAGE_META, IPO_SEO_MARKETS, ipoMarketLabel, ipoSourceUrl, ipoStatusLabel } from '../src/ipo/ipo-seo.js';
import { amount, firstDayReturn, minimumApplicationPrincipal, money, offerPrice, percent, recordEvents } from '../src/ipo/ipo-model.js';
import { issueUnit } from '../src/ipo/ipo-security.js';

const brand = new URL('../public/wiseticks/brand/', import.meta.url);
const paper = '#f7f6f0', ink = '#172636', muted = '#55626d', gold = '#e6c267';
const directories = {
  '/ipo': ['新股研究', '美股、港股、A 股', '发行日程', '新股对比', '历史表现'],
  '/ipo/us': ['美股 IPO', '定价与发行文件', '发行价格', '发行数量', '发行规模'],
  '/ipo/hk': ['港股 IPO', '申购与上市安排', '招股价格', '最低本金', '认购倍数'],
  '/ipo/cn': ['A 股 IPO', '沪深北新股', '申购日期', '中签率', '发行市盈率'],
  '/ipo/history': ['打新回顾', '按市场与上市日期比较', '首日涨跌', '打新胜率', '破发统计'],
};

// Register every split unicode range under one alias, including the Latin
// subset. CI images need no installed system font or remote font downloads.
let fonts;
async function loadFonts() {
  const base = import.meta.resolve('@fontsource-variable/noto-sans-sc');
  const files = fileURLToPath(new URL('./files/', base));
  const subsets = (await readdir(files)).filter(f => f.endsWith('-wght-normal.woff2'));
  if (!subsets.length || subsets.some(f => !GlobalFonts.registerFromPath(path.join(files, f), 'WiseIpoSC'))) {
    throw new Error('Could not register the Noto Sans SC IPO card fonts');
  }
}

async function vector(name, width, height) {
  const svg = await readFile(new URL(name, brand), 'utf8');
  return loadImage(Buffer.from(svg.replace('<svg ', '<svg width="' + width + '" height="' + height + '" ')));
}

function quoteName(value) {
  const source = ipoSourceUrl(value);
  if (!source) return '';
  const host = new URL(source).hostname;
  return ({
    'query1.finance.yahoo.com': 'Yahoo Finance', 'web.ifzq.gtimg.cn': '腾讯财经',
    'quotes.sina.cn': '新浪财经', 'www.hkex.com.hk': '港交所每日行情',
  })[host] || host;
}

function details({ market, record }) {
  const row = { ...record, market };
  const events = recordEvents(row);
  const date = ['上市', '申购截止', '预计上市', '预计定价', '定价', '提交招股书', '招股书日期', '申购开始']
    .map(label => events.find(e => e.label === label)).find(Boolean) || events[0];
  const gain = firstDayReturn(row);
  const principal = minimumApplicationPrincipal(row);
  const value = offerPrice(row);
  const unit = issueUnit(row);
  const basis = unit === '单位' ? ' / SPAC 单位' : unit === '份 ADS' ? ' / ADS' : '';
  const stats = [
    [(row.price || !row.priceLow ? '发行价' : '招股价格') + basis, value === '—' ? '未收录' : value],
    date && [date.label === '上市' ? '上市日期' : date.label, date.date],
  ];
  if (gain !== null) stats.push(['首日涨跌', percent(gain)]);
  else if (principal) stats.push([principal.isRange ? '最低本金（上限价，未含费用）' : '最低本金（未含费用）', money(principal.high, row.currency)]);
  else if (row.sharesOffered > 0) stats.push(['发行数量', amount(row.sharesOffered) + ' ' + unit]);
  else if (row.applyCode) stats.push(['申购代码', row.applyCode]);
  return {
    badge: ipoMarketLabel(market) + ' IPO', symbol: row.symbol, status: ipoStatusLabel(market, row),
    title: row.name,
    subtitle: [row.nameEn, row.originalName, row.fullName].find(name => name && name !== row.name)
      || [row.board || row.exchange, row.industry || row.securityType].filter(Boolean).join('   ·   '),
    stats: stats.filter(Boolean),
    source: [...new Set([row.source, quoteName(row.listingSourceUrl), gain !== null && quoteName(row.firstDaySourceUrl)])]
      .filter(Boolean).join('、'),
  };
}

function directory(page) {
  const [badge, subtitle, ...topics] = directories[page.path];
  return {
    badge, title: page.heading || IPO_PAGE_META.find(p => p.path === page.path).heading,
    subtitle, stats: topics.map(topic => ['', topic]),
  };
}

export async function createIpoSocial(dist) {
  const out = path.join(dist, 'ipo-social');
  fonts ??= loadFonts();
  const [icon, wordmark, signature] = await Promise.all([
    vector('wiseticks-icon.svg', 112, 112), vector('wiseticks-wordmark.svg', 576, 100),
    loadImage(await readFile(new URL('wise-invest-signature.png', brand))), fonts,
    ...IPO_SEO_MARKETS.map(market => mkdir(path.join(out, market), {recursive:true})),
  ]);
  const canvas = createCanvas(1200, 630);
  const c = canvas.getContext('2d');
  const font = (weight, size) => { c.font = weight + ' ' + size + 'px WiseIpoSC'; };
  function text(value, x, y, width, size, weight, color = ink, align = 'left') {
    if (!value) return;
    font(weight, size);
    const actual = c.measureText(value).width;
    if (actual > width) font(weight, Math.max(26, Math.floor(size * width / actual)));
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(value, x, y, width);
  }
  function rect(x, y, width, height, color) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  c.textBaseline = 'middle';
  rect(0, 0, 1200, 630, paper);
  c.drawImage(icon, 60, 34, 52, 52);
  c.drawImage(wordmark, 126, 36, 272, 47);
  const height = 192 * signature.height / signature.width;
  c.save();
  c.beginPath();
  c.roundRect(948, 34, 192, height, height * .2);
  c.clip();
  c.drawImage(signature, 948, 34, 192, height);
  c.restore();
  rect(60, 117, 1080, 2, ink);

  return async function render(page) {
    const detail = Boolean(page.record);
    if (detail ? !IPO_SEO_MARKETS.includes(page.market) || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(page.record.id)
      : !Object.hasOwn(directories, page.path)) throw new Error('Invalid IPO card path: ' + page.path);
    const key = detail ? page.market + '/' + page.record.id : page.path.slice(5) || 'index';
    const { badge, symbol, title, subtitle, stats, status, source } = detail ? details(page) : directory(page);
    // A single reusable surface avoids allocating a 3 MB drawing buffer per
    // issuer. Finish encoding synchronously before yielding for the file write.
    rect(0, 120, 1200, 280, paper);
    rect(0, 400, 1200, 230, ink);
    rect(60, 155, 190, 56, gold);
    text(badge, 155, 181, 174, 32, 760, ink, 'center');
    text(symbol, 275, 181, 320, 35, 700);
    text(status, 1140, 181, 540, 30, 550, muted, 'right');
    text(title, 60, subtitle ? 272 : 294, 1080, 79, 820);
    text(subtitle, 60, 348, 1080, 32, 500, muted);
    const width = 1120 / stats.length;
    stats.forEach(([label, value], i) => {
      const x = 40 + width * i;
      if (i) rect(x, 438, 2, 99, '#526171');
      text(value, x + 20, label ? 462 : 485, width - 40, 52, 740, gold);
      text(label, x + 20, 520, width - 40, 26, 510, paper);
    });
    rect(60, 557, 1080, 1, '#526171');
    text(source ? '来源  ·  ' + source : 'WiseTicks   /   IPO', 60, 590, 790, 23, 490, '#d0d8df');
    text('www.wise-etf.com/ipo', 1140, 590, 270, 23, 550, paper, 'right');
    await writeFile(path.join(out, key + '.jpg'), canvas.toBuffer('image/jpeg', 76));
    return '/ipo-social/' + key + '.jpg';
  };
}
