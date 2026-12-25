import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesProductText } from './product-search.js';
import { matchesProduct } from '../tools/quota-history.js';

test('ETF list and tool use the same aliases without changing the selected scope', () => {
  const row = {code:'513300', name:'华夏纳斯达克100ETF(QDII)', tracking_index:'纳斯达克100'};
  for (const q of ['纳指','纳指 100','纳指 ETF','NASDAQ-100','NDX','513300','华夏','纳指100ETF']) {
    assert.ok(matchesProductText(row, q), q);
    assert.ok(matchesProduct(row, 'nasdaq', q), q);
    assert.equal(matchesProduct(row, 'sp500', q), false);
  }
  assert.equal(matchesProductText(row, '标普'), false);
  assert.equal(matchesProductText(row, '999999'), false);
  assert.ok(matchesProductText({tracking_index:'标普500'}, 'S&P 500'));
  assert.equal(matchesProductText({name:'纳斯达克科技ETF'}, '纳指100'), false);
});
