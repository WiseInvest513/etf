import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { IPO_SEO_MARKETS, ipoRecordStatus } from '../src/ipo/ipo-seo.js';

import { withSupplements } from '../src/ipo/ipo-research.js';

export async function loadIpoSnapshots(directory) {
  const sides = await Promise.all(['identity','enrichment'].map(async name => {
    try { return JSON.parse(await readFile(path.join(directory,'ipo-data', name + '.json'),'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
  }));
  const entries = await Promise.all(IPO_SEO_MARKETS.map(async market => {
    try {
      const snapshot = JSON.parse(await readFile(path.join(directory, 'ipo-data', `${market}.json`), 'utf8'));
      if (snapshot.market !== market || !Array.isArray(snapshot.records)) throw new Error(`Invalid ${market} IPO snapshot`);
      return [market, withSupplements(snapshot,...sides)];
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return [market, { market, status: 'unavailable', source: null, updatedAt: null, records: [] }];
    }
  }));
  return Object.fromEntries(entries);
}

export function ipoPageLastmod(page, snapshots) {
  if (page.record) return page.record.materialUpdatedAt || page.record.updatedAt || null;
  const markets = IPO_SEO_MARKETS.includes(page.path.slice(5)) ? [page.path.slice(5)] : IPO_SEO_MARKETS;
  const materialDates = markets.flatMap(market => {
    const snapshot = snapshots[market];
    if (page.path === '/ipo/history') return (snapshot?.records || []).filter(record => ipoRecordStatus(market, record) === 'listed').map(record => record.materialUpdatedAt || record.updatedAt);
    return [snapshot?.materialUpdatedAt, snapshot?.contentUpdatedAt, ...(snapshot?.records || []).map(record => record.materialUpdatedAt || record.updatedAt)];
  }).filter(value => typeof value === 'string' && Number.isFinite(Date.parse(value)));
  return materialDates.sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;
}
