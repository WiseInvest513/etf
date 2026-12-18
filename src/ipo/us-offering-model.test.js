import test from 'node:test';
import assert from 'node:assert/strict';
import { allocationCost, filingReference, offeringCohort, usdTerms, usScopes } from './us-offering-model.js';

const now = new Date('2026-12-18T12:00:00Z');
const offer = {
  id: 'sec-0001493152-26-057152', market: 'us', symbol: 'LIS', name: 'LIS Technologies Inc',
  source: 'SEC EDGAR', sourceUrl: 'https://www.sec.gov/Archives/edgar/data/1973276/0001493152-26-057152.txt',
  status: 'priced', currency: 'USD', exchange: 'Nasdaq Capital Market',
  price: 6, sharesOffered: 3_100_000, prospectusDate: '2026-12-15', filingDate: '2026-12-17',
};

test('SEC archive directory supplies the CIK, not the accession prefix', () => {
  assert.deepEqual(filingReference(offer.sourceUrl), {cik: '1973276', accession: '0001493152-26-057152'});
  assert.equal(filingReference(offer.sourceUrl.replace('www.sec.gov', 'www.sec.gov.example.com')), null);
  assert.equal(filingReference('javascript:void(0)'), null);
  assert.equal(filingReference(null), null);
});

test('gross amount is distinct from allocation cost and explicit offering data wins', () => {
  const terms = usdTerms(offer);
  assert.deepEqual(terms.gross, [18_600_000, 18_600_000]);
  assert.deepEqual(allocationCost(terms, '100'), [600, 600]);
  assert.deepEqual(usdTerms({...offer, offerAmount: 20_000_000}).gross, [20_000_000, 20_000_000]);
  assert.equal(usdTerms({...offer, currency: 'HKD'}), null);
  assert.equal(usdTerms({...offer, securityType: 'SPAC unit'}).unit, '单位');
  for (const input of ['0', '-1', '1.5', '1e2', '3100001', '', ' ']) assert.equal(allocationCost(terms, input), null);
});

test('ranges remain ranges and missing terms cannot generate costs or point estimates', () => {
  const indicative = {...offer, price: null, priceLow: 5, priceHigh: 7};
  assert.deepEqual(allocationCost(usdTerms(indicative), '10'), [50, 70]);
  assert.equal(offeringCohort(indicative, [], usScopes(indicative)[0], now), null);
  assert.equal(usdTerms({...indicative, priceLow: 8}).gross, null);
  assert.equal(usdTerms({...indicative, sharesOffered: 0}).gross, null);
  assert.equal(allocationCost(usdTerms({...indicative, priceHigh: null}), '10'), null);
});

test('cohort counts only distinct USD offerings in the same stage with usable details', () => {
  const other = {...offer, id: 'B', symbol: 'B', exchange: 'NASDAQ Capital', price: 10, sharesOffered: 1_000_000};
  const rows = [
    offer, other, other, {...other, id: 'C', exchange: 'NASDAQ Global'},
    {...other, id: 'D', exchange: 'NYSE'}, {...other, id: 'E', currency: 'CNY'},
    {...other, id: 'F', status: 'unconfirmed'}, {...other, id: 'G', sharesOffered: null},
    {...other, id: 'H', status: 'listed', listingDate: '2026-12-01'},
    {...other, id: 'I', sourceUrl: null}, {...other, id: 'J', market: 'hk'},
  ];
  const [board, exchange, all] = usScopes(offer);
  const c = offeringCohort(offer, rows, board, now);
  assert.equal(c.median, 14_300_000);
  assert.equal(c.total, 2);
  assert.equal(c.bands[1].count, 2);
  assert.equal(c.peers[0].href, '/ipo/us/B');
  assert.equal(offeringCohort(offer, rows, exchange, now).total, 3);
  assert.equal(offeringCohort(offer, rows, all, now).total, 4);
  const listed = {...offer, status: 'listed', listingDate: '2026-12-12'};
  assert.equal(offeringCohort(listed, rows, all, now).total, 2);
  assert.equal(offeringCohort({...listed, listingDate: '2027-01-10'}, rows, all, now), null);
});
