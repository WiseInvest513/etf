import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTickerItems, tickerScope } from './market-ticker-model.js';
import { getCryptoAssetPage } from '../crypto/crypto-seo.js';
import { getStockCompanyPage } from '../../stocks-preview/company-seo.js';
const now=Date.parse('2026-12-08T15:00:00Z');
const date='2026-12-08';
const fund={code:'000001',name:'测试基金',daily_board_category:'nasdaq_passive',data_status:'fresh',daily_status:'fresh',subscription_status:'limited',subscription_as_of:date,subscription_status_status:'fresh',daily_limit:'100元',daily_limit_cny:100};
const etf={code:'513100',name:'纳指 ETF',premium:2,premium_status:'fresh',premium_alignment:'expected_lag',premium_quote_as_of:'2026-12-08T15:00:00+08:00',premium_nav_as_of:'2026-12-07'};
const board={funds:{data:[fund]},etfs:{data:[etf]}};
const build=(options={})=>buildTickerItems({scope:'home',board,now,...options});
test('home mixes asset classes, while category scopes stay separate',()=>{
 assert.deepEqual(new Set(build().map(i=>i.group)),new Set(['stocks','crypto','etf','metals','sentiment']));
 assert.ok(build({scope:'stocks'}).every(i=>['stocks','sentiment'].includes(i.group)));
 assert.ok(build({scope:'crypto'}).every(i=>i.group==='crypto'));
 assert.ok(build({scope:'etf'}).every(i=>i.group==='etf'));
 assert.deepEqual(build({scope:'etf',path:'/nasdaq'}).map(i=>i.id),['000001']);
 assert.deepEqual(build({scope:'etf',path:'/etf'}).map(i=>i.id),['513100']);
 assert.equal(tickerScope('/learn/futures','学习'),null);
 assert.equal(tickerScope('/etf/513100','ETF'),null);
});
test('exact asset links use their individual public pages while other coins open the market',()=>{
 const rows=build();
 for(const symbol of ['NVDA','AAPL','MSFT'])assert.equal(rows.find(i=>i.id===symbol).href,getStockCompanyPage(symbol).path);
 for(const symbol of ['BTC','ETH'])assert.equal(rows.find(i=>i.id===symbol).href,getCryptoAssetPage(symbol).path);
 for(const symbol of ['SOL','BNB'])assert.equal(rows.find(i=>i.id===symbol).href,'/crypto?view=market');
});
test('quota preserves dated agency limits; stale, suspended and zero never become unlimited',()=>{
 assert.equal(build().find(i=>i.id==='000001').value,'限购 100元');
 const item=row=>build({board:{funds:{data:[{...fund,...row}]}}}).find(i=>i.id==='000001');
 assert.equal(item({subscription_as_of:'2026-12-01'}).value,'限购待确认');
 assert.equal(item({subscription_status:'suspended',daily_limit:'暂停申购'}).value,'暂停申购');
 assert.notEqual(item({daily_limit_cny:0,daily_limit:'0元'}).value,'不限额');
 assert.equal(item({subscription_status:'open',daily_limit_cny:0,daily_limit:null}).value,'额度待确认');
 assert.equal(item({subscription_status:'open',daily_limit_cny:null,daily_limit:null}).value,'额度未披露');
 assert.equal(item({subscription_status:'open',daily_limit_cny:null,daily_limit:'不限额'}).value,'不限额');
 assert.match(item({subscription_as_of:'2026-12-01'}).detail,/历史快照/);
 assert.equal(build({failed:{board:true}}).find(i=>i.id==='000001').value,'限购待确认');
});
test('premium preserves both dates and labels historical/misaligned values',()=>{
 const historical={...etf,premium_status:'misaligned',premium_alignment:'misaligned'};
 const row=build({board:{etfs:{data:[historical]}}}).find(i=>i.id===etf.code);
 assert.match(row.note,/历史参考/);assert.match(row.note,/12\/08/);assert.match(row.note,/12\/07/);
 assert.match(row.detail,/官方净值溢价/);
 const missing=build({board:{etfs:{data:[{...etf,premium_nav_as_of:null}]}}}).find(i=>i.id===etf.code);
 assert.equal(missing.value,'溢价待确认');
});
test('missing price and date stay unavailable, old VIX remains historical and crypto uses 24h',()=>{
 const rows=build({quotes:{NDX:{price:null,as_of:date},GOLD:{price:3800,as_of:date,status:'available'}},sentiment:{vix:{value:14.84,as_of:'2026-10-09'}},market:{status:'fresh',source:'EquationNews',data:{universe:[{symbol:'BTC',price_usd:46679,change_24h_pct:-1.97,as_of:date}]}}});
 assert.equal(rows.find(i=>i.id==='NDX').value,'—');
 assert.equal(rows.find(i=>i.id==='NDX').change,null);
 assert.match(rows.find(i=>i.id==='GOLD').name,/期货/);assert.match(rows.find(i=>i.id==='GOLD').note,/盎司/);
 assert.match(rows.find(i=>i.id==='VIX').note,/历史快照/);
 assert.equal(rows.find(i=>i.id==='BTC').change,-1.97);assert.match(rows.find(i=>i.id==='BTC').note,/24h/);
 assert.ok(rows.filter(i=>i.group!=='etf').every(i=>!i.kind));
});

test('the ETF ticker prioritizes dated comparable quotes and suppresses misaligned percentages',()=>{
 const bad={...etf,code:'159509',premium:41.09,premium_status:'misaligned',premium_alignment:'misaligned'};
 const previous={...etf,code:'159501',premium:1.23,premium_status:'stale'};
 const rows=build({scope:'etf',path:'/etf',board:{etfs:{data:[bad,previous,etf]}}});
 assert.deepEqual(rows.map(i=>i.id),[etf.code,previous.code,bad.code]);
 assert.match(rows[1].value,/1.23%/);
 assert.equal(rows[2].value,'日期错位');
 assert.doesNotMatch(rows[2].note+rows[2].detail,/41.09/);
});
