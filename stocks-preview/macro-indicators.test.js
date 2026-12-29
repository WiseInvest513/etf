import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {platformFallback} from '../src/seo/platform-prerender.js';
import {MACRO_SEO} from '../src/seo/seo-content.js';
import {buildSitemapXml} from '../scripts/generate_sitemap.mjs';
import {canonicalStockHref,stockRoute} from './stock-routing.js';
import {MACRO_PAGES,macroPageFromPath} from './macro-pages.js';
import {buildIndicator} from './macro-indicators.js';
import {calendarReading,savedForecasts} from './macro-expectations.js';

const now = new Date('2026-12-29T14:00:00Z');
const page = slug => macroPageFromPath('/stocks/macro/'+slug);

test('all macro detail routes are explicit, indexable, unique and reachable from the calendar',()=>{
  const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  const hub=platformFallback({page:MACRO_SEO,navHtml:'',assets:{},now});
  const {xml:sitemap}=buildSitemapXml({catalog:{products:[]}});
  assert.equal(new Set(MACRO_PAGES.map(p=>p.title)).size,7);
  for(const p of MACRO_PAGES){
    assert.equal(stockRoute(p.path,'?view=news').view,'macro');
    assert.equal(stockRoute(p.path).indicator.slug,p.slug);
    assert.equal(canonicalStockHref(p.path,'?view=news&src=guide'),p.path+'?src=guide');
    assert.ok(config.rewrites.some(r=>r.source===p.path&&r.destination===p.path+'/index.html'));
    assert.ok(sitemap.includes(p.path+'</loc>'));
    assert.ok(hub.includes('href="'+p.path+'"'));
    const html=platformFallback({page:p,navHtml:'',assets:{},now});
    assert.ok(html.includes('<h1>'+p.heading+'</h1>'));
    assert.ok(html.includes('href="'+p.source+'"'));
    assert.match(html,/<th scope="row">/);
    assert.doesNotMatch(html,/undefined|NaN/);
  }
  assert.equal(macroPageFromPath('/stocks/macro/unknown'),undefined);
  assert.equal(canonicalStockHref('/stocks','?view=macro','#pce'),'/stocks/macro#pce');
});

test('official effective dates and calendar date ranges never become projected decisions',()=>{
  const fed=buildIndicator(page('fed-rate'),null,now);
  assert.deepEqual(fed.rows.at(-1),{period:'2026-12-10',headline:4,upper:4.25,bps:25,checkedOn:'2026-12-28'});
  assert.match(fed.nextLabel,/2027-01-26 至 2027-01-27 美东 · 时刻待定/);
  assert.equal(buildIndicator(page('fed-rate'),null,Date.parse('2027-02-01')).next,null);
  assert.equal(buildIndicator(page('fed-rate'),null,Date.parse('2026-01-01')).rows.length,0);
});

test('no interpolation or mixing of seasonal basis, release period and unit',()=>{
  const cpi=buildIndicator(page('cpi'),null,now);
  const gap=cpi.rows.find(r=>r.period==='2026-10-01');
  assert.equal(gap.headline,undefined);
  assert.ok(Number.isFinite(gap.monthly));
  assert.equal(cpi.next.at,'2027-01-13T13:30:00Z');
  const jobs=buildIndicator(page('nonfarm-payrolls'),null,now);
  const unrate=buildIndicator(page('unemployment-rate'),null,now);
  assert.equal(jobs.rows.at(-1).headline,-.6);
  assert.equal(unrate.rows.at(-1).headline,4);
  assert.equal(jobs.unit,'万人');
  assert.equal(unrate.unit,'%');
  const invalid={id:'UNRATE',frequency:'Monthly',vintage:'latest_revised',unit:'万人',method:'level',period:'2026-10-01',value:45,fetched_at:'2026-11-01'};
  assert.equal(buildIndicator(page('unemployment-rate'),{metrics:{jobs:{readings:[invalid]}}},now).rows.length,0);
});

test('detail pages expose a full dated FRED vintage without changing the 13-month calendar',()=>{
  for(const slug of ['pce','cpi','ppi','nonfarm-payrolls','unemployment-rate','gdp']){
    const model=buildIndicator(page(slug),null,now);
    const quarter=slug==='gdp';
    assert.equal(model.rows.length,quarter?15:35);
    assert.equal(model.rows[0].period,quarter?'2023-01-01':'2024-01-01');
    assert.equal(model.rows.at(-1).period,quarter?'2026-07-01':'2026-11-01');
    assert.equal(model.checkedAt,'2026-12-29T12:03:00Z');
    assert.equal(model.archive,true);
    const html=platformFallback({page:page(slug),navHtml:'',assets:{},now});
    assert.equal((html.match(/<th scope="row">/g)||[]).length,model.rows.length*model.modes.length);
  }
  assert.equal(buildIndicator(page('pce'),null,now,'Asia/Shanghai',false).rows.length,13);
  assert.equal(buildIndicator(page('pce'),null,Date.parse('2026-12-29T12:02Z')).rows.length,13);
  const cpi=buildIndicator(page('cpi'),null,now).rows;
  const gap=cpi.find(r=>r.period==='2025-10-01');
  assert.deepEqual(gap,{period:'2025-10-01'});
  const november=cpi.find(r=>r.period==='2025-11-01');
  assert.equal(november.monthly,undefined);
  assert.equal(november.coreMonthly,undefined);
  assert.equal(november.headline,2.7351);
  assert.equal(cpi.find(r=>r.period==='2026-10-01').core,undefined);
  assert.deepEqual(buildIndicator(page('unemployment-rate'),null,now).rows.find(r=>r.period===gap.period),gap);
  const ppi=buildIndicator(page('ppi'),null,now);
  assert.deepEqual(ppi.modes.map(m=>m.name),['环比','同比']);
  assert.equal(ppi.rows.at(-1).headline,5.7443);
  assert.match(ppi.note,/季调指数 PPIFIS/);
});

test('a revision, missing month, different basis or new period retains the API vintage',()=>{
  const reference=JSON.parse(readFileSync(new URL('./macro-reference.json',import.meta.url),'utf8'));
  for(const [slug,metric] of [['nonfarm-payrolls','jobs'],['cpi','cpi'],['ppi','ppi'],['gdp','gdp']]){
    const build=data=>buildIndicator(page(slug),data,now);
    assert.equal(build(reference).archive,true);
    for(const edit of [
      r=>{r.history[0].value+=.0001},
      r=>{r.history.splice(3,1)},
      r=>{r.seasonal='不同口径'},
      r=>{r.fetched_at='2026-12-30T12:04Z'},
      r=>{r.period='2026-12-01'},
    ]){
      const data=structuredClone(reference);
      edit(data.metrics[metric].readings[0]);
      const model=build(data);
      assert.equal(model.archive,false);
      assert.ok(model.rows.length<35);
      if(slug==='ppi')assert.deepEqual(model.modes.map(m=>m.name),model.rows.length?['环比']:[]);
    }
  }
});

test('a timestamp-only refresh preserves the dated vintage for both generations of the API',()=>{
  const reference=JSON.parse(readFileSync(new URL('./macro-reference.json',import.meta.url),'utf8'));
  const saved=JSON.parse(readFileSync(new URL('./macro-history-reference.json',import.meta.url),'utf8'));
  const stamp='2026-12-29T12:20:00Z';
  for(const {readings} of Object.values(reference.metrics))for(const r of readings)r.fetched_at=stamp;
  const pce=[['PCEPI','headline'],['PCEPILFE','core'],['PCEPI_MOM','monthly'],['PCEPILFE_MOM','coreMonthly']]
    .map(([id,key])=>{
      const history=saved.pce.slice(-13).map(p=>({period:p.period,value:p[key]}));
      return {id,frequency:'Monthly',method:id.endsWith('MOM')?'mom':'yoy',seasonal:'季调',unit:'%',
        vintage:'latest_revised',fetched_at:stamp,history,...history.at(-1)};
    });
  for(const readings of [pce.slice(0,2),pce]){
    reference.metrics.pce={readings};
    for(const slug of ['pce','cpi','ppi','nonfarm-payrolls','unemployment-rate','gdp']){
      const model=buildIndicator(page(slug),reference,now);
      assert.deepEqual(model.rows,saved[slug]);
      assert.equal(model.matchedAt,stamp);
      assert.equal(model.checkedAt,saved.checkedAt);
      assert.equal(model.archive,true);
    }
    assert.equal(buildIndicator(page('pce'),reference,now,'Asia/Shanghai',false).rows.length,13);
  }
  pce[3].history[5].value+=.0001;
  const revised=buildIndicator(page('pce'),reference,now);
  assert.equal(revised.archive,false);
  assert.equal(revised.rows[5].coreMonthly,pce[3].history[5].value);
});

test('the rolling API window wins on revisions, preserves holes and replaces old months at rollover',()=>{
  const reference=JSON.parse(readFileSync(new URL('./macro-reference.json',import.meta.url),'utf8'));
  const saved=JSON.parse(readFileSync(new URL('./macro-history-reference.json',import.meta.url),'utf8'));
  const r=reference.metrics.jobs.readings.find(item=>item.id==='UNRATE');
  const build=()=>buildIndicator(page('unemployment-rate'),reference,Date.parse('2027-01-10'));
  r.detail_history=saved['unemployment-rate'].map(({period,headline})=>({period,value:headline??null}));
  r.fetched_at='2026-12-29T12:20:00Z';
  r.detail_history[1].value=5.9;
  assert.equal(build().archive,false);
  assert.equal(build().rows[1].headline,5.9);
  assert.deepEqual(build().rows[21],{period:'2025-10-01'});
  r.period=r.latest_observation_period='2026-12-01';
  r.fetched_at='2027-01-08T14:00:00Z';
  r.value=4.4;
  r.detail_history.push({period:r.period,value:r.value});
  r.history=r.detail_history.slice(-13);
  assert.equal(build().rows.length,36);
  assert.equal(build().checkedAt,r.fetched_at);
  assert.equal(build().rows.at(-1).headline,4.4);
  r.history=structuredClone(r.history);
  r.history[2].value=3.2;
  assert.equal(build().rows.length,13);
  assert.equal(build().rows[2].headline,3.2);
});

test('a missing current base keeps the most recent month blank even if the last calculable value is present',()=>{
  const reference=JSON.parse(readFileSync(new URL('./macro-reference.json',import.meta.url),'utf8'));
  const r=reference.metrics.ppi.readings[0];
  r.detail_history=[...r.history,{period:'2026-12-01',value:null}];
  r.latest_transform_missing=true;
  r.latest_observation_period='2026-12-01';
  r.fetched_at='2027-01-19T12:00:00Z';
  const model=buildIndicator(page('ppi'),reference,Date.parse('2027-01-20'));
  assert.equal(model.archive,false);
  assert.deepEqual(model.rows.at(-1),{period:'2026-12-01'});
});

const forecast={
  metric:'gdp',name:'GDP',country:'US',date:'2026-12-23',source:'Nasdaq 经济日历',basis_status:'identified',
  basis:'季调 · 年化环比',referencePeriod:'3rd Quarter 2026',at:'2026-12-23T13:30:00Z',
  fetched_at:'2026-12-17T12:15:45Z',consensus_timing:'pre_release',consensus:{value:4.3,unit:'%'},actual:null,
};

test('only dated, same-basis forecasts can be presented as expectations',()=>{
  assert.equal(savedForecasts(forecast,now).length,1);
  for(const change of [{consensus_timing:'post_release'},{at:null},{fetched_at:forecast.at},
    {basis_status:'ambiguous'},{consensus:{value:43,unit:'K'}},{actual:{value:4.3,unit:'%'}}]){
    const invalid={...forecast,...change};
    assert.deepEqual(savedForecasts(invalid,now),[]);
    assert.equal(calendarReading(invalid,now).consensus,null);
  }
  const archive=savedForecasts(forecast,now);
  assert.equal(savedForecasts({...forecast,pre_release_history:archive,referencePeriod:'new edition'},now).length,0);
  assert.equal(savedForecasts({...forecast,pre_release_history:archive,at:'2026-12-24T13:30:00Z'},now).length,0);
  const data={releases:[forecast]};
  assert.equal(buildIndicator(page('gdp'),data,now).forecast,null);
  const events=[{metric:'gdp',at:forecast.at,source:'BEA',confirmation:'confirmed',title:'GDP · 第三次估计',referencePeriod:forecast.referencePeriod}];
  const accepted=buildIndicator(page('gdp'),{...data,events},now);
  assert.equal(accepted.forecast.edition,'GDP · 第三次估计');
  assert.equal(accepted.forecast.actual,null);
});
