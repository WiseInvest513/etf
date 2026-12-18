import { amount, calendarEvents, ipoMarket, localDate, minimumApplicationPrincipal, money, numberValue, offerPrice, percent, recordEvents } from './ipo-model.js';
import { ipoDate, ipoMarketLabel, ipoSourceUrl, ipoStatusLabel } from './ipo-seo.js';
import { historySeries } from './ipo-history-model.js';
import { issuePerformance } from './ipo-treemap-model.js';
import { exchangeGroup } from './ipo-market-model.js';
import { filingReference } from './us-offering-model.js';
import { grossRange } from './ipo-research.js';
import { issueUnit } from './ipo-security.js';

const join = (...parts) => parts.filter(Boolean).join('  ·  ');
const unique = values => [...new Set(values.filter(Boolean))];
const sub = (text, caption) => ({ text, caption });
const change = n => ({ text: percent(n), delta: n });
const rate = n => numberValue(n) === null ? '—' : n.toFixed(2) + '%';
const multiple = n => numberValue(n) === null ? '—' : money(n, '', 2) + ' 倍';
const range = (low, high, display) => display(low) + (low === high ? '' : ' – ' + display(high));
const terms = rows => rows.filter(([, value]) => value && value !== '—');
const MILESTONES = [5, 30, 90];
const TREND_PAGE_SIZE = 30; // Same newest-first windows as the interactive trend.
const modes = { mean: '月均涨幅', winRate: '月度胜率', gain: '逐只新股' };

function company(record, prefix) {
  return sub(record.name, join(prefix, record.symbol, record.board || exchangeGroup(record.exchange)));
}

function sizeOf(record) {
  const gross = grossRange(record);
  if (!gross) return ['发行规模', '—'];
  return [record.offerAmount > 0 ? '发行规模' : '估算发行额',
    record.currency + ' ' + range(...gross, n => amount(n))];
}

function detail({ record: r }) {
  const { market, currency } = r;
  const { first, close, gain, asOf } = issuePerformance(r);
  const [sizeLabel, size] = sizeOf(r);
  const unit = issueUnit(r);
  const minimum = minimumApplicationPrincipal(r);
  const ref = filingReference(r.sourceUrl);
  const status = ipoStatusLabel(market, r);
  const principal = minimum && currency + ' ' + range(minimum.low, minimum.high, n => money(n));
  const secondary = size !== '—' ? [sizeLabel, size]
    : principal ? ['最低申请本金（未含费用）', principal]
    : first !== null ? ['首日涨跌', percent(first)] : ['发行状态', status];
  const events = recordEvents(r).sort((a, b) => a.date.localeCompare(b.date));
  const rows = terms([
    ['发行数量', numberValue(r.sharesOffered) !== null && amount(r.sharesOffered) + ' ' + unit],
    ['证券类型', r.securityType === 'SPAC unit' ? 'SPAC 单位' : r.securityType],
    ['所属行业', r.industry],
    ['申购代码', r.applyCode],
    ['每手股数', r.lotSize && !r.lotSizeBasis?.includes('最低申请') && r.lotSize + ' 股'],
    ['最低申请股数', minimum && minimum.shares + ' 股'],
    ['最低申请本金（未含费用）', size !== '—' && principal],
    [market === 'hk' ? '公开认购倍数' : '网上申购倍数', multiple(r.subscriptionMultiple)],
    ['中签率', numberValue(r.ballotRate) !== null && r.ballotRate.toFixed(4) + '%'],
    ['发行市盈率', multiple(r.issuePE)], ['行业市盈率', multiple(r.industryPE)],
    [market === 'hk' ? '保荐人' : '承销商', r.underwriter],
    ['SEC 申报编号', ref?.accession],
  ]);
  const performance = [];
  if (first !== null) performance.push(['首日', r.listingDate, money(r.firstDayClose, currency), change(first)]);
  for (const day of MILESTONES) {
    const point = r.milestones?.[day];
    if (point) performance.push(['第 ' + day + ' 日', point.date, money(point.close, currency), change(point.gain)]);
  }
  if (asOf && !performance.some(row => row[1] === asOf)) {
    performance.push(['收盘记录', asOf, money(close, currency), change(gain)]);
    performance.sort((a, b) => a[1].localeCompare(b[1]));
  }
  return {
    records: [r], title: r.name, badge: ipoMarketLabel(market) + ' IPO',
    subtitle: join(r.symbol, exchangeGroup(r.exchange), r.board, status),
    stats: [[r.price ? '发行价' : '发行价格区间', offerPrice(r)], secondary],
    sections: [
      events.length && { title: '发行日程', aside: '市场当地日期', rows: events.map(event => [event.label, event.date]) },
      rows.length && { title: '发行条款', rows },
      performance.length && {
        title: '上市后表现', aside: r.listingDate + ' 上市', rows: performance,
        widths: [20, 29, 26, 25], headers: ['交易日', '日期', '收盘价', '较发行价'],
      },
    ],
    notes: [
      r.mainBusiness,
      market === 'us' && '招股书提交日期与挂牌交易日期分开记录。',
      r.securityNote || (unit === '单位' && '发行价按 SPAC 单位列示。'),
      r.legacyDateUnverified && '原定价日程已过，实际定价日待核实。',
    ],
  };
}

export function weekDates(date) {
  const day = new Date(date + 'T00:00:00Z');
  const start = day.getTime() - (day.getUTCDay() + 6) % 7 * 86400000;
  return Array.from({ length: 7 }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10));
}

function calendar({ records, market, date }) {
  const days = weekDates(ipoDate(date) || localDate(market));
  const events = calendarEvents(records.flatMap(recordEvents), days);
  const issuers = unique(events.map(event => event.record));
  const dates = days.map((day, i) => ({
    day, weekday: '周' + '一二三四五六日'[i], events: events.filter(e => e.date === day),
  }));
  const active = dates.filter(d => d.events.length);
  const limit = Math.floor(28 / (active.length || 1));
  return {
    records: issuers, title: (ipoMarketLabel(market) || '跨市场') + ' IPO 周历',
    badge: '新股日程', subtitle: days[0] + '  至  ' + days[6],
    stats: [['涉及公司', issuers.length + ' 家'], ['收录日程', events.length + ' 项']],
    week: dates.map(d => ({ label: d.weekday, day: d.day.slice(5), count: d.events.length, selected: d.day === date })),
    sections: active.map(({day, weekday, events: list}) => ({
      title: day.slice(5) + '  ' + weekday,
      aside: (list.length > limit ? '展示前 ' + limit + ' 项  /  ' : '') + '共 ' + list.length + ' 项',
      widths: [51, 23, 26],
      rows: list.slice(0, limit).map(({record, label}) => [company(record, ipoMarketLabel(record.market)), label, offerPrice(record)]),
    })),
    notes: [
      events.length ? '各项按市场当地日期列示。右栏为已披露的发行价或价格区间，预计日程可能调整。' : '该周暂无已收录日程。',
      active.some(day => day.events.length > limit) && '日程较多的日期仅展示部分记录，完整列表见 IPO 日历。',
    ],
  };
}

const columns = {
  price: '发行价', quantity: '发行数量', size: '发行规模', gain: '较发行价', first: '首日涨跌',
  firstClose: '首日收盘', close: '收盘价', opening: '开盘涨跌', multiple: '申购倍数', ballot: '中签率',
  issuePE: '发行 PE', industryPE: '行业 PE', premium: '估值差',
};

function measure(key, value, record) {
  if (numberValue(value) === null) return '—';
  if (['first', 'opening', 'premium', 'gain'].includes(key)) return change(value);
  if (key === 'ballot') return value.toFixed(4) + '%';
  if (key === 'quantity') return amount(value) + ' ' + issueUnit(record);
  if (key === 'size') return amount(value);
  if (['multiple', 'issuePE', 'industryPE'].includes(key)) return multiple(value);
  return money(value);
}

function ranking({ rows, start = 0, total, market, metric, label, columns: extras, group, ascending, asOf }) {
  const main = market === 'hk' && metric === 'multiple' ? '公开认购倍数' : label;
  const max = Math.max(...rows.map(row => Math.abs(row.values[metric])), 0);
  const records = rows.map(row => row.record);
  const featured = rows[0];
  const leading = featured && measure(metric, featured.values[metric], featured.record);
  return {
    records, title: ipoMarketLabel(market) + '新股' + main + '榜', badge: '市场排行',
    subtitle: join(group || '全部' + (market === 'us' ? '交易所' : '板块'), ascending ? '由低到高' : '由高到低', '货币 ' + ipoMarket(market).currency),
    stats: [['可比样本', total + ' 家'], ['本页首位  ·  ' + (featured?.record.symbol || main), leading?.text || leading || '—']],
    sections: [rows.length && {
      title: '发行对照', aside: '第 ' + (start + 1) + '–' + (start + rows.length) + ' 位',
      headers: ['排名 / 公司', main, ...extras.map(key => columns[key])],
      widths: [39, 23, 19, 19],
      rows: rows.map(({ record, values }, i) => {
        const value = measure(metric, values[metric], record);
        return [
          sub(String(start + i + 1).padStart(2, '0') + '   ' + record.name, join(record.symbol, record.listingDate || record.filingDate)),
          { ...(value?.text ? value : { text: value }), bar: max && Math.abs(values[metric]) / max },
          ...extras.map(key => measure(key, values[key], record)),
        ];
      }),
    }],
    notes: [
      market === 'us' ? '美股未披露发行额时按发行价和数量估算。' : '公司下方为证券代码与已披露的上市日期。',
      records.some(r => r.legacyDateUnverified) && '部分美股的实际定价日期待核实。',
      rows.length ? '条形长度按本页指标绝对值比较。' : '此筛选范围内没有可比数据。',
      market === 'hk' && metric === 'multiple' && '公开认购倍数反映申购数量相对公开发售数量的比例。',
      metric === 'premium' && '估值差按发行市盈率相对行业市盈率计算。',
      asOf && [metric, ...extras].includes('gain') && '收盘行情截至 ' + asOf + '，涨跌按收盘价相对发行价计算。',
    ],
  };
}

function history({ records, market, mode = 'mean', month, point, period }) {
  const { monthly, issues, summary, coverage } = historySeries(records);
  const selected = monthly.find(m => m.date === month);
  const sample = selected || summary;
  const byIssue = mode === 'gain';
  const data = byIssue ? issues : monthly;
  const focus = (!byIssue && selected) || data[point]
    || data.find(p => byIssue ? p.record.market + '/' + p.record.id === point : p.date === point)
    || data.at(-1);
  const page = byIssue && focus ? Math.floor((issues.length - 1 - focus.index) / TREND_PAGE_SIZE) : 0;
  const end = issues.length - page * TREND_PAGE_SIZE;
  const points = byIssue ? issues.slice(Math.max(0, end - TREND_PAGE_SIZE), end) : monthly;
  const caption = focus && (byIssue ? join(focus.date, focus.record.name, focus.record.symbol, percent(focus.gain))
    : join(focus.date, focus.count + ' 只', modes[mode] + ' ' + (mode === 'winRate' ? rate(focus.winRate) : percent(focus.mean))));
  const entries = selected?.entries || [];
  const recent = monthly.slice(-10).reverse();
  const labels = [...coverage].map(([id, n]) => ipoMarketLabel(id) + ' ' + n + ' 只');
  return {
    records: issues.map(p => p.record), title: (ipoMarketLabel(market) || '跨市场') + ' IPO 首日表现',
    subtitle: join(selected?.date, selected ? '当月有效样本 ' + sample.count + ' 只' : '有效样本 ' + sample.count + ' 只', period),
    badge: selected ? '月度回顾' : '打新战绩',
    stats: [['首日胜率', rate(sample.winRate)], ['平均涨跌', percent(sample.mean)], ['破发', sample.losses + ' 只']],
    sections: [
      points.length && {
        title: modes[mode], aside: join(points[0].date, points.at(-1).date),
        chart: { mode, points, focus, caption },
      },
      selected ? {
        title: selected.date + '  首日涨跌', aside: entries.length > 10 ? '前 10 / ' + entries.length + ' 只' : entries.length + ' 只',
        headers: ['公司 / 代码', '上市日', '发行价', '首日涨跌'], widths: [40, 16, 23, 21],
        rows: entries.slice(0, 10).map(({record, gain}) => [
          company(record, ipoMarketLabel(record.market)), record.listingDate.slice(-5), offerPrice(record), change(gain),
        ]),
      } : recent.length && {
        title: '月度统计', aside: monthly.length > 10 ? '最近 10 个有数据的月份' : '按上市月份',
        headers: ['月份', '上涨 / 样本', '破发', '平均涨跌', '胜率'], widths: [21, 21, 13, 23, 22],
        rows: recent.map(m => [m.date, m.wins + ' / ' + m.count, String(m.losses), change(m.mean), { text: rate(m.winRate), bar: m.winRate / 100 }]),
      },
    ],
    notes: [
      selected && monthly.length > 1 && join('区间整体', summary.count + ' 只', '胜率 ' + rate(summary.winRate), '平均涨跌 ' + percent(summary.mean), '破发 ' + summary.losses + ' 只'),
      '趋势样本  ·  ' + (labels.join('、') || '暂无可核实首日涨跌的记录。'),
      '胜率按首日收盘高于发行价的样本占比计算，平盘计入分母，缺少首日数据的记录不计入。',
      mode !== 'gain' && monthly.some((m, i) => i && m.index > monthly[i-1].index + 1) && '折线中断处为缺少首日样本的月份。',
    ],
  };
}

function comparison({ records }) {
  const markets = unique(records.map(r => ipoMarketLabel(r.market)));
  const returns = records.map(r => issuePerformance(r).first);
  const confirmed = returns.filter(n => n !== null).length;
  const deadlines = unique(records.map(r => r.applyEndDate));
  const deadline = !confirmed && deadlines.length === 1 && records.every(r => r.applyEndDate);
  const principal = records.map(minimumApplicationPrincipal);
  const applications = !confirmed && principal.some(Boolean);
  const steps = MILESTONES.filter(n => records.some(r => r.milestones?.[n]));
  return {
    records, title: '新股发行对比', badge: records.length + ' 家公司', subtitle: join(...markets),
    stats: [['可核对发行价', records.filter(r => offerPrice(r) !== '—').length + ' 家'], deadline ? ['申购截止', deadlines[0]] : ['已有首日数据', confirmed + ' 家']],
    sections: [
      {
        title: confirmed ? '价格与首日表现' : '发行条款', aside: applications ? '最低本金未含费用' : '各市场原币',
        headers: ['公司 / 代码', '发行价', '规模或估算额', applications ? '最低本金' : '首日涨跌'],
        widths: applications ? [30, 20, 26, 24] : [34, 22, 26, 18],
        rows: records.map((r, i) => {
          const p = principal[i];
          const minimum = p ? r.currency + ' ' + range(p.low, p.high, n => money(n)) : '—';
          return [company(r, ipoMarketLabel(r.market)), offerPrice(r), sizeOf(r)[1], applications ? minimum : change(returns[i])];
        }),
      },
      steps.length && {
        title: '上市后表现', aside: '交易日收盘较发行价',
        headers: ['证券代码', ...steps.map(n => '第 ' + n + ' 日')],
        widths: [32, ...steps.map(() => 68 / steps.length)],
        rows: records.map(r => [r.symbol, ...steps.map(n => change(r.milestones?.[n]?.gain))]),
      },
      ...records.map((r, i) => {
        const events = recordEvents(r).sort((a,b) => a.date.localeCompare(b.date));
        return {
          title: (i + 1) + '   ' + (r.symbol || r.name), aside: ipoStatusLabel(r.market, r),
          rows: terms([
            ['所属行业', r.industry],
            ...events.map(({label, date}) => [label, date]),
            ['发行数量', r.sharesOffered && amount(r.sharesOffered) + ' ' + issueUnit(r)],
            [r.market === 'hk' ? '公开认购倍数' : '网上申购倍数', multiple(r.subscriptionMultiple)],
            ['网上中签率', numberValue(r.ballotRate) !== null && r.ballotRate.toFixed(4) + '%'],
            ['发行市盈率', multiple(r.issuePE)],
          ]),
        };
      }),
    ],
    notes: [
      records.some(r => sizeOf(r)[0] === '估算发行额') && '未披露发行额时按发行价 × 发行数量估算。',
      markets.length > 1 && '各市场使用原币，金额未换算。',
    ],
  };
}

const reports = { detail, calendar, ranking, history, compare: comparison };

const providers = {
  'web.ifzq.gtimg.cn': '腾讯财经', 'query1.finance.yahoo.com': 'Yahoo Finance',
  'quotes.sina.cn': '新浪财经', 'www.hkex.com.hk': '港交所每日行情',
  'www1.hkexnews.hk': '港交所披露易', 'www2.hkexnews.hk': '港交所披露易', 'www.sec.gov': 'SEC EDGAR',
};

function provider(url) {
  const source = ipoSourceUrl(url);
  if (!source) return '';
  const host = new URL(source).hostname;
  return providers[host] || host;
}

export function ipoShareReport(options) {
  const { records, ...report } = reports[options.kind](options);
  const metrics = [options.metric, ...(options.columns || [])];
  const single = options.kind === 'detail';
  const first = single || ['history', 'compare'].includes(options.kind) || metrics.includes('first');
  const latest = single || metrics.includes('gain');
  const sources = unique(records.flatMap(r => [
    r.source || provider(r.sourceUrl), r.prospectusSourceUrl && r.prospectusSourceUrl !== r.sourceUrl && '原招股章程',
    single && r.mainBusiness && provider(r.profileSourceUrl),
    (single || options.kind === 'compare' || metrics.includes('quantity')) && provider(r.securitySourceUrl),
    provider(r.listingSourceUrl), first && provider(r.firstDaySourceUrl), latest && provider(r.latestPriceSourceUrl),
    ...(single || options.kind === 'compare' ? MILESTONES.map(day => provider(r.milestones?.[day]?.sourceUrl)) : []),
  ]));
  const dates = records.flatMap(r => [r.retrievedAt || r.updatedAt, r.profileUpdatedAt, r.quotesUpdatedAt])
    .map(ipoDate).filter(Boolean).sort();
  return {
    ...report, sections: report.sections.filter(Boolean),
    notes: [
      ...report.notes, sources.length && '来源  ·  ' + sources.join('、'),
      records.some(r => Object.keys(r.retainedFields || {}).length) && '个别字段沿用此前收录资料，详见公司页。',
      dates.length && '资料日期  ·  ' + range(dates[0], dates.at(-1), d => d),
    ].filter(Boolean),
  };
}
