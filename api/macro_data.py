"""Read-only macro snapshot. Collection is a separate release-driven local job."""
from datetime import date, datetime, timedelta, timezone
from html import unescape
from html.parser import HTMLParser
import calendar
import copy
import csv
import io
import json
import math
from pathlib import Path
import re
import time
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Response
from api.macro_calendar import CATALOG, fed_releases, public_release, releases_with_fed_schedule, with_fed_release_seed

PREFIX = "wiseticks:macro:v1:"
KEY = PREFIX + "snapshot"
NY = ZoneInfo("America/New_York")
SERIES = {
    "DFEDTARL": ("Daily", "Percent", "Federal Reserve"),
    "DFEDTARU": ("Daily", "Percent", "Federal Reserve"),
    "CPIAUCNS": ("Monthly", "Index", "BLS"),
    "CPILFENS": ("Monthly", "Index", "BLS"),
    "CPIAUCSL": ("Monthly", "Index", "BLS"),
    "CPILFESL": ("Monthly", "Index", "BLS"),
    "PPIFIS": ("Monthly", "Index", "BLS"),
    "PCEPI": ("Monthly", "Index", "BEA"),
    "PCEPILFE": ("Monthly", "Index", "BEA"),
    "PAYEMS": ("Monthly", "Thousands", "BLS"),
    "UNRATE": ("Monthly", "Percent", "BLS"),
    "ICSA": ("Weekly", "Number", "DOL"),
    "IC4WSA": ("Weekly", "Number", "DOL"),
    "A191RL1Q225SBEA": ("Quarterly", "Percent", "BEA"),
    "RSAFS": ("Monthly", "Millions", "Census"),
}
CALENDARS = {
    "bls": "https://www.bls.gov/schedule/news_release/bls.ics",
    "bea": "https://www.bea.gov/news/schedule",
    "fed": "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    "fed_releases": "https://www.federalreserve.gov/newsevents/{year}-{month}.htm",
    "fed_policy": "https://www.federalreserve.gov/monetarypolicy/openmarket.htm",
}
METRIC_SERIES = {
    "fomc": ["DFEDTARL", "DFEDTARU"], "cpi": ["CPIAUCNS", "CPILFENS", "CPIAUCSL", "CPILFESL"],
    "ppi": ["PPIFIS"], "pce": ["PCEPI", "PCEPILFE"],
    "jobs": ["PAYEMS", "UNRATE"], "claims": ["ICSA", "IC4WSA"],
    "gdp": ["A191RL1Q225SBEA"], "retail": ["RSAFS"], "pmi": [],
}

# Calendar consumers retain 13 readings. Detail pages also receive a rolling
# window computed from the same FRED response, including 12 prior YoY bases.
DETAIL_SERIES = frozenset(symbol for key in ("pce", "cpi", "ppi", "jobs", "gdp")
                          for symbol in METRIC_SERIES[key])
DETAIL_MONTHS = 36
DETAIL_QUARTERS = 16


def detail_raw_limit(symbol):
    return DETAIL_QUARTERS if SERIES[symbol][0] == "Quarterly" else DETAIL_MONTHS + 12


class TableRows(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.row, self.cell = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        elif tag in {"td", "th"} and self.row is not None:
            self.cell = []

    def handle_data(self, value):
        if self.cell is not None:
            self.cell.append(value)

    def handle_endtag(self, tag):
        if tag in {"td", "th"} and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = self.cell = None


def finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def iso_time(value):
    return datetime.fromtimestamp(value, timezone.utc).isoformat()


def normalize_observations(symbol, rows, now):
    today = datetime.fromtimestamp(now, timezone.utc).date()
    frequency = SERIES[symbol][0]
    values = {}
    for day, raw in rows:
        try:
            parsed = date.fromisoformat(day)
            value = float(raw)
        except (ValueError, TypeError):
            continue
        if not math.isfinite(value) or parsed > today:
            continue
        if frequency in {"Monthly", "Quarterly"} and parsed.day != 1:
            raise ValueError("Unexpected observation period")
        if frequency == "Quarterly" and parsed.month not in {1, 4, 7, 10}:
            raise ValueError("Unexpected quarter")
        if symbol != "A191RL1Q225SBEA" and value < 0:
            raise ValueError("Negative level")
        if symbol in {"DFEDTARL", "DFEDTARU", "UNRATE"} and value > 100:
            raise ValueError("Invalid percentage level")
        if day in values and values[day] != value:
            raise ValueError("Conflicting observation")
        values[day] = value
    result = sorted(values.items())
    if len(result) < (14 if symbol in {"CPIAUCNS", "CPILFENS", "PCEPI", "PCEPILFE"} else 2):
        raise ValueError("Insufficient observations")
    max_age = {"Daily": 10, "Weekly": 30, "Monthly": 120, "Quarterly": 200}[frequency]
    if (today-date.fromisoformat(result[-1][0])).days > max_age:
        raise ValueError("Source returned an obsolete or truncated series")
    limit = detail_raw_limit(symbol) if symbol in DETAIL_SERIES else {
        "Daily": 400, "Weekly": 64, "Monthly": 40, "Quarterly": 16}[frequency]
    return [list(row) for row in result[-limit:]]


def parse_fred_csv(symbol, text, now, previous=None):
    reader = csv.reader(io.StringIO(text))
    header = next(reader, [])
    if len(header) != 2 or header[0] not in {"observation_date", "DATE"} or header[1] != symbol:
        raise ValueError("Unexpected FRED CSV identity")
    rows = normalize_observations(symbol, [r for r in reader if len(r) == 2], now)
    old = previous or {}
    return {"symbol": symbol, "frequency": SERIES[symbol][0], "units": old.get("units", SERIES[symbol][1]),
        "agency": SERIES[symbol][2], "observations": rows,
        "source_url": "https://fred.stlouisfed.org/series/"+symbol,
        "provider": "FRED", "provider_updated_at": None,
        "fetched_at": iso_time(now), "checked_at": now}


def parse_fred_table(symbol, text, now):
    table = TableRows()
    table.feed(text)
    metadata = {row[0]: row[1] for row in table.rows if len(row) == 2 and not re.fullmatch(r"\d{4}-\d\d-\d\d", row[0])}
    frequency, unit, agency = SERIES[symbol]
    if metadata.get("Series ID") != symbol or not metadata.get("Frequency", "").startswith(frequency):
        raise ValueError("FRED table identity or frequency changed")
    if unit not in metadata.get("Units", ""):
        raise ValueError("FRED units changed")
    raw = [(row[0], row[1]) for row in table.rows if len(row) == 2 and re.fullmatch(r"\d{4}-\d\d-\d\d", row[0])]
    updated = None
    stamp = re.fullmatch(r"(\d{4}-\d\d-\d\d \d{1,2}:\d\d [AP]M) (CST|CDT)", metadata.get("Last Updated", ""))
    if stamp:
        updated = datetime.strptime(stamp[1], "%Y-%m-%d %I:%M %p").replace(tzinfo=ZoneInfo("America/Chicago")).isoformat()
    if updated and datetime.fromisoformat(updated).timestamp() > now + 300:
        raise ValueError("Future provider update")
    return {"symbol": symbol, "frequency": frequency, "units": metadata["Units"], "agency": agency,
            "observations": normalize_observations(symbol, raw, now),
            "source_url": "https://fred.stlouisfed.org/series/" + symbol,
            "provider": "FRED", "provider_updated_at": updated,
            "fetched_at": iso_time(now), "checked_at": now}


def plain(value):
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", value)).split())


def event(metric, day, title, agency, checked, *, at=None, end=None, reference=None):
    return {"id": "macro-" + metric + "-" + day, "kind": "fed" if metric == "fomc" else "macro",
            "metric": metric, "date": day, "endDate": end, "at": at,
            "title": title, "referencePeriod": reference, "source": agency,
            "url": CALENDARS[{"BLS": "bls", "BEA": "bea", "Federal Reserve": "fed"}[agency]],
            "confirmation": "confirmed", "symbols": [], "checkedOn": checked,
            "note": "官方发布安排；日期可能调整。市场一致预期尚未接入。"}


def parse_bls_calendar(text, now):
    text = re.sub(r"\r?\n[ \t]", "", text)
    rows, checked = [], iso_time(now)[:10]
    for block in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", text, re.S):
        fields = dict(re.findall(r"^([A-Z]+(?:;[^\r\n:]*)?):([^\r\n]*)", block, re.M))
        name = fields.get("SUMMARY", "")
        metric = next((key for key, pattern in [("cpi", r"^Consumer Price Index"), ("ppi", r"^Producer Price Index"), ("jobs", r"^Employment Situation")] if re.search(pattern, name, re.I)), None)
        start = next(((k, v) for k, v in fields.items() if k.startswith("DTSTART")), None)
        if not metric or not start:
            continue
        key, value = start
        try:
            dt = datetime.strptime(value.rstrip("Z"), "%Y%m%dT%H%M%S")
            dt = dt.replace(tzinfo=timezone.utc if value.endswith("Z") else NY if "America/New_York" in key or "US/Eastern" in key else None)
            if dt.tzinfo is None:
                continue
        except ValueError:
            continue
        day = dt.astimezone(NY).date().isoformat()
        title = {"cpi": "CPI / 核心 CPI", "ppi": "PPI · 最终需求", "jobs": "非农就业与失业率"}[metric]
        rows.append(event(metric, day, title, "BLS", checked, at=dt.astimezone(timezone.utc).isoformat()))
    if not rows:
        raise ValueError("BLS calendar changed")
    return rows


class BeaNextYear(ValueError):
    """The current-year page has rolled over to the linked next-year calendar."""


def parse_bea_calendar(text, now):
    rows, year = [], None
    checked = iso_time(now)[:10]
    for token in re.findall(r"<th\b[^>]*>.*?</th>|<tr\b[^>]*>.*?</tr>", text, re.S | re.I):
        # GDP titles include "4th Quarter and Year 2026" on the 2027 calendar.
        # Only the column header identifies the year of the release.
        match = re.search(r"<th\b[^>]*>\s*Year\s+(\d{4})\s*</th>", token, re.I)
        if match:
            year = int(match[1])
        if not year:
            continue
        title = re.search(r'<td[^>]*class="[^"]*release-title[^"]*"[^>]*>(.*?)</td>', token, re.S)
        stamp = re.search(r'<div class="release-date">(.*?)</div>\s*<small[^>]*>(.*?)</small>', token, re.S)
        if not title or not stamp:
            continue
        name = plain(title[1])
        metric = "pce" if name.startswith("Personal Income and Outlays") else "gdp" if name.startswith(("Gross Domestic Product", "GDP (")) else None
        if not metric:
            continue
        try:
            dt = datetime.strptime(f"{year} {plain(stamp[1])} {plain(stamp[2])}", "%Y %B %d %I:%M %p").replace(tzinfo=NY)
        except ValueError:
            continue
        reference = name.split(", ", 1)[-1]
        title_zh = "PCE · 个人收入与支出" if metric == "pce" else "GDP · " + ("第三次估计" if "Third" in name else "第二次估计" if "Second" in name else "首次估计" if "Advance" in name else "官方发布")
        rows.append(event(metric, dt.date().isoformat(), title_zh, "BEA", checked,
                          at=dt.astimezone(timezone.utc).isoformat(), reference=reference))
    if not rows:
        if re.search(r'href="/news/schedule/next-year"[^>]*>\s*\d{4} schedule</a>\s*for upcoming releases', text, re.I):
            raise BeaNextYear("BEA directs readers to next year")
        raise ValueError("BEA calendar changed")
    return rows


def parse_fed_calendar(text, now):
    rows, checked = [], iso_time(now)[:10]
    parts = re.split(r"(\d{4}) FOMC Meetings", text)
    for i in range(1, len(parts), 2):
        year, body = int(parts[i]), parts[i+1]
        for block in re.split(r'<div class="[^"]*\bfomc-meeting(?:\s[^"]*)?"', body)[1:]:
            month = re.search(r'class="[^"]*\bfomc-meeting__month\b[^"]*">\s*<strong>(.*?)</strong>', block, re.S)
            days = re.search(r'class="fomc-meeting__date[^"]*">(.*?)</div>', block, re.S)
            if not month or not days:
                continue
            # Cross-month and unscheduled meetings are left for explicit verification.
            if plain(month[1]) not in calendar.month_name:
                continue
            numbers = re.fullmatch(r"(\d{1,2})(?:-(\d{1,2}))?(\*)?", re.sub(r"\s+", "", plain(days[1])))
            if not numbers:
                continue
            month_id = list(calendar.month_name).index(plain(month[1]))
            start = date(year, month_id, int(numbers[1])).isoformat()
            end = date(year, month_id, int(numbers[2] or numbers[1])).isoformat()
            rows.append(event("fomc", start, "FOMC 会议" + (" · 经济预测" if numbers[3] else ""),
                              "Federal Reserve", checked, end=end))
    if not rows:
        raise ValueError("FOMC calendar changed")
    return rows


def fed_release_month(now):
    return datetime.fromtimestamp(now, timezone.utc).astimezone(NY).date().replace(day=1)


def fed_release_url(month):
    return CALENDARS["fed_releases"].format(year=month.year, month=calendar.month_name[month.month])


def parse_fed_release_calendar(text, now):
    """Parse the Fed's published Eastern-clock release times, without deriving times from meeting ranges."""
    month = fed_release_month(now)
    month_title = f"{calendar.month_name[month.month]} {month.year}"
    headers = [plain(value) for value in re.findall(r"<h4\b[^>]*>(.*?)</h4>", text, re.S | re.I)]
    if month_title not in headers:
        raise ValueError("Unexpected Federal Reserve calendar month")
    section = re.search(r"<h4\b[^>]*>\s*FOMC Meetings\s*</h4>(.*?)(?=<h4\b|$)", text, re.S | re.I)
    if section is None:
        return []

    releases = {
        "FOMC Meeting": (("Fed Interest Rate Decision", "decision"), ("FOMC Statement", "statement")),
        "FOMC Press Conference": (("FOMC Press Conference", "press_conference"),),
        "FOMC Minutes": (("FOMC Meeting Minutes", "minutes"),),
    }
    rows = {}
    for card in re.split(r'<div class="[^"]*\bpanel-unstyled\b[^"]*">', section[1])[1:]:
        title = re.search(r'<div class="col-xs-7">\s*<p>(.*?)</p>', card, re.S)
        matches = releases.get(plain(title[1])) if title else None
        if not matches:
            continue
        stamp = re.search(r'<div class="col-xs-2">\s*<p>(\d{1,2}:\d{2})\s*([ap])\.m\.</p>', card, re.I)
        day = re.search(r'<div class="col-xs-3">\s*<p>\s*(\d{1,2})\s*</p>', card)
        if not day or not stamp:
            raise ValueError("Timed FOMC release markup changed")
        release_date = month.replace(day=int(day[1]))
        clock = datetime.strptime(f"{stamp[1]} {stamp[2].upper()}M", "%I:%M %p").time()
        at = datetime.combine(release_date, clock, NY).astimezone(timezone.utc).isoformat()
        url = fed_release_url(month)
        for name, subtype in matches:
            day_iso = release_date.isoformat()
            spec = CATALOG[name.casefold()]
            row = event("fomc", day_iso, spec["title"], "Federal Reserve", iso_time(now)[:10], at=at)
            identity = f"fed-release-{subtype}-{day_iso}"
            row.update(spec)
            row.update(id=identity, name=name, subtype=subtype, country="US",
                url=url, official_url=url, source="美联储官方月历", schedule_source="美联储官方月历",
                date_precision="minute", text_event=spec["basis"] == "文本事件", basis_status="identified",
                actual=None, previous=None, consensus=None, surprise=None, variants=[],
                note="美联储官方发布时间。公布值与市场预期分别核对。")
            if identity in rows and rows[identity]["at"] != at:
                raise ValueError("Conflicting FOMC release times")
            rows[identity] = row
    return sorted(rows.values(), key=lambda row: (row["at"], row["id"]))


def parse_fed_policy(text, now):
    """Official effective dates and stated bp changes, not sampled daily dates."""
    parts = re.split(r"<h4>\s*(\d{4})\s*</h4>", text)
    today = datetime.fromtimestamp(now, timezone.utc).date()
    rows = []
    for i in range(1, len(parts), 2):
        year = int(parts[i])
        if year < today.year-3 or year > today.year:
            continue
        table = TableRows(); table.feed(parts[i+1])
        for row in table.rows:
            if len(row) != 4 or row[0] == "Date":
                continue
            band = re.fullmatch(r"(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)", row[3])
            if not band or not re.fullmatch(r"\d+", row[1]) or not re.fullmatch(r"\d+", row[2]):
                raise ValueError("Official policy table basis changed")
            day = datetime.strptime(str(year)+" "+row[0], "%Y %B %d").date()
            low, high = float(band[1]), float(band[2])
            if not 0 <= low <= high <= 100 or day > today:
                raise ValueError("Invalid official policy observation")
            change = int(row[1])-int(row[2])
            rows.append({"id": "fed-policy-"+day.isoformat(), "metric": "fomc", "kind": "fed",
                "subtype": "policy_change", "date": day.isoformat(), "period": day.isoformat(), "at": None,
                "value": low, "upper": high, "change_bps": change, "symbols": [],
                "title": ("加息" if change > 0 else "降息" if change < 0 else "维持")+str(abs(change))+"bp",
                "source": "Federal Reserve", "url": CALENDARS["fed_policy"], "confirmation": "confirmed",
                "checkedOn": iso_time(now)[:10], "note": "官方生效日期，不是会议开始日。"})
    if len(rows) < 2 or len({r["date"] for r in rows}) != len(rows):
        raise ValueError("Incomplete official policy history")
    return sorted(rows, key=lambda r: r["date"])


PARSERS = {"bls": parse_bls_calendar, "bea": parse_bea_calendar, "fed": parse_fed_calendar,
           "fed_releases": parse_fed_release_calendar, "fed_policy": parse_fed_policy}


def shifted_month(day, amount):
    parsed = date.fromisoformat(day)
    index = parsed.year * 12 + parsed.month - 1 + amount
    return date(index // 12, index % 12 + 1, 1).isoformat()


def reading(records, symbol, label, mode="level", scale=1, unit="%", seasonal=None):
    source = records.get(symbol)
    if not source or not source.get("observations"):
        return None
    raw = dict(source["observations"])
    output = []
    for day, value in source["observations"]:
        if mode == "yoy":
            prior = raw.get(shifted_month(day, -12))
            value = (value / prior - 1) * 100 if prior and prior > 0 else None
        elif mode in {"mom", "delta"}:
            prior = raw.get(shifted_month(day, -1))
            value = (value / prior - 1) * 100 if mode == "mom" and prior and prior > 0 else (value-prior)*scale if mode == "delta" and prior is not None else None
        if finite(value):
            output.append({"period": day, "value": round(value, 4)})
    if not output:
        return None
    current, prior = output[-1], output[-2] if len(output) > 1 else None
    # Previous means the immediately preceding period, never a different year
    # after a gap. It is the current-vintage value, not an archived first release.
    stride = {"Monthly": 1, "Quarterly": 3}.get(source["frequency"])
    if prior and stride and prior["period"] != shifted_month(current["period"], -stride):
        prior = None
    result = {"id": symbol, "label": label, **current, "previous": prior,
            "unit": unit, "frequency": source["frequency"], "seasonal": seasonal,
            "history": output[-13:], "source_urls": [source["source_url"]],
            "provider_updated_at": source.get("provider_updated_at"), "fetched_at": source.get("fetched_at"),
            "latest_transform_missing": current["period"] != source["observations"][-1][0],
            "latest_observation_period": source["observations"][-1][0],
            "status": "stale" if source.get("retry_after") else "available",
            "vintage": "latest_revised", "method": mode}
    if symbol in DETAIL_SERIES:
        quarterly = source["frequency"] == "Quarterly"
        periods, stride = (DETAIL_QUARTERS, 3) if quarterly else (DETAIL_MONTHS, 1)
        # Older snapshots may start inside the requested range. Do not invent
        # missing bases beyond their actual coverage. Internal holes stay null.
        lag = {"yoy": 12, "mom": 1, "delta": 1}.get(mode, 0)
        first = shifted_month(source["observations"][0][0], lag)
        last = source["observations"][-1][0]
        values = {row["period"]: row["value"] for row in output}
        days = (shifted_month(last, -n * stride) for n in reversed(range(periods)))
        result["detail_history"] = [{"period": day, "value": values.get(day)} for day in days if day >= first]
    return result


def metrics_from(records, now):
    specs = {
        "cpi": [("CPIAUCNS", "CPI 同比", "yoy", 1, "%", "未季调"), ("CPILFENS", "核心 CPI 同比", "yoy", 1, "%", "未季调"),
                ("CPIAUCSL", "CPI 环比", "mom", 1, "%", "季调"), ("CPILFESL", "核心 CPI 环比", "mom", 1, "%", "季调")],
        "ppi": [("PPIFIS", "最终需求环比", "mom", 1, "%", "季调"),
                ("PPIFIS", "最终需求同比", "yoy", 1, "%", "季调")],
        "pce": [("PCEPI", "PCE 同比", "yoy", 1, "%", "季调"), ("PCEPILFE", "核心 PCE 同比", "yoy", 1, "%", "季调"),
                ("PCEPI", "PCE 环比", "mom", 1, "%", "季调"), ("PCEPILFE", "核心 PCE 环比", "mom", 1, "%", "季调")],
        "jobs": [("PAYEMS", "新增非农", "delta", .1, "万人", "季调"), ("UNRATE", "失业率", "level", 1, "%", "季调")],
        "claims": [("ICSA", "初请人数", "level", 1, "人", "季调"), ("IC4WSA", "四周均值", "level", 1, "人", "季调")],
        "gdp": [("A191RL1Q225SBEA", "实际 GDP", "level", 1, "%", "季调年化环比")],
        "retail": [("RSAFS", "零售及餐饮", "mom", 1, "%", "季调名义环比")],
    }
    result = {key: {"key": key, "readings": [r for args in values if (r := reading(records, *args))]}
              for key, values in specs.items()}
    # Keep existing YoY identifiers stable. Both transforms use the same saved indices.
    for item in result["pce"]["readings"]:
        if item["method"] == "mom":
            item["id"] += "_MOM"
    for item in result["ppi"]["readings"]:
        if item["method"] == "yoy":
            item["id"] += "_YOY"
    low, high = records.get("DFEDTARL"), records.get("DFEDTARU")
    bands = []
    if low and high and low.get("observations") and high.get("observations"):
        highs = dict(high["observations"])
        for day, value in low["observations"]:
            upper = highs.get(day)
            if upper is not None and value <= upper:
                # The first observed day of this band is retained; daily repetition
                # is not a new FOMC decision or a new effective date.
                band = {"period": day, "value": value, "upper": upper}
                if bands and bands[-1]["value"] == value and bands[-1]["upper"] == upper:
                    bands[-1]["last_observed"] = day
                else:
                    bands.append(band)
    result["fomc"] = {"key": "fomc", "readings": [{
        "id": "target_range", "label": "目标区间", **bands[-1],
        "previous": bands[-2] if len(bands) > 1 else None, "history": bands[-13:],
        "unit": "%", "frequency": "Daily", "seasonal": "政策目标区间；日期为样本内首次观察日，非决议日",
        "provider_updated_at": low.get("provider_updated_at"), "fetched_at": low.get("fetched_at"),
        "source_urls": [low["source_url"], high["source_url"]], "vintage": "latest_revised",
        "status": "stale" if low.get("retry_after") or high.get("retry_after") else "available",
    }] if bands else []}
    result["pmi"] = {"key": "pmi", "readings": [], "status": "not_connected", "reason": "尚未收录可核对的 PMI / ISM 发布值。"}
    for key, row in result.items():
        required = METRIC_SERIES[key]
        missing = [symbol for symbol in required if not records.get(symbol, {}).get("observations")]
        row["missing_series"] = missing
        if key != "pmi":
            stale = any(records[s].get("retry_after") for s in required if s in records)
            row["status"] = "partial" if missing and row["readings"] else "unavailable" if not row["readings"] else "stale" if stale else "available"
        row["consensus"] = None
    return result



def load_snapshot(path):
    try:
        value = json.loads(Path(path).read_text())
        return value if value.get("schema_version") == 2 and isinstance(value.get("releases"), list) else None
    except (OSError, ValueError, TypeError):
        return None


class MacroData:
    """Reads local/Redis/bundled snapshots; GET never contacts data providers."""
    def __init__(self, read=lambda key: None, clock=time.time, seed=None, local_path=None):
        self.read, self.clock, self.local_path = read, clock, local_path
        self.seed = seed if seed is not None else load_snapshot(Path(__file__).with_name("macro_snapshot.json")) or {}

    def get(self):
        local = load_snapshot(self.local_path) if self.local_path else None
        remote = self.read(KEY)
        candidates = [(source, value) for source, value in (("local", local), ("cloud", remote), ("bundled", self.seed))
                      if isinstance(value, dict) and value.get("schema_version") == 2 and isinstance(value.get("releases"), list)]
        source, record = max(candidates, key=lambda item: max(item[1].get("updated_at") or "", item[1].get("last_attempt_at") or ""),
                             default=("unavailable", {}))
        record = with_fed_release_seed(record, self.seed)
        metrics = metrics_from(record.get("series", {}), self.clock())
        policy = (record.get("calendars", {}).get("fed_policy") or self.seed.get("calendars", {}).get("fed_policy") or {}).get("events", [])
        reading_fed = metrics.get("fomc", {}).get("readings", [])
        if len(policy) >= 2 and reading_fed and (all(policy[-1].get(k) == reading_fed[0].get(k) for k in ("value", "upper"))
                or policy[-1]["period"] > reading_fed[0].get("last_observed", "")):
            reading_fed[0].update(period=policy[-1]["period"], previous=policy[-2], history=policy,
                value=policy[-1]["value"], upper=policy[-1]["upper"],
                policy_checked_on=policy[-1].get("checkedOn"),
                frequency="Policy", seasonal="官方公布的生效日期", vintage="official_policy_changes",
                change_bps=policy[-1]["change_bps"], source_urls=[CALENDARS["fed_policy"], *reading_fed[0]["source_urls"]])
        releases = [public_release(row) for row in releases_with_fed_schedule(record.get("releases", []), fed_releases(record))]
        # Calendar releases supplement missing groups. These are release-dated
        # values, never disguised as a reference month or a FRED series.
        for spec in CATALOG.values():
            key = spec["metric"]
            if metrics.get(key, {}).get("readings"):
                continue
            latest = {}
            for item in releases:
                if item["metric"] == key and item.get("actual") and item["basis_status"] == "identified":
                    latest[item["name"]] = item
            if latest:
                metrics[key] = {"key": key, "status": "available", "readings": [{
                    "id": item["id"], "label": item["title"], "value": item["actual"]["value"],
                    "unit": item["actual"]["unit"], "period": item["date"], "frequency": "Release",
                    "seasonal": item["basis"], "history": [{"period": r["date"], "value": r["actual"]["value"]} for r in releases if r["name"] == item["name"] and r.get("actual")],
                    "previous": {"value": item["previous"]["value"]} if item.get("previous") else None,
                    "source_urls": [item["url"], item["official_url"]], "fetched_at": item["fetched_at"],
                    "vintage": "calendar_release", "status": "available",
                } for item in latest.values()]}
        available = sum(bool(row.get("readings")) for row in metrics.values())
        official = [e for key, value in record.get("calendars", {}).items()
                    if key != "fed_releases" for e in value.get("events", [])]
        days = record.get("calendar_days", {})
        pending = [r for r in releases if r.get("at") and datetime.fromisoformat(r["at"]).timestamp() < self.clock() - 7200 and not r.get("actual") and r["basis_status"] == "identified" and not r["text_event"]]
        last_checked = record.get("last_checked_at")
        collection_stale = not last_checked or self.clock() - datetime.fromisoformat(last_checked).timestamp() > 2*86400
        return {"status": "available" if available else "unavailable", "schema_version": 2,
            "snapshot_source": source,
            "collection_status": "stale" if collection_stale else "checked",
            "updated_at": record.get("updated_at"), "last_checked_at": record.get("last_checked_at"),
            "last_attempt_at": record.get("last_attempt_at"),
            "collection_issues": record.get("collection_issues", {}),
            "available_metrics": available, "release_count": len(releases),
            "coverage": {"from": min(days, default=None), "to": max(days, default=None),
                "days": sorted(days), "pending_results": len(pending),
                "ambiguous_releases": sum(r["basis_status"] == "ambiguous" for r in releases)},
            "data": {"metrics": metrics, "events": official, "releases": releases, "policy_history": policy,
                "catalog": list({v["metric"]: v for v in CATALOG.values()}.values())}}


def create_macro_router(service):
    router = APIRouter()

    @router.get("/api/market/macro")
    def macro_snapshot(response: Response):
        response.headers["Cache-Control"] = "public, max-age=60"
        return service.get()

    return router
