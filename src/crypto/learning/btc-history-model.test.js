import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BTC_CASES, caseSeries, historicalSeries, lessonCase } from './btc-history-model.js';

const history=JSON.parse(readFileSync(new URL('../../../catalog/futures-btc-history.v1.json',import.meta.url)));
const series=historicalSeries(history.candles);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.0001,`${actual} ≠ ${expected}`);

test('archived perpetual candles are continuous UTC days with valid OHLCV and archive provenance',()=>{
  assert.equal(history.symbol,'BTCUSDT');assert.equal(history.interval,'1d');assert.equal(history.candles.length,336);
  assert.equal(history.candles[0].date,'2023-10-01');assert.equal(history.candles.at(-1).date,'2024-08-31');
  assert.equal(history.archives.length,11);
  for(const archive of history.archives){assert.match(archive.sha256,/^[a-f0-9]{64}$/);assert.ok(archive.url.includes('/futures/um/monthly/klines/'));}
  history.candles.forEach((row,index)=>{
    assert.ok([row.open,row.high,row.low,row.close,row.volume].every(Number.isFinite));
    assert.ok(row.high>=Math.max(row.open,row.close)&&row.low<=Math.min(row.open,row.close)&&row.low>0&&row.volume>0);
    if(index)assert.equal(Date.parse(row.date)-Date.parse(history.candles[index-1].date),86400000);
  });
});

test('EMA10/20 crosses occur on the dated real candles, including the August whipsaw',()=>{
  const crosses=series.filter(row=>row.cross&&row.date>='2024-08-01').map(row=>[row.date,row.cross]);
  assert.deepEqual(crosses,[['2024-08-03','death'],['2024-08-23','golden'],['2024-08-29','death']]);
  assert.equal(series.find(row=>row.date==='2024-02-01').cross,'golden');
  assert.equal(series.find(row=>row.date==='2024-04-13').cross,'death');
  const rebound=series.find(row=>row.date==='2024-08-08');
  assert.ok(rebound.change>11&&rebound.ema10<rebound.ema20);
});

test('known historical candle, EMA and population Bollinger values match independently checked fixtures',()=>{
  const row=series.find(row=>row.date==='2024-08-05');
  assert.deepEqual([row.open,row.high,row.low,row.close,row.volume],[58144.5,58286.9,48888,54003.1,1281982.025]);
  close(row.ema10,61549.7894);close(row.ema20,62908.4747);
  close(row.bb.middle,64777.21);close(row.bb.upper,71935.0413);close(row.bb.lower,57619.3787);
});

test('truncating future prices cannot change historical indicators or crosses',()=>{
  for(const date of ['2024-02-01','2024-04-13','2024-08-23']){
    const candles=history.candles.filter(row=>row.date<=date);
    assert.deepEqual(historicalSeries(candles),series.slice(0,candles.length));
  }
});

test('every case/event resolves to real data and replay excludes all future candles',()=>{
  for(const study of BTC_CASES){
    const full=caseSeries(series,study);
    assert.equal(full[0].date,study.start);assert.equal(full.at(-1).date,study.end);
    for(const event of study.events)assert.ok(full.some(row=>row.date===event.date));
    const replay=caseSeries(series,study,study.focus);
    assert.equal(replay.at(-1).date,study.focus);assert.ok(replay.every(row=>row.date<=study.focus));
    // Warm-up must not restart at a clipped window boundary.
    assert.ok(replay[0].ema20!==null&&replay[0].bb!==null);
  }
  for(let order=12;order<=26;order++){const focus=lessonCase(order);assert.ok(focus.prompt);assert.ok(caseSeries(series,focus.study).some(row=>row.date===focus.date));}
});
