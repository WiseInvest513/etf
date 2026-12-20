// Verification of the actual public files and generated documents. Offline,
// including during postbuild. No refresh requests and no user data.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {firstDayReturn, marketStats} from '../src/ipo/ipo-model.js';
import {ipoDate, ipoSourceUrl} from '../src/ipo/ipo-seo.js';
import {labels, stats} from '../src/hold/holdings-model.js';
import {percent} from '../src/hold/hold-utils.js';
import {formatAsOf} from '../src/seo/daily-snapshot.js';
import {PUBLIC_STOCK_SNAPSHOT_PATHS} from '../src/data/stock-snapshot-seed.js';

function assert(condition, label) {
  if (!condition) throw Error('Market evidence: ' + label);
}
function observation(value, label) {
  assert(formatAsOf(value) && Date.parse(value) <= Date.now() + 60000, label);
}

// Reject broad fallback rewrites and unreviewed changes to the simple single
// wildcard policy. Per-agent checks also run from the joint HTTP review.
export function verifyPublicRules(robots, config, origin, urls) {
  const lines = robots.split(/\r?\n/).map(s=>s.split('#')[0].trim().toLowerCase()).filter(Boolean);
  assert(lines.filter(s=>s.startsWith('user-agent:')).join() === 'user-agent: *', 'review robots groups');
  const allowed = ['allow: /', ...PUBLIC_STOCK_SNAPSHOT_PATHS.map(path => `allow: ${path}$`)].sort();
  assert(lines.filter(s=>s.startsWith('allow:')).sort().join('\n') === allowed.join('\n'), 'review public API robots exceptions');
  for (const rule of ['allow: /', 'disallow: /api/', 'disallow: /admin', 'disallow: /login', 'disallow: /qdii',
    'sitemap: ' + origin + '/sitemap.xml']) assert(lines.includes(rule), rule);
  for (const rule of lines.filter(s=>s.startsWith('disallow:'))) {
    const prefix = rule.split(':')[1].trim();
    assert(!/[*$]/.test(prefix) && !urls.some(url=>new URL(url).pathname.startsWith(prefix)), rule);
  }
  assert(!config.rewrites.some(r=>r.destination === '/index.html' && r.source !== '/'), 'soft 404 fallback');
}

export function verifyIpoSnapshot(snapshot, html) {
  const {market, updatedAt, partialUpdatedAt, attemptedAt, records} = snapshot;
  assert(records.length > 0 && snapshot.status !== 'unavailable',market + ' IPO unavailable');
  for (const [key,value] of Object.entries({updatedAt,partialUpdatedAt,attemptedAt})) {
    if (key !== 'updatedAt' && !value) continue;
    observation(value, market + ' ' + key);
    assert(html.includes(value), market + ' missing ' + key);
  }
  if (partialUpdatedAt) assert(Date.parse(partialUpdatedAt) >= Date.parse(updatedAt), market + ' partial predates full');
  if (attemptedAt) assert(Date.parse(attemptedAt) >= Date.parse(partialUpdatedAt || updatedAt), market + ' attempt predates success');
  const seen = new Set();
  let undated = 0;
  for (const r of records) {
    const label = market + '/' + r.id;
    assert(r.market === market && r.id && !seen.has(r.id),label + ' duplicate or wrong market');
    seen.add(r.id);
    assert(ipoSourceUrl(r.sourceUrl) && r.source && /^[A-Z]{3}$/.test(r.currency),label + ' source/currency');
    if (!r.updatedAt && !r.retrievedAt) undated++;
    for (const key of ['updatedAt','retrievedAt']) if (r[key]) observation(r[key],label+' '+key);
    if (r.status === 'listed') assert(ipoDate(r.listingDate), label + ' listing date');
    if (r.firstDayGain != null) {
      assert(firstDayReturn(r) !== null && (!r.firstDayAsOf || r.firstDayAsOf === r.listingDate), label + ' first day');
      if (r.firstDayClose != null) {
        assert(ipoSourceUrl(r.firstDaySourceUrl) && r.price > 0 && r.firstDayClose > 0 &&
          Math.abs((r.firstDayClose/r.price - 1)*100 - r.firstDayGain) <= .011, label+' first close');
      }
    }
  }
  const {listed,firstDaySamples} = marketStats(records);
  return {market, count:seen.size, listed, firstDaySamples, undated, updatedAt, partialUpdatedAt,
    stale: snapshot.status !== 'ok' || Boolean(partialUpdatedAt) || Date.now() - Date.parse(updatedAt) > 48*3600000};
}

export async function verifyReports(dist) {
  const json = async id=>JSON.parse(await readFile(join(dist,'hold/data',id+'.json'),'utf8'));
  const index = await json('index');
  observation(index.fetchedAt,'hold directory date');
  assert(index.funds.length && index.previousReportDate < index.currentReportDate, 'hold period');
  const filings = new Map();
  let available=0, missing=0, omittedZero=0;
  for (const fund of index.funds) {
    assert(/^[a-z0-9-]+$/.test(fund.id),'fund id');
    const file = await json(fund.id);
    const html = await readFile(join(dist,'hold/institutions',fund.id,'index.html'),'utf8');
    assert(fund.id === file.id, fund.id+' file mismatch');
    const totals = stats(file.current,file.previous);
    const securities = new Map(totals.rows.filter(row=>row.ticker).map(row=>[row.key,row]));
    filings.set(file.id,{...file,securities});
    for (const key of ['count','priorCount','value','priorValue'])
      assert(totals[key] === fund[key],fund.id+' '+key);
    for(const period of ['current','previous']) {
      const report=file[period], date=index[period+'ReportDate'];
      if(!report) { missing++; continue; }
      available++;
      observation(report.filingDate,fund.id+' filing date');
      assert(report.reportDate === date && report.filingDate >= date && report.filingDate <= file.fetchedAt.slice(0,10)
        && report.sources.length && html.includes(date) && html.includes(report.filingDate),fund.id+' dates');
      const visible = fund.reports?.find(item=>item.reportDate===date)?.sources;
      assert(visible?.length===report.sources.length && report.sources.every(({url,form,filed},i)=>
        visible[i].url===url && visible[i].form===form && visible[i].filed===filed),fund.id+' interactive sources '+date);
      for(const source of report.sources) {
        assert(/^https:\/\/www\.sec\.gov\/Archives\//.test(source.url) && html.includes(source.url)
          && source.filed >= date && source.filed <= report.filingDate,fund.id+' SEC citation');
      }
      for (const row of report.holdings) {
        assert(row.cusip && Number.isFinite(row.shares) && row.shares >= 0 &&
          Number.isFinite(row.value) && row.value >= 0, fund.id+' position');
        if (!row.shares) omittedZero++;
      }
    }
  }
  assert(available>0,'no available reports');
  let positions=0, changes=0, exits=0, citations=0, amendments=0;
  for (const {symbol,holders} of index.companies) {
    const html = await readFile(join(dist,'hold/companies',symbol,'index.html'),'utf8');
    const page = JSON.parse(html.match(/<script type="application\/ld\+json" data-wise-hold="true">([^<]+)<\/script>/)?.[1] || 'null');
    assert(page?.['@type']==='WebPage' && page.about?.identifier===symbol && Array.isArray(page.citation ?? []),symbol+' company schema');
    const reports = new Map((page.citation ?? []).map(item=>[item.url,item]));
    const expected = new Set();
    const rows = (html.match(/<tr>[\s\S]*?<\/tr>/g) || []).filter(row=>row.includes('<td>'));
    assert(rows.length===holders.length,symbol+' holder count');
    positions+=rows.length;
    for (const h of holders) {
      const label = symbol+'/'+h.fundId;
      const fund = filings.get(h.fundId);
      const row = rows.find(text=>text.includes('href="/hold/institutions/'+h.fundId+'"') && text.includes(h.cusip));
      assert(fund && row?.includes(labels[h.state]),label+' missing holder or state');
      const security=fund.securities.get(h.key);
      assert(security?.ticker===symbol && ['cusip','state','priorShares','shares','shareChangePct'].every(key=>h[key]===security[key]),
        label+' inconsistent quarterly position');
      const cells=[...row.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(match=>match[1]);
      assert([h.priorShares,h.shares,percent(h.shareChangePct),labels[h.state]].every((value,i)=>cells[i+2]===String(value??'—')),
        label+' visible share comparison');
      if (security.shareChange) changes++;
      if (security.state==='exit') exits++;
      let sourceCount=0;
      for (const [report,date,shares,cell] of [[fund.current,h.reportDate,h.shares,cells[6]],[fund.previous,h.previousReportDate,h.priorShares,cells[7]]]) {
        if (!report) {
          assert(shares===null && h.state==='unknown' && cell.includes('报告缺失'),label+' missing report treated as a position');
          continue;
        }
        assert(report.reportDate===date && cell.includes(date),label+' report date');
        for (const {url,form,filed} of report.sources) {
          sourceCount++;
          assert(cell.includes('href="'+url+'">'+form+' · '+filed+'</a>'),label+' visible filing '+url);
          const item=reports.get(url);
          assert(item?.['@type']==='Report' && item.name===fund.entityName+' '+form+' '+date &&
            item.datePublished===filed && item.temporalCoverage===date,label+' citation '+url);
          if (!expected.has(url) && form==='13F-HR/A') amendments++;
          expected.add(url);
        }
      }
      assert((row.match(/href="https:\/\/www\.sec\.gov\//g)||[]).length===sourceCount,label+' extra filing links');
    }
    assert((page.citation?.length ?? 0)===expected.size,symbol+' extra or duplicate citations');
    citations+=expected.size;
  }
  return {funds:index.funds.length,available,missing,omittedZero,companies:index.companies.length,positions,changes,exits,citations,amendments};
}
