// An offering ID is stable across ticker reuse (e.g. the two AACIU issues).
// Keep prices and quantities in the traded security, including non-1:1 ADSs.
const sec = path => 'https://www.sec.gov/Archives/edgar/data/' + path;
const ads = (path, ratio) => ({
  securityType: 'ADS',
  securityNote: '发行价和发行数量按美国存托股（ADS）列示。' + (ratio || ''),
  securitySourceUrl: sec(path),
});
const unit = (path, note) => ({
  securityType: 'SPAC unit',
  securityNote: note || '发行价和发行数量按 SPAC 组合单位列示，拆分后的普通股单独交易。',
  securitySourceUrl: sec(path),
});
const stock = (path, securityType = '普通股') => ({
  securityType,
  securityNote: '本次发行的证券为' + securityType + '，发行价按每股列示。',
  securitySourceUrl: sec(path),
});

const issues = new Map([
  ['1391441-118480:SKHY', ads('2120882/000119312526299963/d32785d424b4.htm', '每 10 份 ADS 对应 1 股普通股。')],
  ['1296149-110137:AERO', ads('1561861/000119312525270444/d11281d424b1.htm', '每份 ADS 对应 10 股普通股。')],
  ['1308720-111481:YB', ads('1995520/000119312525107431/d425047d424b4.htm', '每份 ADS 对应 6 股 A 类普通股。')],
  ['1311277-117171:GMTL', ads('2039972/000110465926032881/tm2532978-20_424b4.htm', '每份 ADS 对应 5 股普通股。')],
  ['1367884-117013:PAYP', ads('2080845/000208084526000001/d941409d424b4.htm', '每份 ADS 对应 1 股普通股，发行数量包含原股东出售的部分。')],
  ['1363982-116724:AGMB', ads('2020932/000110465926011523/tm2415594-17_424b4.htm', '每份 ADS 对应 1 股普通股。')],
  ['1370912-117258:MWC', ads('2083526/000182912626005249/micware_424b4.htm', '每份 ADS 对应 1 股普通股。')],
  ['1317469-112271:LFS', ads('2030277/000182912626003281/leifras_20f.htm', '每份 ADS 对应 1 股普通股。')],
  ['1324913-112960:LAWR', ads('2007599/000164117225020137/form424b4.htm')],
  ['1338224-114249:YMT', ads('1991605/000121390026015044/ea027672201ex99-1_yimutian.htm')],
  ['1328412-113303:POM', ads('1877971/000121390026056781/ea029081701ex99-1.htm')],
  ['sec-0001104659-26-137940:KACQU', unit('2160422/000110465926137940/0001104659-26-137940.txt')],
  ['1353693-115759:AACIU', unit('2092897/000119312526064395/d55550dex991.htm',
    'Armada III 每单位包含 1 股 A 类普通股和半份认股权证。Armada II 曾使用同一交易代码。')],
  ['1330102-113426:AACIU', unit('2044009/000119312525127983/d889454dex991.htm',
    '这是 Armada II 的 SPAC 单位，与后来使用同一代码的 Armada III 分开统计。')],
  ['1382534-117724:EWAVU', unit('2100704/000149315226036082/ex99-2.htm',
    '发行人披露每单位定价 10 美元，包含 1 股普通股和 1 份权利。完成首次业务合并后，每份权利可取得四分之一股普通股。')],
  ['sec-0001493152-26-057152:LIS', stock('1973276/000149315226057152/form424b4.htm')],
  ['377538-118108:SPCX', stock('1181412/000162828026042466/spaceexplorationtechnologi.htm', 'A 类普通股')],
  ['1172229-113504:CRCL', stock('1876042/000119312525135795/d737521d424b4.htm', 'A 类普通股')],
  ['1281196-118306:BSP', stock('2004711/000110465926079884/tm2613674-14_424b4.htm')],
]);

function verifiedUnitSource(row, quote) {
  // The U suffix alone is not evidence. Match the verified -UN quote for
  // this exact offering, including issue date, exchange and first trade.
  if (!quote || !['NYSE', 'New York Stock Exchange', 'NYSE MKT', 'NYSE American'].includes(row.exchange)) return null;
  if (!row.name || !row.id || !(row.price > 0) || row.currency !== 'USD' ||
      !['id', 'symbol', 'name', 'price', 'currency'].every(k => row[k] === quote[k])) return null;
  const symbol = /^([A-Z0-9]+)'?U$/.exec(row.symbol)?.[1];
  const date = quote.listingDate;
  if (!symbol || !date || (row.listingDate && row.listingDate !== date) ||
      (row.legacyDateUnverified && row.expectedDate !== date)) return null;
  const first = quote.milestones?.[1];
  if (first?.date !== date || !(first.close > 0) || first.sourceUrl !== quote.listingSourceUrl) return null;
  const prefix = 'https://query1.finance.yahoo.com/v8/finance/chart/' + symbol + '-UN?';
  return typeof first.sourceUrl === 'string' && first.sourceUrl.startsWith(prefix) ? first.sourceUrl : null;
}

function applyPershingSquare(row) {
  // The calendar assigned PSUS's price and count to PS. Keep the PS prospectus
  // count (before the overallotment option) so the original PS route stays valid.
  for (const key of ['price', 'priceLow', 'priceHigh', 'offerAmount', 'pricingDate',
    'pricingConfirmedByCategory', 'legacyDateUnverified', 'expectedDate', 'expectedDateKind',
    'firstDayGain', 'firstDayClose', 'firstDayAsOf', 'firstDaySourceUrl', 'milestones']) {
    delete row[key];
  }
  Object.assign(row, {
    securityType: '普通股',
    securityNote: 'PSUS 每份发行价为 50 美元。公开发行的初始投资者每认购 5 份 PSUS，另获 1 股 PS，无需额外付款。PS 没有独立发行价，发行数量按招股书列示，未计超额配售。',
    securitySourceUrl: sec('2026053/000114036126018103/ny20040230x30_424b4.htm'),
    sharesOffered: 8_103_392,
    status: 'listed',
    listingDate: '2026-04-29',
    listingSourceUrl: sec('2026053/000119312526257665/ps-20260331.htm'),
  });
}

// Called on the cloned calendar row before adding quotes or translated names.
export function applySecurity(row, quote) {
  if (row.market !== 'us' || (row.currency && row.currency !== 'USD')) return;
  const key = row.id + ':' + row.symbol;
  if (key === '1299328-117295:PS') return applyPershingSquare(row);
  const known = issues.get(key);
  if (known) {
    Object.assign(row, known);
    return;
  }
  if (row.securityType) return;
  const source = verifiedUnitSource(row, quote);
  if (source) {
    row.securityType = 'SPAC unit';
    row.securitySourceUrl = source;
    row.securityNote = '上市行情对应 SPAC 组合单位。价格、数量和涨跌幅均按组合单位列示。';
  }
}

export function issueUnit(row) {
  if (row.market !== 'us') return '股';
  if (row.securityType === 'SPAC unit') return '单位';
  if (row.securityType === 'ADS') return '份 ADS';
  if (row.id === 'sec-0001493152-26-057152' && row.symbol === 'LIS') return '股';
  return /^(?:(?:[A-Z] 类)?普通股|(?:class [a-z] )?(?:common stock|common shares?|ordinary shares?|stock))$/i
    .test(row.securityType || '') ? '股' : '份';
}
