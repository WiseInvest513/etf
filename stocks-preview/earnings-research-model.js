import {getEarningsPlaybook} from './earnings-playbook-model.js';

// Reference ETF holdings are a disclosed sample, never the complete index.
export function matchPortfolioEarnings(portfolio, events, days) {
  const holdings = portfolio?.holdings || [];
  const dates = new Set(days);
  const rows = holdings.flatMap(holding => {
    if (!holding.symbol) return [];
    const matches = events.filter(event => event.symbol === holding.symbol && dates.has(event.date));
    const unique = [...new Map(matches.map(event => [`${event.date}:${event.eventType || 'release'}`, event])).values()];
    return unique.length ? [{...holding, events: unique.sort((a,b) => a.date.localeCompare(b.date))}] : [];
  }).sort((a,b) => (b.weight || 0) - (a.weight || 0));
  const valid = rows.filter(row => typeof row.weight === 'number' && Number.isFinite(row.weight));
  return {rows, weight: valid.length === rows.length && rows.length ? valid.reduce((sum,row) => sum + row.weight, 0) : null,
    count: rows.length, coverage: holdings.length};
}

export function etfHoldingsBySymbol(resources) {
  const bySymbol = new Map();
  for (const {data} of Object.values(resources)) {
    if (!data?.ticker || !Array.isArray(data.holdings)) continue;
    const holding = {ticker:data.ticker, asOf:data.as_of, source:data.source, sourceUrl:data.source_url};
    for (const symbol of new Set(data.holdings.map(row=>row.symbol).filter(Boolean))) {
      const matches = bySymbol.get(symbol) || [];
      bySymbol.set(symbol, [...matches, holding]);
    }
  }
  return bySymbol;
}

export function resultOutcome(report) {
  if (!Number.isFinite(report.eps) || !Number.isFinite(report.consensus)) return 'missing';
  return report.eps > report.consensus ? 'beat' : report.eps < report.consensus ? 'miss' : 'inline';
}

export function selectResults(companies, {query='', from=null, to=null, outcome='all', latest=true, sort='date', nameFor=s=>s}={}) {
  const search = query.trim().toLowerCase();
  return companies.flatMap(company => {
    if (!`${company.symbol} ${nameFor(company.symbol)}`.toLowerCase().includes(search)) return [];
    const reports = [...company.reports].sort((a,b) => b.released.localeCompare(a.released));
    return (latest ? reports.slice(0,1) : reports).map(report => ({...report, company, outcome:resultOutcome(report)}));
  }).filter(row => (!from || row.released >= from) && (!to || row.released <= to) && (outcome === 'all' || outcome === row.outcome))
    .sort((a,b) => sort === 'surprise' ?
      (Number.isFinite(b.surprisePct) ? b.surprisePct : -Infinity) - (Number.isFinite(a.surprisePct) ? a.surprisePct : -Infinity) || b.released.localeCompare(a.released) :
      b.released.localeCompare(a.released) || a.company.symbol.localeCompare(b.company.symbol));
}

export const WISE_EARNINGS_READING = [
  {title:'纳指与标普：从入门到长期持有', detail:'先理解指数，再看公司变化如何传导到组合。', url:'https://www.wise-invest.org/articles/series/nasdaq-investing'},
  {title:'QDII 限购和 ETF 溢价怎么看？', detail:'区分企业业绩、基金净值与买入价格。', url:'https://www.wise-invest.org/articles/index/ammF22zK?series=nasdaq-investing'},
  {title:'ETF 产品筛选', detail:'继续比较跟踪标的、费用与交易方式。', url:'https://www.wise-invest.org/articles/index/KGs3Ns3k?series=nasdaq-investing'},
];

export function researchQuestions(symbol, sector) {
  return getEarningsPlaybook(symbol, sector).checkpoints.map(point => [point.title, point.why]);
}
