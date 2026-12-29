import test from 'node:test';
import assert from 'node:assert/strict';
import { trackQueryResult, trackQueryAction, trackToolOpen, trackReading } from './tool-events.js';

test('tool analytics restricts open, mode and export actions and fixed categories', t => {
  const calls = [];
  globalThis.window = { a7s: (...args) => calls.push(args) };
  t.after(() => { delete globalThis.window; });

  trackToolOpen('availability', false);
  trackQueryAction('change', 'premium');
  trackQueryAction('download', 'quota');
  trackToolOpen('compare', true);
  trackToolOpen('entry', true);
  trackToolOpen('paths', false);
  trackToolOpen('pageview', true);
  trackQueryAction('download', 'unexpected');
  assert.deepEqual(calls, [
    ['query_opened', { source: 'directory' }],
    ['query_mode_changed', { mode: 'premium' }],
    ['query_csv_requested', { mode: 'quota' }],
    ['comparison_opened', { source: 'workspace' }],
    ['cost_opened', { source: 'workspace' }],
  ]);
});

test('a missing or throwing tracker cannot interrupt tool actions', t => {
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  assert.doesNotThrow(() => trackToolOpen('entry', false));
  window.a7s = () => { throw new Error('blocked'); };
  assert.doesNotThrow(() => trackQueryAction('download', 'premium'));
});

test('successful queries send only fixed source, mode and action values', t => {
  const calls = [];
  globalThis.window = { a7s: (...args) => calls.push(args) };
  t.after(() => { delete globalThis.window; });
  trackQueryResult('tools', 'quota', 'search');
  trackQueryResult('etf', 'premium', 'filter');
  trackQueryResult('etf', 'quota', 'search');
  trackQueryResult('tools', 'premium', '513300');
  trackQueryResult('tools', 'bad', 'filter');
  trackQueryResult('/etf', 'premium', 'filter');
  assert.deepEqual(calls, [
    ['query_success', {source:'tools', mode:'quota', action:'search'}],
    ['query_success', {source:'etf', mode:'premium', action:'filter'}],
  ]);
});

test('reading events count only explicit actions, once per mounted route without user properties', t => {
  const calls=[];
  globalThis.window={a7s:(...args)=>calls.push(args)};
  t.after(()=>{delete globalThis.window});
  const visit={pathname:'/etf/513300',visit:4};
  const click={isTrusted:true,type:'click',button:0,target:{value:'123.45',href:'https://example.org'}};
  const change={...click,type:'change'};
  const middle={...click,type:'auxclick',button:1};
  for(const event of [null,{...click,isTrusted:false},{...click,defaultPrevented:true},{...click,button:2},
    {...click,type:'pointermove'},{...click,type:'wheel'},{...click,type:'toggle'},{...click,type:'keydown'},
    {...click,target:{ownerDocument:{hidden:true}}},middle,change]){
    trackReading(visit,event,'etf_detail');
  }
  for(const name of ['etf_compare_add','query_success','etf_history_view','etf_rank_detail','513300',click.target.href]){
    trackReading(visit,click,name);
  }
  assert.equal(calls.length,0);
  const names=['macro_basis','macro_range','macro_table','qdii_filter','qdii_detail','qdii_notice','etf_detail','etf_compare_view'];
  for(const name of names){
    const nativeEvent=name==='qdii_filter'?change:name==='qdii_notice'?middle:click;
    trackReading(visit,{nativeEvent},name);
    trackReading(visit,click,name);
  }
  assert.deepEqual(calls,names.map(name=>[name,{}]));
  trackReading({visit:5},click,'etf_detail');
  assert.equal(calls.length,names.length+1);
  window.a7s=()=>{throw Error('blocked')};
  assert.doesNotThrow(()=>trackReading({visit:6},click,'qdii_notice'));
});
