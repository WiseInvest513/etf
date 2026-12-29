"""US release records. Ambiguous vendor rows never acquire an invented basis."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from html import unescape
import copy
import hashlib
import json
import math
import re
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
NASDAQ_URL = "https://www.nasdaq.com/market-activity/economic-calendar"
NASDAQ_API = "https://api.nasdaq.com/api/calendar/economicevents"

# Priority is editorial attention, never a trading or directional score.
# key, Chinese title, category, priority (1 highest), agency, basis, official URL
CATALOG = {}


def register(names, key, title, category, priority, agency, basis, url):
    for name in names.split("|"):
        CATALOG[name.casefold()] = dict(metric=key, title=title, category=category,
            priority=priority, agency=agency, basis=basis, official_url=url)


BLS = "https://www.bls.gov/schedule/news_release/"
BEA = "https://www.bea.gov/news/schedule"
FED = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"
CENSUS = "https://www.census.gov/economic-indicators/"
DOL = "https://www.dol.gov/ui/data.pdf"
register("Fed Interest Rate Decision", "fomc", "美联储利率决议", "美联储", 1, "Federal Reserve", "日历所列利率（非完整目标区间）", FED)
register("FOMC Statement", "fomc", "FOMC 政策声明", "美联储", 1, "Federal Reserve", "文本事件", FED)
register("FOMC Press Conference", "fomc", "美联储新闻发布会", "美联储", 1, "Federal Reserve", "文本事件", FED)
register("FOMC Economic Projections", "fomc", "经济预测与点阵图", "美联储", 1, "Federal Reserve", "文本事件", FED)
register("FOMC Meeting Minutes", "fomc", "FOMC 会议纪要", "美联储", 2, "Federal Reserve", "文本事件", FED)
register("Beige Book", "fomc", "美联储褐皮书", "美联储", 3, "Federal Reserve", "文本事件", FED)
register("CPI|Core CPI", "cpi", "CPI", "通胀", 1, "BLS", "同比 / 环比需逐项核对", BLS)
CATALOG["core cpi"]["title"] = "核心 CPI"
register("PPI|Core PPI|PPI ex. Food/Energy/Transport", "ppi", "PPI", "通胀", 2, "BLS", "同比 / 环比需逐项核对", BLS)
CATALOG["core ppi"]["title"] = "核心 PPI"
CATALOG["ppi ex. food/energy/transport"]["title"] = "PPI（剔除食品、能源和贸易服务）"
register("PCE Price index|Core PCE Price Index", "pce", "PCE 价格指数", "通胀", 1, "BEA", "同比 / 环比需逐项核对", BEA)
CATALOG["core pce price index"]["title"] = "核心 PCE 价格指数"
register("Nonfarm Payrolls", "jobs", "新增非农就业", "就业", 1, "BLS", "季调 · 月度新增人数", BLS)
register("Unemployment Rate", "jobs", "失业率", "就业", 1, "BLS", "季调 · 劳动力占比", BLS)
register("Average Hourly Earnings", "jobs", "平均时薪", "就业", 2, "BLS", "同比 / 环比需逐项核对", BLS)
register("Participation Rate", "jobs", "劳动参与率", "就业", 2, "BLS", "人口占比", BLS)
register("Initial Jobless Claims", "claims", "初请失业金人数", "就业", 2, "DOL", "季调 · 周度人数", DOL)
register("Continuing Jobless Claims", "claims", "续请失业金人数", "就业", 2, "DOL", "季调 · 周度人数", DOL)
register("Jobless Claims 4-Week Avg.", "claims", "初请四周均值", "就业", 3, "DOL", "季调 · 人数", DOL)
register("ADP Nonfarm Employment Change", "adp", "ADP 私营部门就业", "就业", 2, "ADP", "月度新增人数", "https://adpemploymentreport.com/")
register("JOLTS Job Openings", "jolts", "JOLTS 职位空缺", "就业", 2, "BLS", "季调 · 职位数", BLS)
register("GDP", "gdp", "实际 GDP", "增长", 2, "BEA", "季调 · 年化环比；轮次以原文为准", BEA)
register("Retail Sales|Core Retail Sales|Retail Control|Retail Sales Ex Gas/Autos", "retail", "零售销售", "增长", 2, "Census", "名义销售；细分口径以原文为准", CENSUS)
CATALOG["core retail sales"]["title"] = "核心零售销售（剔除汽车）"
CATALOG["retail control"]["title"] = "零售销售控制组"
CATALOG["retail sales ex gas/autos"]["title"] = "零售销售（剔除汽油和汽车）"
for key in ("core retail sales", "retail control", "retail sales ex gas/autos"):
    CATALOG[key]["basis"] = "季调 · 名义环比"
register("ISM Manufacturing PMI", "pmi", "ISM 制造业 PMI", "增长", 2, "ISM", "制造业 · 扩散指数", "https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/")
register("ISM Non-Manufacturing PMI", "pmi", "ISM 服务业 PMI", "增长", 2, "ISM", "服务业 · 扩散指数", "https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/")
register("S&P Global Manufacturing PMI|S&P Global Services PMI|S&P Global Composite PMI", "sp_pmi", "S&P Global PMI", "增长", 3, "S&P Global", "扩散指数；初值 / 终值以原文为准", "https://www.pmi.spglobal.com/")
for name, title in [("manufacturing", "制造业"), ("services", "服务业"), ("composite", "综合")]:
    CATALOG["s&p global " + name + " pmi"]["title"] = "S&P Global " + title + " PMI"
register("Durable Goods Orders|Core Durable Goods Orders|Goods Orders Non Defense Ex Air", "durables", "耐用品订单", "增长", 3, "Census", "季调 · 月度变化", CENSUS)
CATALOG["core durable goods orders"]["title"] = "耐用品订单（剔除运输）"
CATALOG["goods orders non defense ex air"]["title"] = "核心资本品订单（非国防、剔除飞机）"
register("Industrial Production|Manufacturing Production|Capacity Utilization Rate", "production", "工业产出", "增长", 3, "Federal Reserve", "产出变化 / 产能利用率需逐项核对", "https://www.federalreserve.gov/releases/g17/")
CATALOG["manufacturing production"].update(title="制造业产出", basis="季调 · 月度变化")
CATALOG["capacity utilization rate"].update(title="产能利用率", basis="产能利用比例")
register("Michigan Consumer Sentiment|Michigan Consumer Expectations|Michigan 1-Year Inflation Expectations|Michigan 5-Year Inflation Expectations", "michigan", "密歇根大学调查", "消费与地产", 3, "University of Michigan", "调查指数 / 通胀预期", "https://www.sca.isr.umich.edu/")
for name, title in [("Consumer Sentiment", "消费者信心"), ("Consumer Expectations", "消费者预期"), ("1-Year Inflation Expectations", "一年通胀预期"), ("5-Year Inflation Expectations", "五年通胀预期")]:
    CATALOG[("Michigan " + name).casefold()]["title"] = "密歇根大学 · " + title
register("CB Consumer Confidence", "confidence", "谘商会消费者信心", "消费与地产", 3, "Conference Board", "调查指数", "https://www.conference-board.org/topics/consumer-confidence")
register("Building Permits|Housing Starts|New Home Sales|Existing Home Sales|Pending Home Sales|NAHB Housing Market Index", "housing", "美国住房数据", "消费与地产", 3, "按指标发布机构区分", "套数 / 变化率 / 指数需逐项核对", CENSUS)
for name, title in [("Building Permits", "营建许可"), ("Housing Starts", "新屋开工"), ("New Home Sales", "新屋销售"), ("Existing Home Sales", "成屋销售"), ("Pending Home Sales", "成屋签约销售"), ("NAHB Housing Market Index", "NAHB 住房市场指数")]:
    CATALOG[name.casefold()]["title"] = title
for key in ("building permits", "housing starts", "new home sales"):
    CATALOG[key]["agency"] = "Census"
for key in ("existing home sales", "pending home sales"):
    CATALOG[key].update(agency="NAR", official_url="https://www.nar.realtor/research-and-statistics/housing-statistics")
CATALOG["nahb housing market index"].update(agency="NAHB", official_url="https://www.nahb.org/news-and-economics/housing-economics/indices/housing-market-index", basis="调查指数")
register("Personal Income|Personal Spending|Real Consumer Spending", "consumption", "个人收入与支出", "增长", 3, "BEA", "月度变化；实际 / 名义以原文为准", BEA)
CATALOG["personal income"]["title"] = "个人收入"
CATALOG["personal spending"]["title"] = "个人消费支出"
CATALOG["real consumer spending"]["title"] = "实际消费支出"
register("Import Price Index|Export Price Index", "trade_prices", "进出口价格", "通胀", 3, "BLS", "变化率口径以原文为准", BLS)
register("Nonfarm Productivity|Unit Labor Costs", "productivity", "生产率与单位劳动力成本", "就业", 3, "BLS", "季调 · 年化环比", BLS)
CATALOG["nonfarm productivity"]["title"] = "非农劳动生产率"
CATALOG["unit labor costs"]["title"] = "单位劳动力成本"
register("Trade Balance|Current Account", "trade", "贸易与经常账户", "增长", 3, "BEA / Census", "金额", BEA)
register("NY Empire State Manufacturing Index|Philadelphia Fed Manufacturing Index|Richmond Manufacturing Index|Chicago PMI|Dallas Fed Mfg Business Index", "regional", "地区制造业调查", "增长", 3, "地区调查机构", "调查指数", FED)
register("US Leading Index", "leading", "美国领先经济指标", "增长", 3, "Conference Board", "月度变化", "https://www.conference-board.org/topics/us-leading-indicators")

# These names can contain two different bases with identical labels. Neither
# magnitude nor vendor row order is a sufficient basis identifier.
UNCLEAR_BASIS = {x.casefold() for x in ["CPI", "Core CPI", "PPI", "Core PPI", "PPI ex. Food/Energy/Transport", "PCE Price index", "Core PCE Price Index", "Average Hourly Earnings", "Retail Sales", "Industrial Production", "Building Permits", "Housing Starts", "New Home Sales", "Existing Home Sales", "Import Price Index", "Export Price Index"]}


def clean(value):
    return " ".join(unescape(str(value or "")).split())


def number(value):
    """Keep units attached. Missing, ranges and prose are not numbers."""
    text = clean(value)
    match = re.fullmatch(r"([-+]?\d[\d,]*(?:\.\d+)?)([%KMBT]?)", text)
    if not match:
        return None
    try:
        n = Decimal(match[1].replace(",", ""))
    except InvalidOperation:
        return None
    value = float(n)
    return {"value": value, "unit": match[2], "display": text} if math.isfinite(value) else None


def surprise(actual, consensus, comparable=True):
    if not comparable or not actual or not consensus or actual["unit"] != consensus["unit"]:
        return None
    delta = Decimal(str(actual["value"])) - Decimal(str(consensus["value"]))
    return "above" if delta > 0 else "below" if delta < 0 else "inline"


def nasdaq_query_day(day):
    # This endpoint's ISO date resolves to the preceding NY day, unlike its
    # asOf field (feed snapshot date). Verified using three official anchors.
    return (date.fromisoformat(day) + timedelta(days=1)).isoformat()


def day_signature(rows):
    """Use event identities, not values that legitimately change at release."""
    return sorted((r["name"].casefold(), r["at"][11:16] if r.get("at") else "") for r in rows)


def validate_release_day(rows, day, snapshot):
    """Nasdaq may alias adjacent query dates. Never silently relabel a bundle."""
    signature = day_signature(rows)
    prior = defaultdict(list)
    for row in snapshot.get("releases", []):
        prior[row["date"]].append(row)
    expected = day_signature(prior.get(day, []))
    for other, known in prior.items():
        distance = abs((date.fromisoformat(day)-date.fromisoformat(other)).days)
        if distance == 1 and signature and signature != expected and signature == day_signature(known):
            raise ValueError("Calendar response aliases an adjacent known release day")
    official = [e for value in snapshot.get("calendars", {}).values() for e in value.get("events", [])
                if e.get("subtype") != "policy_change"]
    for row in rows:
        if row["metric"] not in {"jobs", "cpi", "ppi", "gdp", "pce", "fomc"}:
            continue
        if row["metric"] == "fomc" and row["name"].casefold() in {"fomc meeting minutes", "beige book"}:
            continue
        anchors = [e for e in official if e["metric"] == row["metric"] and
                   abs((date.fromisoformat(day)-date.fromisoformat(e.get("endDate") or e["date"])).days) < 7]
        if anchors and not any(day == (e.get("endDate") or e["date"]) for e in anchors):
            raise ValueError("Calendar date contradicts the official release schedule")


def normalize_day(payload, day, fetched_at):
    if not isinstance(payload, dict):
        raise ValueError("Nasdaq calendar response is not an object")
    data = payload.get("data")
    if not isinstance(data, dict) or not isinstance(data.get("rows"), list):
        raise ValueError("Nasdaq calendar schema or date response changed")
    groups, excluded = defaultdict(list), Counter()
    for row in data["rows"]:
        if not isinstance(row, dict) or row.get("country") != "United States":
            continue
        name = clean(row.get("eventName"))
        spec = CATALOG.get(name.casefold())
        if not spec:
            # OPEC, non-US oil production and trading holidays sometimes carry
            # the vendor's United States tag. An allowlist prevents importing them.
            excluded[name] += 1
            continue
        groups[(name.casefold(), clean(row.get("gmt")))].append(row)
    result = []
    for (name, clock), items in groups.items():
        spec = CATALOG[name]
        at = datetime.combine(date.fromisoformat(day), datetime.strptime(clock, "%H:%M").time(), NY).astimezone(timezone.utc).isoformat() if re.fullmatch(r"\d\d:\d\d", clock) else None
        ambiguous = len(items) > 1 or name in UNCLEAR_BASIS
        text_event = spec["basis"] == "文本事件"
        one = items[0]
        actual = number(one.get("actual")) if not ambiguous and not text_event else None
        consensus = number(one.get("consensus")) if not ambiguous and not text_event else None
        previous = number(one.get("previous")) if not ambiguous and not text_event else None
        consensus_timing = None
        if consensus is not None:
            if actual is not None or (at and at <= fetched_at):
                consensus_timing = "post_release"
            elif at:
                consensus_timing = "pre_release"
        identity = hashlib.sha256((name + "|" + day + "|" + clock).encode()).hexdigest()[:20]
        result.append({**spec, "id": "us-" + identity, "name": clean(one["eventName"]),
            "kind": "fed" if spec["category"] == "美联储" else "macro", "country": "US",
            "date": day, "at": at, "date_precision": "minute" if at else "day",
            "actual": actual, "consensus": consensus, "previous": previous,
            "basis_status": "ambiguous" if ambiguous else "identified",
            "text_event": text_event, "referencePeriod": None,
            "source": "Nasdaq 经济日历", "url": NASDAQ_URL, "confirmation": "calendar",
            "provider_as_of": clean(data.get("asOf")), "fetched_at": fetched_at,
            "checkedOn": fetched_at[:10], "consensus_timing": consensus_timing,
            "variants": [{k: clean(r.get(k)) for k in ("actual", "consensus", "previous")} for r in items] if ambiguous else [],
            "surprise": surprise(actual, consensus, not ambiguous),
            "note": "同名条目的同比、环比或统计口径尚未区分，暂不计算预期差。" if ambiguous else "公开日历数据；未知参考期不推算。"})
    return result, dict(excluded)


def _stamp(value):
    try:
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return stamp.timestamp() if stamp.tzinfo else None
    except (TypeError, AttributeError, ValueError, OverflowError):
        return None


def pre_release_history(row):
    """Only explicitly pre-release, dated observations of a known series.

    Existing rows can contribute an original timestamp or their own pre-release
    fetch. Old revisions lack a basis/timing flag, so never reconstruct from them.
    """
    if row.get("basis_status") != "identified" or row.get("text_event") or not row.get("basis"):
        return []
    basis = row["basis"]
    candidates = list(row.get("pre_release_history") or [])
    if row.get("consensus_timing") == "pre_release":
        stamp = row.get("consensus_recorded_at") or (row.get("fetched_at") if not row.get("actual") else None)
        candidates.append({"recorded_at": stamp, "at": row.get("at"), "consensus": row.get("consensus"),
                           "basis": basis, "referencePeriod": row.get("referencePeriod")})
    archive = []
    for obs in sorted(candidates, key=lambda item: _stamp(item.get("recorded_at")) or 0):
        at, recorded = _stamp(obs.get("at")), _stamp(obs.get("recorded_at"))
        point = obs.get("consensus") or {}
        value = point.get("value")
        if not at or not recorded or recorded >= at or obs.get("basis") != basis:
            continue
        if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value) or "unit" not in point:
            continue
        if archive and all(archive[-1].get(k) == obs.get(k) for k in ("at", "consensus", "referencePeriod")):
            continue
        archive.append(copy.deepcopy(obs))
    return archive


def public_release(row):
    """Read-only projection. Keep raw source fields for older clients."""
    archive = pre_release_history(row)
    current = next((obs for obs in reversed(archive)
                    if _stamp(obs["at"]) == _stamp(row.get("at")) and
                    obs.get("referencePeriod") == row.get("referencePeriod")), None)
    public = {**row}
    if archive:
        public["pre_release_history"] = archive
    if current:
        public.update(consensus=current["consensus"], consensus_recorded_at=current["recorded_at"],
                      consensus_timing="pre_release", surprise=surprise(row.get("actual"), current["consensus"]))
    else:
        if public.get("consensus_timing") == "pre_release":
            public["consensus_timing"] = None
    return public


def merge_records(existing, incoming, now):
    """Append revisions, freeze pre-release consensus, never erase good values."""
    merged = {r["id"]: copy.deepcopy(r) for r in existing}
    occurrences = Counter((r["name"], r["date"]) for r in incoming)
    for candidate in incoming:
        item = copy.deepcopy(candidate)
        if item["id"] not in merged and occurrences[(item["name"], item["date"])] == 1:
            matches = [r for r in merged.values() if r["name"] == item["name"] and r["date"] == item["date"]]
            if len(matches) == 1:
                item["id"] = matches[0]["id"]  # A retimed release is the same event.
        old = merged.get(item["id"])
        # Archive changes before filling in missing values. A later provider
        # response cannot move the observation timestamp or backfill a forecast.
        prior = pre_release_history(old) if old else []
        fresh = pre_release_history(item) if not old or not old.get("actual") else []
        if prior or fresh:
            item["pre_release_history"] = pre_release_history({
                **item, "consensus_timing": None, "pre_release_history": [*prior, *fresh],
            }) or prior
        if old:
            if old.get("fetched_at", "") > item.get("fetched_at", ""):
                continue
            for key in ("actual", "previous", "consensus", "referencePeriod"):
                if item.get(key) is None and old.get(key) is not None:
                    item[key] = old[key]
            # Once a result is seen, do not substitute a later forecast.
            if old.get("consensus") is not None and old.get("consensus_timing") == "pre_release" and (
                old.get("actual") or not fresh or (old.get("at") and old["at"] <= now)
            ) and old.get("at") == item.get("at") and old.get("referencePeriod") == item.get("referencePeriod"):
                item["consensus"] = old.get("consensus")
                item["consensus_timing"] = "pre_release"
                item["consensus_recorded_at"] = old.get("consensus_recorded_at", old["fetched_at"])
            fields = ("actual", "consensus", "previous", "at", "referencePeriod", "variants", "basis_status")
            changed = any(item.get(k) != old.get(k) for k in fields)
            if not changed:
                merged[item["id"]] = old  # Original data timestamps stay intact.
                continue
            revisions = old.get("revisions", [])
            revisions = revisions + [{"observed_at": old["fetched_at"], **{k: old.get(k) for k in fields}}]
            item["revisions"] = revisions
        item["surprise"] = surprise(item.get("actual"), item.get("consensus"), item["basis_status"] == "identified")
        merged[item["id"]] = item
    return sorted(merged.values(), key=lambda r: (r["date"], r.get("at") or "", r["id"]))


def fed_releases(snapshot):
    return snapshot.get("calendars", {}).get("fed_releases", {}).get("events", [])


def with_fed_release_seed(snapshot, seed):
    """Supply missing official months on read/startup without replacing collected months."""
    bundled = fed_releases(seed)
    if not bundled:
        return snapshot
    live = snapshot.get("calendars", {}).get("fed_releases", {})
    covered_months = {r["date"][:7] for r in live.get("events", [])}
    missing = [r for r in bundled if r["date"][:7] not in covered_months]
    if not missing:
        return snapshot
    return {**snapshot, "calendars": {**snapshot.get("calendars", {}),
        "fed_releases": {**live, "events": [*live.get("events", []), *missing]}}}


def releases_with_fed_schedule(releases, official):
    """Use the Fed's clock and the vendor's independently attributed values."""
    official_by_key = {(r["date"], r["name"].casefold()): r for r in official}
    used = set()
    result = []
    for row in releases:
        key = (row["date"], row["name"].casefold())
        event = official_by_key.get(key)
        if event is None:
            result.append(row)
            continue
        used.add(key)
        combined = {**row, "at": event["at"], "date_precision": "minute", "confirmation": "confirmed",
            "official_url": event["official_url"], "schedule_source": event["schedule_source"],
            "schedule_checked_on": event["checkedOn"]}
        recorded = row.get("consensus_recorded_at") or row.get("fetched_at")
        if row.get("consensus") and recorded:
            # A vendor time can precede the official decision time. Only a
            # genuinely outcome-free observation is eligible after correction.
            before = _stamp(recorded) and _stamp(event["at"]) and _stamp(recorded) < _stamp(event["at"])
            combined["consensus_timing"] = "pre_release" if before and (not row.get("actual") or row.get("consensus_recorded_at")) else "post_release"
        if row.get("actual") and row.get("fetched_at", "") < event["at"]:
            combined.update(actual=None, surprise=None)
        result.append(combined)
    result.extend(row for key, row in official_by_key.items() if key not in used)
    return sorted(result, key=lambda r: (r["date"], r.get("at") or "", r["id"]))


def due_days(snapshot, state, now):
    """Daily schedule upkeep plus bounded +2/+10/+30/+120m release checks."""
    dt = datetime.fromtimestamp(now, timezone.utc)
    today = dt.astimezone(NY).date()
    daily = state.get("calendar_day") != today.isoformat()
    if daily:
        return [(today + timedelta(days=i)).isoformat() for i in range(-1, 22)]
    due = set()
    for item in releases_with_fed_schedule(snapshot.get("releases", []), fed_releases(snapshot)):
        # Official minutes are a text-only calendar supplement. Preserve the
        # existing release windows for Nasdaq rows, including vendor minutes.
        if not item.get("at") or item.get("subtype") == "minutes":
            continue
        at = datetime.fromisoformat(item["at"]).timestamp()
        lag = now - at
        prior = state.get("checked_days", {}).get(item["date"], 0)
        # One read refreshes all events on that day, including textual events.
        for offset in (120, 600, 1800, 7200):
            if lag >= offset and prior < at + offset and lag < 86400:
                due.add(item["date"])
        # Missed release after a sleeping/offline machine: one catch-up read.
        if 86400 <= lag < 7 * 86400 and prior < at + 7200:
            due.add(item["date"])
    return sorted(due)


def content_hash(snapshot):
    def semantic(value):
        if isinstance(value, dict):
            return {k: semantic(v) for k, v in value.items() if k not in {"checked_at", "checkedOn", "fetched_at", "provider_as_of", "provider_updated_at", "last_checked_at"}}
        if isinstance(value, list):
            return [semantic(v) for v in value]
        return value
    content = semantic({k: snapshot.get(k) for k in ("series", "calendars", "releases")})
    content["calendar_days"] = sorted(snapshot.get("calendar_days", {}))
    return hashlib.sha256(json.dumps(content, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
