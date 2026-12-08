import test from 'node:test';
import assert from 'node:assert/strict';
import {etfHoldingsBySymbol,matchPortfolioEarnings,resultOutcome,selectResults} from './earnings-research-model.js';
import {mergeEarningsEvents} from './event-helpers.js';

test('match only disclosed holdings and selected dates; multiple events do not double count weights',()=>{
  const portfolio={holdings:[{symbol:'MU',weight:3.8},{symbol:'AVGO',weight:2.4},{symbol:'AAPL',weight:7}]};
  const events=[{symbol:'MU',date:'2026-12-17',eventType:'release'},{symbol:'MU',date:'2026-12-17',eventType:'call'},
    {symbol:'AVGO',date:'2026-12-09'},{symbol:'UNLISTED',date:'2026-12-17'}];
  const result=matchPortfolioEarnings(portfolio,events,['2026-12-17']);
  assert.equal(result.count,1);assert.equal(result.weight,3.8);assert.equal(result.rows[0].events.length,2);assert.equal(result.coverage,3);
});
test('missing holdings or weight does not imply zero exposure',()=>{
  assert.equal(matchPortfolioEarnings(null,[],[]).weight,null);
  assert.equal(matchPortfolioEarnings({holdings:[{symbol:'MU',weight:null}]},[{symbol:'MU',date:'2026-12-17'}],['2026-12-17']).weight,null);
});
test('ETF labels come only from disclosed symbols and keep each snapshot date and source',()=>{
  const holdings=etfHoldingsBySymbol({
    NDX:{data:{ticker:'QQQ',as_of:'2026-11-23',source:'Invesco',source_url:'invesco',holdings:[{symbol:'MU'},{symbol:'AAPL'},{symbol:'MU'}]}},
    SPX:{data:{ticker:'VOO',as_of:'2026-10-31',source:'Vanguard',source_url:'vanguard',holdings:[{symbol:'AVGO'},{symbol:'AAPL'}]}},
    DJI:{data:null},
  });
  assert.deepEqual(holdings.get('MU'),[{ticker:'QQQ',asOf:'2026-11-23',source:'Invesco',sourceUrl:'invesco'}]);
  assert.deepEqual(holdings.get('AVGO'),[{ticker:'VOO',asOf:'2026-10-31',source:'Vanguard',sourceUrl:'vanguard'}]);
  assert.deepEqual(holdings.get('AAPL').map(item=>item.ticker),['QQQ','VOO']);
  assert.equal(holdings.has('UNLISTED'),false);
});
test('missing estimates and zero EPS are distinct; losses compare numerically',()=>{
  assert.equal(resultOutcome({eps:0,consensus:0}),'inline');
  assert.equal(resultOutcome({eps:-0.1,consensus:-0.2}),'beat');
  assert.equal(resultOutcome({eps:1,consensus:null}),'missing');
});
test('result search, date window, outcome and latest-quarter scope work together',()=>{
  const companies=[{symbol:'MU',reports:[{released:'2026-06-01',eps:1,consensus:2},{released:'2026-09-01',eps:3,consensus:2}]},
    {symbol:'AVGO',reports:[{released:'2026-09-02',eps:2,consensus:2}]}];
  assert.equal(selectResults(companies,{query:'美光',nameFor:s=>s==='MU'?'美光':'博通'})[0].eps,3);
  assert.equal(selectResults(companies,{latest:false,outcome:'miss'}).length,1);
  assert.equal(selectResults(companies,{from:'2026-09-02',to:'2026-12-06'})[0].company.symbol,'AVGO');
  assert.equal(selectResults(companies,{to:'2026-07-01'}).length,0);
});
test('confirmed conference does not change the release confirmation or source',()=>{
  const [release,call]=mergeEarningsEvents([{symbol:'MU',date:'2026-12-17',confirmation:'estimated',url:'calendar',callAt:'2026-12-17T21:30:00Z',callConfirmation:'confirmed',callSource:'company-ir'}]);
  assert.equal(release.confirmation,'estimated');assert.equal(release.url,'calendar');
  assert.equal(call.confirmation,'confirmed');assert.equal(call.url,'company-ir');
});
