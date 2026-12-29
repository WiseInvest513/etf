import test from "node:test";
import assert from "node:assert/strict";
import { agencyWindow, chartPointsForChannel, emptyHistoryCopy, historyEventsFromPayload, splitHistoryChannels } from "./subscription-history.js";

test("chart points keep stored observation days only", () => {
  const points = chartPointsForChannel([
    { date: "2026-11-10", channel: "agency", status: "limited", daily_limit_cny: 10, daily_limit: "10元" },
    { date: "2026-11-08", channel: "agency", status: "limited", daily_limit_cny: 20 },
    { date: "2026-11-12", channel: "direct", status: "limited", daily_limit_cny: 100 },
  ], "agency");
  assert.deepEqual(points.map((item) => item.date), ["2026-11-10"]);
  assert.equal(points[0].daily_limit_cny, 10);
});

test("does not invent a direct series from agency points", () => {
  const split = splitHistoryChannels({
    data: [{ date: "2026-11-10", channel: "agency", status: "suspended", source: "eastmoney_basic" }],
    channels: { agency: [{ date: "2026-11-10", channel: "agency", status: "suspended", source: "eastmoney_basic" }], direct: [] },
  });
  assert.equal(split.agency.length, 1);
  assert.equal(split.direct.length, 0);
});

test("empty history copy explains that missing days stay empty", () => {
  assert.match(emptyHistoryCopy(), /不会补造/);
  assert.deepEqual(historyEventsFromPayload({ events: [] }), []);
});

const agency = (date, status, amount) => ({
  channel: "agency", source: "eastmoney_basic", date, status, daily_limit_cny: amount,
});

test("30 calendar days, identical observations counted once, weekends separate and no inferred trading", () => {
  const suspended = agency("2026-12-25", "suspended");
  const open = agency("2026-12-28", "open");
  const summary = agencyWindow([
    open, open, suspended, agency("2026-12-26", "open"), agency("2026-11-30", "limited", 10),
    agency("2026-11-27", "open"), agency("2026-12-30", "open"),
    {...agency("2026-12-29", "limited", 10), channel: "direct"},
  ], "2026-12-29");
  assert.match(summary, /北京时间 11\/30–12\/29，周末不计/);
  assert.match(summary, /代销记录 3 天，不限额 1 天、限额 1 天、暂停 1 天/);
  assert.match(summary, /缺记录 19 天/);
  assert.match(summary, /存档截至 2026-12-28/);
  assert.match(summary, /12\/28 观察到恢复/);
  assert.doesNotMatch(summary, /可买|今天|生效/);
});

test("only adjacent observations identify a reopening, including at the rolling boundary", () => {
  const prior = agency("2026-11-27", "suspended");
  const limited = agency("2026-11-30", "limited", 50);
  assert.match(agencyWindow([prior,limited], "2026-12-29"), /11\/30 观察到恢复/);
  const rows = [prior, limited, agency("2026-12-23", "suspended"), agency("2026-12-24", "limited", 10)];
  assert.match(agencyWindow(rows, "2026-12-29"), /12\/24 观察到恢复/);
  assert.doesNotMatch(agencyWindow([prior,agency("2026-12-01", "open")], "2026-12-29"), /恢复/);
  for (const bad of [{status:"open"}, {daily_limit_cny:0}, {daily_limit_cny:80}, {source:"other"}]) {
    const text = agencyWindow([prior,limited,{...limited,...bad},limited], "2026-12-29");
    assert.match(text, /暂无有效代销记录.*缺记录 22 天.*存档截至 2026-11-27/);
    assert.doesNotMatch(text, /恢复/);
  }
  assert.equal(agencyWindow(rows, "2026-02-29"), "");
});


test("compact observations omit zeros and retain both years across January", () => {
  const rows = Array.from({ length: 30 }, (_, i) => agency(
    new Date(Date.parse("2026-11-30") + i * 86400000).toISOString().slice(0, 10), "limited", 1000));
  rows[24] = agency("2026-12-24", "suspended");
  const text = agencyWindow(rows, "2026-12-29");
  assert.equal(text, "近 30 天（北京时间 11/30–12/29，周末不计）代销记录 22 天，限额 21 天、暂停 1 天。12/25 观察到恢复。");
  assert.match(agencyWindow(rows, "2027-01-01"), /2026\/12\/03–2027\/01\/01.*缺记录 3 天.*存档截至 2026-12-29/);
  assert.doesNotMatch(agencyWindow(rows.slice(-2), "2026-12-29"), /暂停|不限额|恢复/);
});
