import test from 'node:test';
import assert from 'node:assert/strict';
import { liquidationAmount, priceAlert } from './market-row-model.js';

test('price summaries preserve exchange, pair, observation window, and signed move', () => {
  assert.deepEqual(priceAlert('币安合约监测：SIRENUSDT (SIREN) 在过去 30 秒内上涨 7.6%。', 'pricechange'), { exchange: '币安', pair: 'SIRENUSDT', symbol: 'SIREN', window: '30秒内', change: 7.6 });
  assert.deepEqual(priceAlert('Bybit 合约监测：AEONUSDT 在过去 10 秒内下跌了 6.2%，买价：0.01741，卖价：0.01744，最新价：0.01743。', 'pricechange'), { exchange: 'Bybit', pair: 'AEONUSDT', symbol: 'AEON', window: '10秒内', change: -6.2 });
  assert.equal(priceAlert('币安合约监测：龙虾USDT (龙虾) 在过去 10 秒内上涨 5.4%。', 'pricechange').symbol, '龙虾');
});

test('unrecognized, OI, market-wide and ambiguous alerts keep the original title', () => {
  for (const title of ['全市场急跌：前 50 大合约 5 分钟内从高点回落中位数 1.5%', 'SIREN 价格上涨 7.6%', '币安合约监测：BTCUSDT 在过去 0 秒内上涨 5%。', null]) assert.equal(priceAlert(title, 'pricechange'), null);
  assert.equal(priceAlert('币安合约监测：BTCUSDT 在过去 10 秒内上涨 5%。', 'oi'), null);
});

test('liquidation table consistently uses ten-thousand USD without turning missing or tiny values into zero', () => {
  assert.equal(liquidationAmount(241150000), '24,115');
  assert.equal(liquidationAmount(25890000), '2,589');
  assert.equal(liquidationAmount(12345), '1.23');
  assert.equal(liquidationAmount(1), '<0.01');
  assert.equal(liquidationAmount(0), '0');
  for (const value of [null, undefined, NaN, Infinity, -1]) assert.equal(liquidationAmount(value), '—');
});
