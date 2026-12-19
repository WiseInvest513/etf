import test from "node:test";
import assert from "node:assert/strict";
import {
  PENDING_DAILY,
  datedDailyText,
  formatEtfDaily,
  formatFundDaily,
  snapshotByCode,
} from "./daily-snapshot.js";

test("fund daily values require a dated usable snapshot", () => {
  assert.equal(formatFundDaily({ daily_limit: "1000元", subscription_status: "limited" }).text, PENDING_DAILY);
  assert.equal(formatFundDaily({
    daily_limit: "1000元",
    subscription_status: "limited",
    subscription_snapshot_status: "fresh",
    subscription_as_of: "2026-11-10",
  }).text, "限额申购 · 1000元");
  assert.equal(datedDailyText(formatFundDaily({
    daily_limit: "暂停申购",
    subscription_status: "suspended",
    subscription_snapshot_status: "stale",
    subscription_as_of: "2026-11-09",
  })), "暂停申购（2026-11-09）");
});

test("etf premiums never come from catalog-only rows", () => {
  assert.equal(formatEtfDaily({ premium: 12.5, premium_snapshot_status: "catalog" }).text, PENDING_DAILY);
  assert.deepEqual(formatEtfDaily({
    premium: 12.5,
    premium_snapshot_status: "fresh",
    premium_as_of: "2026-11-10T15:30:00+08:00",
  }), { text: "12.50%", asOf: "2026-11-10", usable: true });
});

test("snapshotByCode indexes funds and etfs without mixing kinds", () => {
  const map = snapshotByCode({
    funds: { data: [{ code: "000001", daily_limit: "100" }] },
    etfs: { data: [{ code: "513100", premium: 1.2 }] },
  });
  assert.equal(map.get("000001").kind, "fund");
  assert.equal(map.get("513100").kind, "etf");
});

import { formatAsOf, publicObservation } from './daily-snapshot.js';
test('daily evidence rejects impossible dates, wrong channels, absent NAV and inconsistent premium',()=>{
  const today='2026-12-18', day='2026-12-17';
  const board={generatedAt:today,expected:{etf_close_date:today,fund_subscription_date:today}};
  const etf={market_price:2,nav:2,premium:0,premium_alignment:'expected_lag',premium_snapshot_status:'fresh',quote_as_of:today,nav_date:day};
  const show=changes=>publicObservation('etf',{...etf,...changes},board,today);
  assert.match(show({}).text,/0.00%.*2026-12-18.*净值 2026-12-17/);
  for(const change of [{nav:null},{premium:4},{nav_date:'2026-02-30'},{quote_as_of:'2099-12-18'},{premium_alignment:'misaligned'}])
    assert.equal(show(change).usable,false);
  assert.equal(formatAsOf('2026-02-31'),null);
  const fund={subscription_as_of:day,subscription_status:'limited',subscription_snapshot_status:'fresh',daily_limit_cny:10};
  assert.match(publicObservation('fund',fund,board,today).text,/10元.*历史快照/);
  assert.equal(publicObservation('fund',{...fund,subscription_channels:{direct:{}}},board,today).usable,false);
  assert.equal(publicObservation('fund',{...fund,subscription_caliber:'direct'},board,today).usable,false);
});
