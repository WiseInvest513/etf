import assert from 'node:assert/strict';
import test from 'node:test';
import { createArrival } from './wise-arrival.js';

function fixture(path,referrer='https://www.wise-invest.org/') {
  const calls=[], saved=new Map();
  const win={
    location:new URL(path,'https://www.wise-etf.com'),
    history:{state:{keep:true},replaceState(state,_,href){
      assert.deepEqual(state,this.state);
      win.location=new URL(href,win.location);
    }},
    document:Object.assign(new EventTarget(),{referrer,hidden:false}),
    sessionStorage:{
      getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)
    },
    a7s:(...args)=>calls.push(args),
  };
  return {win,calls,saved};
}

test('only fixed handoff events, marker consumed without re-encoding the rest',()=>{
  for(const source of ['article','tools','home','questions','other','premium_nav','qqq_buying']){
    const {win,calls,saved}=fixture('/etf?sort=premium&wi_from='+source+'&q=private%20input&direction=desc#chart');
    const a=createArrival(win);
    a.start();a.start();
    assert.equal(win.location.search+win.location.hash,'?sort=premium&q=private%20input&direction=desc#chart');
    for(const step of ['query_success','compare_add','history_view','query_success','513300','/etf','compare_add'])a.record(step);
    assert.deepEqual(calls,['arrival','query_success','compare_add','history_view'].map(s=>['wi_'+source+'_'+s,{}]));
    assert.doesNotMatch([...saved.values()].join(''),/private|direction|513300|chart|etf/);
  }
});

test('invalid, duplicate, unrelated and sensitive landings are never attributed',()=>{
  for(const path of ['/etf','/etf?wi_from=513300','/etf?wi_from=home&wi_from=home',
    '/admin?wi_from=home','/account?wi_from=home','/etf?wi_from=home&access_token=1','/etf?wi_from=home&code=1&state=1']){
    const {win,calls}=fixture(path);
    const a=createArrival(win);a.start();a.record('compare_add');
    assert.deepEqual(calls,[]);
  }
  const {win,calls}=fixture('/etf?wi_from=home','https://wise-invest.org.invalid/');
  createArrival(win).start();
  assert.deepEqual(calls,[]);
});

test('repeat visits and reload do not re-emit a completed step, direct entry ends attribution',()=>{
  const {win,calls}=fixture('/today/etf-premium?wi_from=article','');
  let a=createArrival(win);a.start();a.record('query_success');
  win.location.search='?wi_from=article';
  a=createArrival(win);a.start();a.record('query_success');
  win.performance={getEntriesByType:()=>[{type:'reload'}]};
  a=createArrival(win);a.start();a.record('query_success');
  win.performance=null;
  win.document.referrer='https://www.wise-etf.com/etf';
  a=createArrival(win);a.start();a.record('history_view');
  win.document.referrer='';
  a=createArrival(win);a.start();a.record('compare_add');
  assert.deepEqual(calls.map(c=>c[0]),['wi_article_arrival','wi_article_query_success','wi_article_history_view']);
});

test('hidden arrival waits until visible, failed queue drops attribution, storage optional',()=>{
  const {win,calls}=fixture('/etf?wi_from=home');
  win.document.hidden=true;
  win.sessionStorage=null;
  const a=createArrival(win);
  a.start();a.record('history_view');assert.deepEqual(calls,[]);
  win.document.hidden=false;
  win.document.dispatchEvent(new Event('visibilitychange'));
  a.record('history_view');
  assert.deepEqual(calls.map(c=>c[0]),['wi_home_arrival','wi_home_history_view']);
  win.location.search='?wi_from=article';
  win.a7s=()=>{throw Error('blocked')};
  const b=createArrival(win);b.start();win.a7s=()=>assert.fail('no accepted arrival');
  b.record('query_success');
});

test('a newer source replaces the old one, midnight in Shanghai and 30 minutes expire coverage',()=>{
  for (const [time,delta] of [['2026-12-29T15:59:58Z',3000],['2026-12-29T08:00:00Z',1800000]]){
    let t=Date.parse(time);
    const {win,calls}=fixture('/etf?wi_from=home');
    createArrival(win,()=>t).start();
    win.location.search='?wi_from=questions';
    const a=createArrival(win,()=>t);a.start();a.record('history_view');t+=delta;
    a.record('query_success');
    assert.deepEqual(calls.map(c=>c[0]),['wi_home_arrival','wi_questions_arrival','wi_questions_history_view']);
  }
});

test('restored pages cannot double count another page’s conversion or replace a newer source',()=>{
  const {win,calls}=fixture('/etf?wi_from=home');
  const a=createArrival(win);a.start();
  win.document.referrer=win.location.origin;
  const detail=createArrival(win);detail.start();detail.record('history_view');
  a.record('history_view');
  win.location.search='?wi_from=article';
  win.document.referrer='https://wise-invest.org/';
  const next=createArrival(win);next.start();
  a.record('compare_add');
  next.record('compare_add');
  assert.deepEqual(calls.map(c=>c[0]),['wi_home_arrival','wi_home_history_view','wi_article_arrival','wi_article_compare_add']);
});
