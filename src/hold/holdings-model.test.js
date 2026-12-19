import test from "node:test";
import assert from "node:assert/strict";
import * as core from "./holdings-model.js";
const h = (cusip, shares, value, option = "") => ({
  key: `${cusip}|${option || "NONE"}|SH`,
  cusip,
  name: cusip,
  shares,
  value,
  option,
  shareType: "SH",
});
const s = (holdings, confidential = false) => ({ holdings, confidential });
test('conflicting legacy CUSIPs retain filing issuer names and never acquire the wrong ticker',()=>{
  for(const [cusip,name] of [['G0176J109','ALLEGION PLC'],['G65163100','JOBY AVIATION INC'],['57667L107','MATCH GROUP INC NEW'],['G6683N103','NU HLDGS LTD']]){
    const row=core.decorate({...h(cusip,10,100),name});
    assert.equal(row.ticker,null);assert.equal(row.displayName,name);assert.equal(row.displaySymbol,cusip);
  }
});
test('corrected CUSIPs map the matching issuer and reject mismatched issuer names',()=>{
  for(const [cusip,name,ticker] of [['H1467J104','CHUBB LIMITED','CB'],['595017104','MICROCHIP TECHNOLOGY INC.','MCHP'],['N97284108','NEBIUS GROUP N.V.','NBIS'],['G66721104','NORWEGIAN CRUISE LINE HLDGS','NCLH']]){
    assert.equal(core.decorate({...h(cusip,10,100),name}).ticker,ticker);
    assert.equal(core.decorate({...h(cusip,10,100),name:'UNRELATED COMPANY'}).ticker,null);
  }
  assert.equal(core.decorate({...h('67066G104',10,100),name:'APPLE INC'}).ticker,null);
});
test("verified ticker aliases retain the filing security key and CUSIP", () => {
  for (const [cusip, ticker] of [["512807306", "LRCX"], ["632307104", "NTRA"]]) {
    const input = {...h(cusip, 100, 1200),name:ticker==="LRCX"?"LAM RESEARCH CORP":"NATERA INC"};
    const record = core.decorate(input);
    assert.equal(record.ticker, ticker);
    assert.equal(record.displaySymbol, ticker);
    assert.equal(record.cusip, cusip);
    assert.equal(record.key, input.key);
    assert.equal(record.shares, input.shares);
    assert.equal(record.value, input.value);
  }
});
test("compares full positions, not the previous top ten", () => {
  const prior = s(
    Array.from({ length: 12 }, (_, i) => h(String(i), 10, 120 - i)),
  );
  const current = s([h("11", 20, 200), h("new", 10, 90)]);
  const rows = core.compare(current, prior);
  assert.equal(rows.find((r) => r.cusip === "11").state, "increase");
  assert.equal(rows.find((r) => r.cusip === "new").state, "new");
  assert.equal(rows.find((r) => r.cusip === "0").state, "exit");
});
test("share counts and valuation changes are independent; options stay separate", () => {
  const before = s([h("A", 100, 1000), h("A", 200, 2000, "CALL")]);
  const after = s([h("A", 100, 2000), h("A", 50, 500, "CALL")]);
  assert.equal(core.compare(after, before)[0].state, "unchanged");
  assert.equal(core.compare(after, before)[0].valueChange, 1000);
  assert.equal(core.compare(after, before, "CALL")[0].shareChangePct, -75);
  assert.equal(core.compare(after, before, "ALL").length, 2);
});
test("missing quarters and confidential omissions do not become invented new/exited positions", () => {
  assert.equal(core.compare(null, s([h("A", 10, 100)]))[0].state, "unknown");
  assert.equal(core.compare(null, s([h("A", 10, 100)]))[0].value, null);
  assert.equal(
    core.compare(s([], true), s([h("A", 10, 100)]))[0].state,
    "omitted",
  );
  assert.equal(
    core.compare(s([h("A", 10, 100)]), s([], true))[0].state,
    "disclosed",
  );
});
test("CSV retains exact numbers and escapes spreadsheet formulas", () => {
  const row = core.compare(s([h("=1+1", 123456789, 999)]), s([]))[0];
  const csv = core.csv(
    {
      entityName: "Fund",
      currentReportDate: "2026-09-30",
      previousReportDate: "2026-06-30",
    },
    [row],
    "STOCK",
  );
  assert.ok(csv.includes("123456789"));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.startsWith("\uFEFF"));
});
test("warrants and principal positions are separated from ordinary share positions", () => {
  const warrant = { ...h("W", 10, 100), securityClass: "*W EXP 12/31/2027" };
  assert.equal(core.securityKind(warrant), "WARRANT");
  assert.equal(core.select(s([warrant])).length, 0);
  assert.equal(core.select(s([warrant]), "WARRANT").length, 1);
  assert.equal(
    core.securityKind({ ...h("D", 100, 90), shareType: "PRN" }),
    "PRN",
  );
});
test("an unknown ticker remains null; CUSIP is kept as a separate display identifier", () => {
  const record = core.decorate(h("UNKNOWN00", 1, 1));
  assert.equal(record.ticker, null);
  assert.equal(record.displaySymbol, "UNKNOWN00");
});

test('zero shares keep the SEC line but do not contribute to stock totals or changes', () => {
  const prior=s([h('A',0,344),h('B',2,40)]);
  const stats=core.stats(s([h('B',2,40)]),prior);
  assert.equal(stats.priorCount,1);
  assert.equal(stats.priorValue,40);
  assert.equal(stats.rows.length,1);
  assert.equal(stats.rows[0].priorWeight,100);
  assert.equal(core.select(prior,'ALL').length,2);
});
