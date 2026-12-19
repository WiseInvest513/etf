// SEC 13F calculation rules migrated from Wise HOLD.
import {ISSUER_NAMES} from './security-issuer-allowlist.js';
  const securities = {
    "037833100": ["AAPL", "苹果"],
    "084670702": ["BRK.B", "伯克希尔"],
    "084670108": ["BRK.A", "伯克希尔 A"],
    "67066G104": ["NVDA", "英伟达"],
    722304102: ["PDD", "拼多多"],
    "88160R101": ["TSLA", "特斯拉"],
    "02079K107": ["GOOG", "谷歌 C"],
    "02079K305": ["GOOGL", "谷歌 A"],
    594918104: ["MSFT", "微软"],
    "023135106": ["AMZN", "亚马逊"],
    "30303M102": ["META", "Meta"],
    "00206R102": ["T", "AT&T"],
    674599105: ["OXY", "西方石油"],
    "025816109": ["AXP", "美国运通"],
    191216100: ["KO", "可口可乐"],
    "060505104": ["BAC", "美国银行"],
    166764100: ["CVX", "雪佛龙"],
    615369105: ["MCO", "穆迪"],
    H1467J104: ["CB", "安达保险"],
    "595017104": ["MCHP", "Microchip"],
    N97284108: ["NBIS", "Nebius"],
    G66721104: ["NCLH", "挪威邮轮"],
    "01609W102": ["BABA", "阿里巴巴"],
    G25457105: ["CRDO", "Credo"],
    "91324P102": ["UNH", "联合健康"],
    874039100: ["TSM", "台积电"],
    595112103: ["MU", "美光"],
    "007903107": ["AMD", "AMD"],
    "11135F101": ["AVGO", "博通"],
    458140100: ["INTC", "英特尔"],
    "78462F103": ["SPY", "标普 500 ETF"],
    464287200: ["IVV", "标普 500 ETF"],
    "46090E103": ["QQQ", "纳指 100 ETF"],
    922908363: ["VOO", "标普 500 ETF"],
    "093712107": ["BE", "Bloom Energy"],
    "80004C200": ["SNDK", "闪迪"],
    "84615Q103": ["SPCX", "SpaceX"],
    "24703L202": ["DELL", "戴尔"],
    931142103: ["WMT", "沃尔玛"],
    "94106L109": ["WM", "Waste Management"],
    149123101: ["CAT", "卡特彼勒"],
    136375102: ["CNI", "加拿大国家铁路"],
    244199105: ["DE", "迪尔"],
    278865100: ["ECL", "艺康"],
    437076102: ["HD", "家得宝"],
    254687106: ["DIS", "迪士尼"],
    "68389X105": ["ORCL", "甲骨文"],
    "70450Y103": ["PYPL", "PayPal"],
    "79466L302": ["CRM", "Salesforce"],
    512807108: ["LRCX", "泛林集团"],
    // SEC evidence and issuer-name audit: docs/hold-data.md.
    512807306: ["LRCX", "泛林集团"],
    632307104: ["NTRA", "Natera"],
    "038222105": ["AMAT", "应用材料"],
    "81762P102": ["NOW", "ServiceNow"],
    "98980L101": ["ZM", "Zoom"],
    808513105: ["SCHW", "嘉信理财"],
    "92826C839": ["V", "Visa"],
    G0403H108: ["AON", "怡安"],
    580135101: ["MCD", "麦当劳"],
    "46120E602": ["ISRG", "直觉外科"],
    "37940X102": ["GPN", "Global Payments"],
    "69608A108": ["PLTR", "Palantir"],
    747525103: ["QCOM", "高通"],
    "64110L106": ["NFLX", "奈飞"],
    172573107: ["CRCL", "Circle"],
    457642205: ["INOD", "Innodata"],
  };
  const labels = {
    new: "新建仓",
    increase: "增持",
    decrease: "减持",
    exit: "清仓",
    unchanged: "不变",
    unknown: "待对比",
    disclosed: "新披露",
    omitted: "未再披露",
  };
  function quarter(date) {
    return date
      ? date.slice(0, 4) + " Q" + Math.ceil(Number(date.slice(5, 7)) / 3)
      : "—";
  }
  function money(n) {
    return n == null
      ? "—"
      : "$" +
          (Math.abs(n) >= 1e8
            ? (n / 1e8).toLocaleString("zh-CN", { maximumFractionDigits: 2 }) +
              "亿"
            : Math.abs(n) >= 1e4
              ? (n / 1e4).toLocaleString("zh-CN", {
                  maximumFractionDigits: 1,
                }) + "万"
              : n.toLocaleString("zh-CN", { maximumFractionDigits: 0 }));
  }
  function pct(n) {
    return n == null ? "—" : (n > 0 ? "+" : "") + n.toFixed(2) + "%";
  }
  function securityKind(h) {
    return (
      h.option ||
      (h.shareType === "PRN"
        ? "PRN"
        : /\b(WT|WTS|WARRANTS?|RIGHTS?)\b|\bW\s+EXP/i.test(
              h.securityClass || "",
            )
          ? "WARRANT"
          : "STOCK")
    );
  }
  function decorate(h) {
    // Never let a stale CUSIP lookup overwrite a conflicting filing issuer.
    // A new/unreviewed issuer spelling falls back to the raw name and CUSIP.
    const issuer=String(h.name||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const s = ISSUER_NAMES[h.cusip]?.includes(issuer)?securities[h.cusip]:null;
    return {
      ...h,
      ticker: s ? s[0] : null,
      tickerSource: s ? "curated-cusip-map" : null,
      displaySymbol: s ? s[0] : h.cusip,
      displayName: s ? s[1] : h.name,
      kind: securityKind(h),
    };
  }
  function select(snapshot, kind = "STOCK") {
    return snapshot
      ? snapshot.holdings.filter(
          // A filing may retain a dollar amount for zero shares. Keep the
          // original line in ALL, but exclude it from stock counts and weights.
          (h) => kind === "ALL" || (securityKind(h) === kind && (kind !== "STOCK" || h.shares > 0)),
        )
      : [];
  }
  function compare(current, previous, kind = "STOCK") {
    const now = select(current, kind),
      before = select(previous, kind);
    const n = new Map(now.map((h) => [h.key, h])),
      p = new Map(before.map((h) => [h.key, h]));
    const total = now.reduce((s, h) => s + h.value, 0),
      prevTotal = before.reduce((s, h) => s + h.value, 0);
    const complete = Boolean(current && previous);
    return [...new Set([...n.keys(), ...p.keys()])]
      .map((key) => {
        const a = n.get(key),
          b = p.get(key),
          value = a?.value || 0,
          priorValue = b?.value || 0;
        const shares = a?.shares || 0,
          priorShares = b?.shares || 0;
        const change = complete ? shares - priorShares : null;
        const state = !complete
          ? "unknown"
          : !b
            ? previous.confidential
              ? "disclosed"
              : "new"
            : !a
              ? current.confidential
                ? "omitted"
                : "exit"
              : change > 0
                ? "increase"
                : change < 0
                  ? "decrease"
                  : "unchanged";
        const weight = current ? (total ? (value / total) * 100 : 0) : null,
          priorWeight = previous
            ? prevTotal
              ? (priorValue / prevTotal) * 100
              : 0
            : null;
        return {
          ...decorate(a || b),
          state,
          shares: current ? shares : null,
          priorShares: previous ? priorShares : null,
          value: current ? value : null,
          priorValue: previous ? priorValue : null,
          shareChange: change,
          shareChangePct:
            complete && priorShares ? (change / priorShares) * 100 : null,
          valueChange: complete ? value - priorValue : null,
          weight,
          priorWeight,
          weightChange: complete ? weight - priorWeight : null,
        };
      })
      .sort(
        (a, b) =>
          (b.value || 0) - (a.value || 0) ||
          (b.priorValue || 0) - (a.priorValue || 0) ||
          a.key.localeCompare(b.key),
      );
  }
  function stats(current, previous, kind = "STOCK") {
    const rows = compare(current, previous, kind),
      counts = Object.fromEntries(Object.keys(labels).map((k) => [k, 0]));
    rows.forEach((r) => counts[r.state]++);
    const value = current
      ? select(current, kind).reduce((s, h) => s + h.value, 0)
      : null;
    const priorValue = previous
      ? select(previous, kind).reduce((s, h) => s + h.value, 0)
      : null;
    return {
      rows,
      counts,
      value,
      priorValue,
      count: current ? select(current, kind).length : null,
      priorCount: previous ? select(previous, kind).length : null,
      change:
        value != null && priorValue
          ? ((value - priorValue) / priorValue) * 100
          : null,
    };
  }
  // Neutralize spreadsheet formulas and quote every cell, including source strings.
  function csvCell(value) {
    let s = value == null ? "" : String(value);
    if (/^[\s]*[=+@-]/.test(s) && typeof value !== "number") s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csv(fund, rows, kind) {
    const header = [
      "机构",
      "本期截止日",
      "上期截止日",
      "本期提交日",
      "上期提交日",
      "筛选口径",
      "CUSIP",
      "代码",
      "申报名称",
      "证券类别",
      "数量单位",
      "变化",
      "上期数量",
      "本期数量",
      "数量差",
      "数量变化%",
      "上期申报价值USD",
      "本期申报价值USD",
      "申报价值差USD",
      "上期权重%",
      "本期权重%",
      "权重变化pp",
      "本期SEC来源",
      "上期SEC来源",
      "作者",
      "网站",
    ];
    const records = rows.map((r) => [
      fund.entityName,
      fund.currentReportDate,
      fund.previousReportDate,
      fund.current?.filingDate,
      fund.previous?.filingDate,
      kind,
      r.cusip,
      r.ticker,
      r.name,
      r.kind,
      r.shareType,
      labels[r.state],
      r.priorShares,
      r.shares,
      r.shareChange,
      r.shareChangePct,
      r.priorValue,
      r.value,
      r.valueChange,
      r.priorWeight,
      r.weight,
      r.weightChange,
      fund.current?.sources.map((s) => s.url).join(" "),
      fund.previous?.sources.map((s) => s.url).join(" "),
      fund.attribution?.author || "",
      fund.attribution?.url || "",
    ]);
    return (
      "\uFEFF" +
      [header, ...records].map((r) => r.map(csvCell).join(",")).join("\r\n")
    );
  }
export {
    labels,
    quarter,
    money,
    pct,
    securityKind,
    decorate,
    select,
    compare,
    stats,
    csv,
  };
