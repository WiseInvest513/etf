import assert from 'node:assert/strict';
import test from 'node:test';
import { ipoShareUrl, shareFilename } from './ipo-share-link.js';
import { ipoShareReport, weekDates } from './ipo-share-model.js';

const cn = (n, gain) => ({
  market: 'cn', id: String(n), symbol: String(n).padStart(6, '0'), name: '公司 ' + n,
  listingDate: '2024-03-11', status: 'listed', currency: 'CNY', price: 20, firstDayGain: gain,
  retrievedAt: '2024-03-20T03:00:00Z', source: '测试记录',
});
const us = {
  market: 'us', symbol: 'TESTU', name: 'Test Company', status: 'priced', securityType: 'SPAC unit',
  price: 10, sharesOffered: 11500000, currency: 'USD', filingDate: '2024-03-14',
};
const hk = {
  market: 'hk', symbol: '01234', name: '测试', currency: 'HKD',
  minApplicationShares: 100, priceLow: 25, priceHigh: 32, status: 'subscription',
};

test('share URLs preserve only public view state and never cross origins', () => {
  const url = 'http://127.0.0.1:5555/ipo/history?market=hk&point=3&q=甲乙&loan=9999&token=secret#ipo-history-trend';
  const current = new URL(ipoShareUrl(url));
  assert.equal(current.pathname, '/ipo/history');
  assert.equal(current.hash, '#ipo-history-trend');
  assert.deepEqual(Object.fromEntries(current.searchParams), { market:'hk', point:'3', q:'甲乙' });
  const path = 'https://user:password@example.org/ipo/hk?metric=multiple&lots=100&rankPage=2#ipo-market-lens';
  assert.equal(ipoShareUrl(url, path), 'http://127.0.0.1:5555/ipo/hk?metric=multiple&rankPage=2#ipo-market-lens');
  assert.equal(ipoShareUrl(url, '/account?token=secret'), 'http://127.0.0.1:5555/ipo');
  assert.equal(ipoShareUrl(url, '/ipo?compare=hk%2F01234#token=secret'), 'http://127.0.0.1:5555/ipo?compare=hk%2F01234');
  assert.equal(shareFilename({ kind:'history', q:'secret', market:'hk', month:'2024-03' }), 'WiseTicks-IPO-hk-history-2024-03');
});

test('single-company posters distinguish filing dates, units and minimum principal', () => {
  const poster = ipoShareReport({ kind: 'detail', record: us });
  assert.deepEqual(poster.stats[1], ['估算发行额', 'USD 1.15 亿']);
  assert.deepEqual(poster.sections[0].rows, [['提交招股书', '2024-03-14']]);
  assert.deepEqual(poster.sections[1].rows[0], ['发行数量', '1,150 万 单位']);
  assert.deepEqual(ipoShareReport({ kind: 'detail', record: hk }).stats[1], ['最低申请本金（未含费用）', 'HKD 2,500 – 3,200']);
});

test('weekly calendars follow Monday through Sunday across year and month boundaries', () => {
  assert.deepEqual(weekDates('2025-01-05'), ['2024-12-30','2024-12-31','2025-01-01','2025-01-02','2025-01-03','2025-01-04','2025-01-05']);
  const records = [cn(1, 0), us, { ...us, filingDate:'2024-03-18' }];
  const poster = ipoShareReport({ kind:'calendar', date:'2024-03-17', records });
  assert.deepEqual(poster.stats, [['涉及公司','2 家'], ['收录日程','2 项']]);
  assert.deepEqual(poster.week.map(d => d.count), [1,0,0,1,0,0,0]);
  assert.equal(poster.week.at(-1).selected, true);
  assert.match(poster.notes.join(''), /2024-03-20/);
});

test('ranking preserves absolute ranks, ordering, units and missing values', () => {
  const rows = [{ record:cn(1, null), values:{ ballot:0.01234, multiple:1234, first:null } }];
  const poster = ipoShareReport({
    kind:'ranking', market:'cn', metric:'ballot', label:'中签率', columns:['multiple','first'],
    ascending:true, start:5, rows, total:6,
  });
  assert.match(poster.sections[0].aside, /6–6/);
  assert.match(poster.sections[0].rows[0][0].text, /^06/);
  assert.equal(poster.sections[0].rows[0][1].text, '0.0123%');
  assert.equal(poster.sections[0].rows[0][3], '—');
});

test('monthly posters use only dated first-day results and keep the chosen period in focus', () => {
  const records = [cn(1,0),cn(2,20),cn(3,null),{ ...cn(4,-5), listingDate:'2024-01-01' }];
  const poster = ipoShareReport({ kind:'history', mode:'winRate', month:'2024-03', records });
  assert.deepEqual(poster.stats, [['首日胜率','50.00%'], ['平均涨跌','+10.00%'], ['破发','0 只']]);
  assert.equal(poster.sections[0].chart.focus.date, '2024-03');
  assert.equal(poster.sections[1].rows.length, 2);
  const empty = ipoShareReport({ kind:'history', records:[cn(1, null)] });
  assert.equal(empty.stats[0][1], '—');
});

test('per-issue trend posters clip to the same visible 30-stock window', () => {
  const records = Array.from({ length:65 }, (_,i) => cn(i, i - 35));
  const poster = ipoShareReport({ kind:'history', mode:'gain', point:20, records });
  const { points, focus } = poster.sections[0].chart;
  assert.equal(points[0].index, 5);
  assert.equal(points.at(-1).index, 34);
  assert.equal(focus.record, records[20]);
});

test('comparisons keep original currencies and exclude private calculator and search inputs', () => {
  const records = [us,hk,cn(1,0),cn(2,-1),cn(3,null)];
  const poster = ipoShareReport({ kind:'compare', records, q:'private term', loan:'987654321' });
  assert.equal(poster.sections.length, 6);
  assert.deepEqual(poster.sections[0].rows.map(row => row[1]), ['USD 10','HKD 25 – 32','CNY 20','CNY 20','CNY 20']);
  assert.equal(poster.sections[0].rows[2][3].text, '0.00%');
  assert.equal(poster.sections[0].rows[4][3].text, '—');
  assert.doesNotMatch(JSON.stringify(poster), /987654321|private term/);
});
test('quote attributions come from the displayed prices and milestone dates', () => {
  const record = {
    ...cn(1, 10), firstDaySourceUrl:'https://quotes.sina.cn/data', milestones: {
      5: { date:'2024-03-15', close:24, gain:20, sourceUrl:'https://query1.finance.yahoo.com/chart' },
    },
  };
  const poster = ipoShareReport({ kind:'detail', record });
  assert.match(poster.notes.join(''), /新浪财经、Yahoo Finance/);
  assert.equal(poster.sections.at(-1).rows.at(-1)[1], '2024-03-15');
  const trend = ipoShareReport({ kind:'history', records:[{
    ...record, market:'hk', firstDayAsOf:'2024-03-11', firstDaySourceUrl:'https://web.ifzq.gtimg.cn/stock',
  }] });
  assert.match(trend.notes.join(''), /腾讯财经/);
  assert.doesNotMatch(trend.notes.join(''), /港交所每日行情|Yahoo Finance/);
});
test('Hong Kong comparisons keep offering ranges and common subscription deadlines', () => {
  const dated = { ...hk, sharesOffered:100000, applyEndDate:'2024-03-19' };
  const poster = ipoShareReport({ kind:'compare', records:[dated,{ ...dated, symbol:'02222', price:10 }] });
  assert.deepEqual(poster.stats[1], ['申购截止','2024-03-19']);
  assert.deepEqual(poster.sections[0].rows[0].slice(1), ['HKD 25 – 32', 'HKD 250 万 – 320 万', 'HKD 2,500 – 3,200']);
});
test('US quantities retain confirmed ADS and neutral units on every share format', () => {
  for (const [securityType, unit] of [['ADS','份 ADS'],[undefined,'份']]) {
    const record = { ...us, securityType };
    const quantity = '1,150 万 ' + unit;
    const rank = ipoShareReport({ kind:'ranking', market:'us', metric:'quantity', label:'发行数量',
      columns:['price','size'], rows:[{record,values:{quantity:record.sharesOffered}}], total:1 });
    assert.equal(rank.stats[1][1], quantity);
    assert.equal(ipoShareReport({ kind:'detail', record }).sections[1].rows[0][1], quantity);
    const compare = ipoShareReport({ kind:'compare', records:[record,hk] });
    assert.ok(compare.sections[1].rows.some(row => row[1] === quantity));
  }
});

test('a continuing subscription counts on each visible day and a single-day offer counts once', () => {
  const poster = ipoShareReport({kind:'calendar',date:'2025-01-01',records:[
    { ...cn(1),listingDate:null,applyDate:'2024-12-27',applyEndDate:'2025-01-02' },
    { ...cn(2),listingDate:null,applyDate:'2025-01-01',applyEndDate:'2025-01-01' },
  ]});
  assert.deepEqual(poster.week.map(day=>day.count), [1,1,2,1,0,0,0]);
  assert.deepEqual(poster.stats, [['涉及公司','2 家'],['收录日程','5 项']]);
  assert.deepEqual(poster.sections[2].rows.map(row=>row[1]), ['申购日','申购中']);
  assert.equal(poster.sections[3].rows[0][1], '申购截止');
  assert.equal(ipoShareUrl('https://example.org/ipo/hk/09875#from-compare=all/hk:09875,cn:123'), 'https://example.org/ipo/hk/09875');
});
