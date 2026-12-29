import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../../api/data/etf-close-history.json' with {type:'json'};
import notices from '../tools/quota-notices.json' with {type:'json'};
import { closingHistory } from '../product/premium-insights.js';
import { closeArchive, rankedHistory } from '../product/close-archive.js';
import { etfHistoryHtml, quotaHistoryHtml } from './product-history.js';
import { limitSeries, seenOn } from '../data/subscription-history.js';
import { verifiedNotice, noticeSummary } from '../tools/quota-trend.js';
import { loadCloseArchive } from '../../scripts/load-daily-snapshot.mjs';

const today='2026-12-29';
const row={full_date:today,market_price:2.1,nav:2,premium:5,source:'eastmoney_nav+sina_close',basis:'same_day_close_vs_same_day_nav'};
test('local ETF sample matches stated dates and rates for 16 codes',()=>{
  assert.equal(Object.keys(data).length,16);
  for(const code of Object.keys(data)){
    const model=closeArchive(code,today);
    assert.equal(model.rows.length,90);
    assert.equal(model.stats[0].count,30);
    assert.equal(model.stats[1].count,90);
    assert.equal(model.stale,true);
  }
  const html=etfHistoryHtml('513300',today);
  assert.match(html,/2026-12-28 · 收盘 2.723 元 · 净值 2.3209 元 · 折溢价率 17.33%/);
  assert.match(html,/均值 16.90% · 第 60 百分位/);
  assert.match(html,/均值 13.18% · 第 86 百分位/);
  assert.match(html,/新浪财经收盘价与天天基金同日/);
  assert.match(html,/<svg/);
});
test('no synthetic series, mixed bases, future dates or invalid values',()=>{
  for(const bad of [{market_price:null},{premium:6},{nav:0},{source:'unverified'},{basis:'iopv'},
    {code:'513500'},{full_date:'2026-12-30'},{full_date:'2026-02-30'},{full_date:'2026-12-26'}]) {
    assert.equal(closeArchive('513300',today,[{...row,...bad}]).latest.date,'2026-12-28');
  }
  const model=closeArchive('513300',today,[row],{source:'cache',status:'fresh'});
  assert.equal(model.rows.length,1);
  assert.equal(model.stats[0].mean,null);
  assert.equal(model.stats[1].percentile,null);
  assert.equal(closeArchive('513300',today,[row],{source:'reference',status:'stale'}).latest.date,'2026-12-28');
  assert.equal(closeArchive('513300',today,[row,{...row,market_price:2.2,premium:10}]).latest.date,'2026-12-28');
});
test('only one read-only archive request and no fallback external requests',async()=>{
  const paths=[];
  const result=await loadCloseArchive({fetchSnapshot:async path=>{paths.push(new URL(path).pathname);return {ok:false};}});
  assert.deepEqual(paths,['/api/etf-close-archive']);
  assert.deepEqual(result,{});
});
const point={date:'2026-12-22',source:'eastmoney_basic',channel:'agency',status:'limited',daily_limit_cny:100};
const pause={...point,date:'2026-12-24',status:'suspended'};
const resume={...point,date:'2026-12-28'};
test('weekdays without records and pauses break a step series, never plotted as zero',()=>{
  const points=[point,pause,resume,{...point,date:today,daily_limit_cny:null}];
  assert.deepEqual(limitSeries(points,today).map(p=>p.chart_value),[100,null,null,null,100,null]);
  for(const bad of [{daily_limit_cny:false},{daily_limit_cny:0},{status:'open'},{source:'other'}]){
    assert.equal(limitSeries([{...point,...bad}],today)[0].chart_value,null);
  }
  assert.equal(limitSeries([point,point],today)[0].chart_value,null);
  assert.deepEqual(limitSeries([{...point,channel:'direct'}],today),[]);
  assert.match(seenOn(points,resume.date),/原档仅到日/);
  assert.match(seenOn([{...resume,first_observed_at:resume.date+'T11:22:33+08:00'}],resume.date),/11:22:33/);
});
test('static quota product includes the issuer, gaps, limits and distinct dates',()=>{
  const product={code:'002891',product_type:'fund'};
  const events=[{date:resume.date,channel:'agency',kind:'resume',status:'limited',from_status:'suspended',daily_limit:'100元',label:'恢复'}];
  const payload={data:{[product.code]:{data:[point,pause,resume],events}}};
  const html=quotaHistoryHtml(product,payload,today,String);
  assert.match(html,/暂停申购 → 限额 100元/);
  assert.match(html,/2026-12-28（原档仅到日）/);
  assert.match(html,/公告日 2026-01-14/);
  assert.match(html,/chinaamc.com/);
  assert.match(html,/<path d="M[0-9 ]+M/);
  assert.doesNotMatch(html,/NaN|undefined/);
  assert.equal(quotaHistoryHtml({...product,code:'000001'},payload,today,String),'');
});
test('notices are unique by code, observation day, and event type',()=>{
  for(const item of notices) {
    const notice=verifiedNotice(item.code,item.observed,item.kind);
    assert.ok(notice,item.code+item.observed);
    assert.match(notice.href,/^https:\/\//);
    assert.ok(notice.channel && notice.issuer && notice.terms);
    const line=noticeSummary(notice,[],item.observed);
    if(item.effective && item.effective!==item.observed) assert.match(line,/与平台记录日不同/);
  }
});
test('published and observed effective dates, channel restrictions and simultaneous disclosures stay distinct',()=>{
  const link=verifiedNotice('001668','2026-12-23','resume');
  assert.match(link.limitUrl,/pdf\.dfcfw\.com/);
  assert.notEqual(link.href,link.limitUrl);
  for(const code of ['017641','019172']) {
    const notice=verifiedNotice(code,'2026-12-18','pause');
    assert.match(notice.terms,/代销限 1 元，直销暂停/);
  }
  for(const code of ['012920','016701','016702','017730','017731']) {
    assert.equal(verifiedNotice(code,'2026-12-25','resume').effective,'2026-12-28');
  }
});
test('a shorter rolling tail needs an exact overlapping end date and matching provider',()=>{
  const base=closeArchive('513300',today);
  const tail=[...base.rows.slice(-19),row];
  const merged=closeArchive('513300',today,tail);
  assert.equal(merged.extended,true);
  assert.equal(merged.rows.length,90);
  assert.equal(merged.rows.at(0).date,base.rows.at(1).date);
  assert.equal(merged.latest.date,today);
  assert.equal(merged.stats[1].count,90);
  const conflict={...row,full_date:tail[0].date};
  for(const invalid of [[row],[...tail.slice(0,-2),row],[conflict,...tail.slice(1)],
    [...tail,conflict],[...tail.slice(0,-1),{...row,source:'eastmoney_nav+eastmoney_close'}],
    [...tail,{...row,code:'513500'}]]) {
    const alternate=closeArchive('513300',today,invalid);
    assert.equal(alternate.extended,undefined);
    assert.equal(alternate.stats[1].mean,null);
  }
});
test('ranking and detail agree even with reference, failure and partial provider history',()=>{
  const base=closeArchive('513300',today);
  for (const payload of [null,{status:'stale',source:'reference',data:[{date:'3/4',premium:12}]},
    {status:'fresh',source:'cache',data:[...base.rows.slice(-19),row]}]) {
    const {rows,meta}=rankedHistory('513300',today,payload);
    const detail=closeArchive('513300',today,payload?.data,payload||{});
    assert.equal(meta.asOf,detail.latest.date);
    assert.deepEqual(closingHistory(rows,meta).stats,detail.stats);
    assert.deepEqual(rows,detail.rows);
  }
});
test('static native disclosures expose all verified dates without placeholder observations',()=>{
  const html=etfHistoryHtml('513300',today);
  assert.match(html,/<details><summary>收盘折溢价逐日明细 · 90 天/);
  assert.equal(html.match(/scope="row"/g).length,90);
  assert.match(html,/<th scope="row">2026-12-28<\/th><td>2.723<\/td><td>2.3209<\/td><td>17.33%<\/td>/);
  const fund=quotaHistoryHtml({code:'002891',product_type:'fund'},{data:{'002891':{data:[point,pause,resume]}}},today,String);
  assert.match(fund,/<details><summary>代销申购逐日明细 · 3 天/);
  assert.match(fund,/暂停申购<\/td><td>—/);
  assert.doesNotMatch(fund,/2026-12-23|<td>0<\/td>|<th scope="row">null/);
});
test('a same-date revision or a missing overlap stays separate in every public view',()=>{
  const base=closeArchive('513300',today);
  const last=base.rows.slice(-20);
  const revision=[{...row,full_date:last[0].date},...last.slice(1)];
  for (const data of [revision,[...last.slice(0,3),...last.slice(4),row]]) {
    const model=closeArchive('513300',today,data);
    assert.equal(model.rows.length,20);
    assert.equal(model.stats[1].mean,null);
    const rank=rankedHistory('513300',today,{data,status:'fresh',source:'cache'});
    assert.deepEqual(rank.rows,model.rows);
    const html=etfHistoryHtml('513300',today,{'513300':data});
    assert.match(html,/20 个同日样本/);
    assert.match(html,/不足 40 个/);
  }
  assert.equal(closeArchive('513300',today,last).rows.length,90);
});
test('an exact sparse subset with the same endpoint does not obscure a full archive',()=>{
  const base=closeArchive('513300',today);
  const subset=base.rows.slice(-20).filter((r,i)=>i!==8);
  const same=closeArchive('513300',today,subset);
  assert.equal(same.rows.length,90);
  assert.equal(same.stats[1].mean,base.stats[1].mean);
  const changed=[{...row,full_date:subset[0].date},...subset.slice(1)];
  for(const data of [changed,[...subset,row],[...subset,{...row,code:'513500'}]]){
    assert.notEqual(closeArchive('513300',today,data).rows.length,90);
  }
});
