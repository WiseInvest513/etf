"""Refresh public IPO snapshots, independently and atomically for each market."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urljoin, urlsplit
import argparse
import io
import json
import math
import os
import re
import tempfile

from bs4 import BeautifulSoup
import openpyxl
import pdfplumber
import requests

ROOT = Path(__file__).resolve().parents[2]
# auto_update.py runs all three collectors against an isolated working copy.
OUT = Path(os.environ["WISETICKS_IPO_WORKDIR"]) if os.environ.get("WISETICKS_IPO_WORKDIR") else ROOT / "public" / "ipo-data"
NASDAQ = "https://api.nasdaq.com/api/ipo/calendar"
NASDAQ_PAGE = "https://www.nasdaq.com/market-activity/ipos"
SEC_ROOT = "https://www.sec.gov/Archives/"
HKEX_PAGE = "https://www2.hkexnews.hk/New-Listings/New-Listing-Information/Main-Board?sc_lang=en"
HK_PROSPECTUSES = "https://www1.hkexnews.hk/search/predefineddoc.xhtml?lang=en&predefineddocuments=6"
HK_CN_PROSPECTUSES = "https://www1.hkexnews.hk/search/predefineddoc.xhtml?lang=zh&predefineddocuments=6"
HK_REPORT_ROOT = "https://www2.hkexnews.hk/-/media/HKEXnews/Homepage/New-Listings/New-Listing-Information/New-Listing-Report/"
CN_ENDPOINT = "https://datacenter-web.eastmoney.com/api/data/v1/get"
CN_PAGE = "https://data.eastmoney.com/xg/xg/default.html"
MARKETS = {"us": ("USD", "America/New_York"), "hk": ("HKD", "Asia/Hong_Kong"), "cn": ("CNY", "Asia/Shanghai")}


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def market_today(market):
    return datetime.now(ZoneInfo(MARKETS[market][1])).date().isoformat()


def clean(value):
    if value is None:
        return None
    value = " ".join(str(value).split())
    return value if value and value not in {"-", "--", "N/A", '"'} else None


def number(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        result = float(str(value).strip().replace(",", "").replace("$", "").rstrip("%"))
        return result if math.isfinite(result) else None
    except (ValueError, TypeError):
        return None


def day(value):
    if isinstance(value, (date, datetime)):
        return value.isoformat()[:10]
    text = clean(value)
    if not text:
        return None
    for pattern in ("%Y-%m-%d", "%m/%d/%Y", "%B %d, %Y"):
        try:
            return datetime.strptime(text[:10] if pattern == "%Y-%m-%d" else text, pattern).date().isoformat()
        except ValueError:
            pass
    return None


def compact(row):
    return {key: value for key, value in row.items() if value is not None and value != ""}


def fetch(url, params=None, timeout=24):
    user_agent = "WiseTicks IPO data research (https://www.wise-etf.com/)"
    headers = {"User-Agent": user_agent, "Accept": "application/json,text/html,*/*"}
    if "nasdaq.com" in url:
        headers.update({"User-Agent": "Mozilla/5.0 (compatible; WiseTicks IPO updater)", "Referer": NASDAQ_PAGE})
    response = requests.get(url, params=params, headers=headers, timeout=timeout)
    response.raise_for_status()
    return response


def source_error(context, error):
    print(f"[{context}] {type(error).__name__}: {error}")
    if isinstance(error, requests.RequestException):
        return f"{context}连接失败"
    return f"{context}暂未取得可核验数据"


def read_json(path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def atomic_write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.write("\n")
        tmp = Path(handle.name)
    try:
        tmp.chmod(0o644)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def status_for(row, today):
    if row.get("status") == "listed" and row.get("listingDate"):
        return "listed" if row["listingDate"] <= today else "unconfirmed"
    # A public expected date is not proof that an offering listed or priced.
    if row.get("status") == "priced" and (
        row.get("pricingDate") or row.get("filingDate") or row.get("pricingConfirmedByCategory")
    ):
        return "priced"
    if row.get("applyDate") and row.get("applyEndDate"):
        if row["applyDate"] <= today <= row["applyEndDate"]:
            return "subscription"
        if row["applyDate"] > today:
            return "upcoming"
        if row.get("expectedDateKind") == "listing" and row.get("expectedDate", "") >= today:
            return "upcoming"
        if row.get("expectedPricingDate", "") >= today:
            return "upcoming"
        return "unconfirmed"
    if row.get("expectedDate") and row["expectedDate"] >= today:
        return "upcoming"
    return "unconfirmed"


def cn_board(code, board):
    mapping = {"科创板": "科创板", "创业板": "创业板", "北交所": "北交所", "沪市主板": "沪市主板", "深市主板": "深市主板"}
    if board in mapping:
        return mapping[board]
    if code.startswith(("688", "689")):
        return "科创板"
    if code.startswith(("300", "301")):
        return "创业板"
    if code.startswith(("920", "83", "87", "43", "88")):
        return "北交所"
    if code.startswith(("600", "601", "603", "605")):
        return "沪市主板"
    if code.startswith(("000", "001", "002", "003")):
        return "深市主板"
    return None


def normalize_cn(row, today, retrieved=None):
    code = str(row.get("code", row.get("SECURITY_CODE", "")))
    name = clean(row.get("name", row.get("SECURITY_NAME_ABBR", row.get("SECURITY_NAME"))))
    if not re.fullmatch(r"\d{6}", code) or not name:
        return None
    def field(old, new):
        return row.get(old, row.get(new))
    apply = day(field("applyDate", "APPLY_DATE"))
    listing = day(field("listingDate", "LISTING_DATE"))
    price = number(field("issuePrice", "ISSUE_PRICE"))
    shares_wan = number(field("issueSharesWan", "TOTAL_ISSUE_NUM"))
    board = cn_board(code, field("board", "MARKET_TYPE_NEW") or row.get("MARKET_TYPE"))
    result = compact({
        "id": code, "symbol": code, "name": name, "fullName": clean(field("fullName", "ORG_NAME")),
        "exchange": clean(field("market", "TRADE_MARKET")), "board": board,
        "status": "listed" if listing and listing <= today else "unconfirmed",
        "listingDate": listing if listing and listing <= today else None,
        "expectedDate": listing if listing and listing > today else None,
        "expectedDateKind": "listing" if listing and listing > today else None,
        "applyDate": apply, "applyEndDate": apply,
        "applyCode": clean(field("applyCode", "APPLY_CODE")),
        "price": price, "currency": "CNY",
        "sharesOffered": round(shares_wan * 10000) if shares_wan is not None else None,
        "firstDayGain": number(field("firstDayGain", "LD_CLOSE_CHANGE")) if listing and listing <= today else None,
        "firstDayOpenPremium": number(field("firstDayOpenPremium", "LD_OPEN_PREMIUM")) if listing and listing <= today else None,
        "ballotRate": number(field("ballotRate", "ONLINE_ISSUE_LWR")),
        "subscriptionMultiple": number(field("subscriptionMultiple", "ONLINE_ES_MULTIPLE")),
        "issuePE": number(field("issuePE", "AFTER_ISSUE_PE")),
        "industryPE": number(field("industryPE", "INDUSTRY_PE_NEW")),
        "mainBusiness": clean(field("mainBusiness", "MAIN_BUSINESS")),
        "underwriter": clean(field("underwriter", "UNDERWRITER_NAME")),
        "source": "东方财富数据中心（沪深北交易所公开数据聚合）",
        "sourceUrl": CN_PAGE, "sourceKind": "aggregated", "retrievedAt": retrieved,
    })
    result["status"] = status_for(result, today)
    return result


def refresh_cn(today, retrieved):
    params = {"reportName": "RPTA_APP_IPOAPPLY", "columns": "ALL", "pageNumber": "1", "pageSize": "500",
              "sortColumns": "APPLY_DATE,SECURITY_CODE", "sortTypes": "-1,-1", "source": "WEB", "client": "WEB"}
    rows = fetch(CN_ENDPOINT, params).json().get("result", {}).get("data")
    if not isinstance(rows, list) or not rows:
        raise ValueError("东方财富未返回可用 IPO 记录")
    records = [record for row in rows if (record := normalize_cn(row, today, retrieved))]
    if len(records) < max(1, len(rows) * 0.8):
        raise ValueError("A 股 IPO 字段完整性异常")
    return records, "东方财富数据中心", CN_PAGE, []


def extract_prices(value):
    text = clean(value)
    if not text:
        return None, None
    values = [number(item) for item in re.findall(r"\d+(?:\.\d+)?", text.replace(",", ""))]
    return (min(values), max(values)) if 0 < len(values) <= 2 else (None, None)


def normalize_nasdaq(row, status, today, retrieved=None):
    identifier = clean(row.get("dealID", row.get("id")))
    name = clean(row.get("companyName"))
    if not identifier or not name or not re.fullmatch(r"[A-Za-z0-9_-]+", identifier):
        return None
    priced_date = day(row.get("pricedDate")) if status == "priced" else None
    expected = day(row.get("expectedPriceDate", row.get("expectedDate")))
    if priced_date and priced_date > today:
        expected, priced_date = priced_date, None
    low, high = extract_prices(row.get("proposedSharePrice"))
    if not low:
        low, high = number(row.get("priceLow")), number(row.get("priceHigh"))
    symbol = clean(row.get("proposedTickerSymbol", row.get("symbol")))
    if symbol and symbol.upper() in {"TBD", "NA", "N/A", "TO BE DETERMINED", "PENDING", "NONE"}:
        symbol = None
    explicit_price = low is not None and low > 0 and low == high
    # A priced bucket supports an already priced fixed offer. Its expectedPriceDate
    # (and the legacy merged expectedDate) never becomes an actual pricing date.
    category_confirms_price = status == "priced" and bool(symbol) and explicit_price and (not expected or expected <= today)
    confirmed_price = bool(symbol) and (bool(priced_date) or category_confirms_price)
    return compact({
        "id": identifier, "symbol": symbol, "name": name, "exchange": clean(row.get("proposedExchange", row.get("exchange"))),
        "status": "priced" if confirmed_price else "upcoming" if expected and expected >= today else "unconfirmed",
        "pricingDate": priced_date if confirmed_price else None, "expectedDate": expected, "expectedDateKind": "pricing" if expected else None,
        "pricingConfirmedByCategory": True if category_confirms_price and not priced_date else None,
        "priceLow": low, "priceHigh": high, "price": low if confirmed_price and explicit_price else None,
        "currency": "USD", "sharesOffered": number(row.get("sharesOffered")),
        "offerAmount": number(row.get("dollarValueOfSharesOffered")) if retrieved else None,
        "source": "Nasdaq IPO Calendar / EDGAR Online", "sourceUrl": NASDAQ_PAGE,
        "sourceKind": "aggregated", "retrievedAt": retrieved,
    })


MONTH_DAY = r"([A-Z][a-z]+\s+\d{1,2},\s+\d{4})"


def parse_sec_ipo(raw, company, source_url, filed, retrieved):
    first_doc = re.search(r"<DOCUMENT>(.*?)</DOCUMENT>", raw, re.S | re.I)
    if not first_doc:
        return None
    cover = clean(BeautifulSoup(first_doc.group(1)[:650000], "html.parser").get_text(" "))[:30000]
    if not re.search(r"\b(?:this is|is an|is the)\s+(?:the\s+|an\s+)?initial public offering\b", cover[:3500], re.I):
        return None
    # Only use clearly stated cover-page terms. 424B4 alone also covers follow-on offerings.
    price_match = re.search(r"initial public offering price.{0,100}?is\s+\$([\d.]+)\s+per\s+(share|unit)", cover[:5000], re.I)
    if not price_match:
        price_match = re.search(r"Each unit has an offering price of\s+\$([\d.]+)", cover[:5000], re.I)
    symbol_match = re.search(r"under\s+the\s+(?:trading\s+)?symbol\s+[“\"]([A-Z][A-Z0-9 .-]{0,10}?)[. ”\"]", cover)
    # Look for complete quoted symbols, including a distinct SPAC unit class.
    symbol_match = re.search(r"under\s+the\s+(?:trading\s+)?symbol\s+[“\"]([A-Z][A-Z0-9 .-]{0,10}?)[”\"]", cover) or symbol_match
    if not price_match or not symbol_match:
        return None
    price = number(price_match[1])
    if not price or price <= 0:
        return None
    symbol = symbol_match[1].strip().rstrip(".").replace(" ", "")
    if not re.fullmatch(r"[A-Z][A-Z0-9.-]{0,9}", symbol):
        return None
    exchange_match = re.search(r"(Nasdaq Global Select Market|Nasdaq Global Market|Nasdaq Capital Market|New York Stock Exchange|NYSE American)", cover, re.I)
    quantity_match = re.search(r"(?:initial public offering of\s+)?([\d,]+)\s+(shares of (?:common stock|ordinary shares)|units)\b", cover[:3500], re.I)
    quantity = number(quantity_match[1]) if quantity_match else None
    prospectus_date = re.search(r"(?:date of this prospectus is|prospectus is dated)\s+" + MONTH_DAY, cover, re.I)
    expected_listing = re.search(r"(?:begin trading|commence trading)\s+on\s+" + MONTH_DAY, cover, re.I)
    id_value = source_url.split("/")[-1].removesuffix(".txt")
    return compact({
        "id": "sec-" + id_value, "symbol": symbol, "name": company,
        "status": "priced", "price": price, "currency": "USD", "sharesOffered": quantity,
        "securityType": "SPAC unit" if re.search(r"blank check company", cover[:3500], re.I) else None,
        "exchange": exchange_match[1] if exchange_match else None,
        "prospectusDate": day(prospectus_date[1]) if prospectus_date else None,
        "filingDate": filed, "expectedDate": day(expected_listing[1]) if expected_listing else None,
        "expectedDateKind": "listing" if expected_listing else None,
        "source": "SEC EDGAR 最终招股说明书（Form 424B4）", "sourceUrl": source_url, "sourceKind": "official", "retrievedAt": retrieved,
    })


def refresh_sec(today, retrieved):
    start = date.fromisoformat(today)
    candidates = []
    for i in range(1, 8):
        date_value = start - timedelta(days=i)
        if date_value.weekday() > 4:
            continue
        quarter = (date_value.month - 1) // 3 + 1
        url = f"{SEC_ROOT}edgar/daily-index/{date_value.year}/QTR{quarter}/master.{date_value:%Y%m%d}.idx"
        try:
            raw = fetch(url, timeout=15).text
        except requests.RequestException as error:
            print(f"[US SEC index] {date_value}: {error}")
            continue
        for line in raw.splitlines():
            fields = line.split("|")
            if len(fields) == 5 and fields[2] == "424B4" and fields[4].startswith("edgar/data/"):
                candidates.append((fields[1], urljoin(SEC_ROOT, fields[4]), date_value.isoformat()))
    records = []
    for company, source_url, filed in candidates[:35]:
        try:
            record = parse_sec_ipo(fetch(source_url, timeout=20).text, company, source_url, filed, retrieved)
            if record:
                records.append(record)
        except Exception as error:
            print(f"[US SEC filing] {company}: {error}")
    if not records:
        raise ValueError("SEC 未核实到含明确 IPO 条款的最终招股书")
    return records


def refresh_us(today, retrieved):
    current = date.fromisoformat(today)
    months = {current.strftime("%Y-%m"), (current.replace(day=1) - timedelta(days=1)).strftime("%Y-%m"),
              (current.replace(day=28) + timedelta(days=8)).strftime("%Y-%m")}
    records = []
    warnings = []
    for month in sorted(months):
        try:
            data = fetch(NASDAQ, {"date": month}, timeout=12).json().get("data")
            if not isinstance(data, dict) or not {"priced", "upcoming"}.intersection(data):
                raise ValueError("Nasdaq 返回结构异常")
            for status, rows in (("priced", (data.get("priced") or {}).get("rows") or []),
                                 ("upcoming", ((data.get("upcoming") or {}).get("upcomingTable") or {}).get("rows") or [])):
                records.extend(record for row in rows if (record := normalize_nasdaq(row, status, today, retrieved)))
        except Exception as error:
            warnings.append(source_error(f"Nasdaq {month} ", error))
    if not records or warnings:
        try:
            records.extend(refresh_sec(today, retrieved))
            warnings.append("SEC 最终招股说明书补充定价记录，未确认上市或完整未来日历")
        except Exception as error:
            warnings.append(source_error("SEC 最终招股书", error))
    if not records:
        raise ValueError("；".join(warnings) or "Nasdaq 当期有效记录为空")
    return records, "Nasdaq IPO Calendar / SEC EDGAR", NASDAQ_PAGE, warnings


def hk_code(value):
    text = str(value).strip()
    return text.zfill(5) if re.fullmatch(r"\d{1,5}", text) else None


def parse_hk_report(content, url, board, today, retrieved):
    sheet = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True).active
    rows = list(sheet.values)
    records = []
    if board == "主板":
        if not any("Date of Listing" in str(row[4]) for row in rows[:10] if len(row) > 4):
            raise ValueError("港交所主板上市报告表头变化")
        for index, row in enumerate(rows):
            if len(row) < 11 or not isinstance(row[0], int):
                continue
            code, name, listed = hk_code(row[1]), clean(row[2]), day(row[4])
            price = number(row[9])
            if not code or not name or not listed or listed > today or not price or price <= 0:
                continue
            # Main Board splits funds raised by offering tranches. Sum only matching explicit numeric tranches.
            proceeds = number(row[8])
            following = rows[index + 1] if index + 1 < len(rows) else ()
            if len(following) > 10 and following[1] == '"' and number(following[9]) == price:
                proceeds2 = number(following[8])
                if proceeds is not None and proceeds2 is not None:
                    proceeds += proceeds2
            records.append(compact({"id": code, "symbol": code, "name": name, "status": "listed", "listingDate": listed,
                "prospectusDate": day(row[3]), "price": price, "currency": "HKD", "offerAmount": proceeds,
                "exchange": "HKEX", "board": board, "underwriter": clean(row[5]), "source": "港交所新上市报告",
                "sourceUrl": url, "sourceKind": "official", "retrievedAt": retrieved}))
    else:
        if not any("New listings" in str(row[0]).lower().capitalize() for row in rows[:10]):
            # Some reports use differing capitalization/leading bullets.
            if not any("new listings" in str(row[0]).lower() for row in rows[:10]):
                raise ValueError("港交所 GEM 上市报告表头变化")
        for row in rows:
            if len(row) < 22 or not isinstance(row[0], (date, datetime)):
                continue
            listed, code, price = day(row[0]), hk_code(row[1]), number(row[5])
            name, method = clean(row[2]), clean(row[17])
            if not code or not name or not listed or listed > today or not price or price <= 0:
                continue
            if method and not re.search("offer|placing|subscription", method, re.I):
                continue
            records.append(compact({"id": code, "symbol": code, "name": name, "status": "listed", "listingDate": listed,
                "price": price, "currency": "HKD", "offerAmount": number(row[9]), "subscriptionMultiple": number(row[7]),
                "industry": clean(row[14]), "exchange": "HKEX", "board": board, "underwriter": clean(row[19]),
                "source": "港交所 GEM 新上市报告", "sourceUrl": url, "sourceKind": "official", "retrievedAt": retrieved}))
    if not records:
        raise ValueError(f"港交所 {board} 上市报告无可核实的 IPO")
    return records


def parse_hk_prospectus_list(content):
    rows = []
    for tr in BeautifulSoup(content, "html.parser").find_all("tr"):
        code = tr.select_one(".stock-short-code")
        name = tr.select_one(".stock-short-name")
        anchor = tr.select_one(".doc-link a[href$='.pdf']")
        headline = tr.select_one(".headline")
        if not code or not name or not anchor or not headline:
            continue
        if not re.search(r"Offer for (Subscription|Sale)|發售以供(認購|出售)", headline.get_text(" "), re.I):
            continue
        # Extract literal cell values without the hidden mobile labels.
        for cell in (code, name):
            for child in cell.select(".mobile-list-heading"):
                child.extract()
        identifier = hk_code(code.get_text(strip=True))
        if identifier:
            rows.append((identifier, name.get_text(" ", strip=True), urljoin(HK_PROSPECTUSES, anchor["href"])))
    return rows


def parse_hk_prospectus(content, document, name, today, retrieved):
    code, english_name, url = document
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        text = "\n".join(page.extract_text() or "" for page in pdf.pages[:9])
    squashed = re.sub(r"\s+", "", text)
    high_match = re.search(r"(?:MaximumOfferPrice:|OfferPricewillnotbemorethan)HK\$([\d.]+)", squashed, re.I)
    fixed_match = re.search(r"OfferPrice:HK\$([\d.]+)", squashed, re.I)
    low_match = re.search(r"notlessthanHK\$([\d.]+)", squashed, re.I)
    def val(match):
        return number(match[1]) if match else None
    high = val(high_match or fixed_match)
    low = val(low_match) if high_match else high
    shares_match = re.search(r"NumberofOfferSharesunder\s*:([\d,]+)", squashed, re.I)
    lot_match = re.search(r"minimumof([\d,]+)(?:HongKong)?OfferShares", squashed, re.I)
    board_lot_match = re.search(r"boardlots?of([\d,]+)(?:H|Offer|ordinary)?Shares", squashed, re.I)
    # The timetable may span more than one page, with a label followed by the date on the next line.
    def timetable(label):
        match = re.search(label + r".{0,300}?" + MONTH_DAY, text, re.I | re.S)
        return day(match[1]) if match else None
    apply_start = timetable(r"Hong Kong Public Offering (?:commences|opens)")
    apply_end = timetable(r"Application lists for the Hong Kong Public Offering close")
    pricing = timetable(r"Expected Price Determination Date")
    listing = timetable(r"Dealings in (?:our |the )?(?:H Shares|Shares|Offer Shares|our Shares).{0,85}?(?:commence|begin)")
    if not listing:
        listing = timetable(r"Dealings in (?:our |the )?.{0,45}?Shares expected to commence")
    row = compact({"id": code, "symbol": code, "name": name or english_name, "status": "unconfirmed",
        "applyDate": apply_start, "applyEndDate": apply_end, "expectedPricingDate": pricing,
        "expectedDate": listing, "expectedDateKind": "listing" if listing else None,
        "priceLow": low, "priceHigh": high, "sharesOffered": val(shares_match),
        "lotSize": val(board_lot_match), "minApplicationShares": val(lot_match),
        "lotSizeBasis": "招股章程每手股数" if board_lot_match else "招股章程最低申请股数" if lot_match else None,
        "currency": "HKD", "exchange": "HKEX", "source": "港交所全球发售招股章程", "sourceUrl": url,
        "sourceKind": "official", "retrievedAt": retrieved})
    if not apply_start or not apply_end or not listing or not high:
        raise ValueError(f"{code} 招股章程未能完整解析关键日期和报价")
    row["status"] = status_for(row, today)
    return row


def parse_hk_daily_closes(content, quote_date):
    text = content.decode("iso-8859-1")
    expected = date.fromisoformat(quote_date).strftime("%d %b %Y").upper()
    if not re.search(r"DATE:\s+" + re.escape(expected), text[:1500], re.I):
        raise ValueError("港交所日行情文件日期不符")
    section = re.search(r'<a\s+name\s*=\s*"quotations">QUOTATIONS</a>(.*?)<a\s+name\s*=\s*"sales_all">', text, re.I | re.S)
    if not section or "PRV.CLO./" not in section[1][:300] or "CLOSING" not in section[1][:300]:
        raise ValueError("港交所日行情报价列无法核对")
    # A suspended security has no second line. Keep each match on its own
    # two rows and require a decimal quote so the next stock code cannot match.
    pattern = (r"^[ \t]*\*?[ \t]*(\d{1,5})[ \t]+[^\r\n]{1,55}?[ \t]+HKD[ \t]+"
               r"(?![ \t]*TRADING SUSPENDED)[^\r\n]+\r?\n[ \t]+(\d+\.\d+)[ \t]+")
    values = {}
    for match in re.finditer(pattern, section[1], re.M):
        close = number(match[2])
        if close and close > 0:
            values[match[1].zfill(5)] = close
    if not values:
        raise ValueError("港交所日行情没有可用港元收盘价格")
    return values


def hk_quote_url(quote_date):
    formatted = date.fromisoformat(quote_date).strftime("%y%m%d")
    return f"https://www.hkex.com.hk/eng/stat/smstat/dayquot/d{formatted}e.htm"


def enrich_hk_closes(records, quote_date, content=None):
    url = hk_quote_url(quote_date)
    values = parse_hk_daily_closes(content if content is not None else fetch(url, timeout=45).content, quote_date)
    count = 0
    for row in records:
        if row.get("status") != "listed" or row.get("listingDate", "") > quote_date:
            continue
        close = values.get(row["symbol"])
        if not close:
            continue
        if row["listingDate"] == quote_date and row.get("price"):
            row.update({"firstDayClose": close, "firstDayGain": round((close / row["price"] - 1) * 100, 6),
                        "firstDayAsOf": quote_date, "firstDaySourceUrl": url})
        if quote_date >= row.get("latestPriceAsOf", ""):
            row.update({"latestPrice": close, "latestPriceAsOf": quote_date, "latestPriceSourceUrl": url})
        count += 1
    print(f"[HK quote] {quote_date}, matched {count} listed securities")


def refresh_hk(today, retrieved, prior):
    records = []
    warnings = []
    year = int(today[:4])
    # Current official listing reports; fetch the previous year to seed the history once.
    years = [year, year - 1] if not any(str(row.get("listingDate", "")).startswith(str(year-1)) for row in prior) else [year]
    for report_year in years:
        for board, path in (("主板", f"Main/NLR{report_year}_Eng.xlsx"), ("GEM", f"GEM/e_newlistings{report_year}.xlsx")):
            url = HK_REPORT_ROOT + path
            try:
                records.extend(parse_hk_report(fetch(url).content, url, board, today, retrieved))
            except Exception as error:
                warnings.append(source_error(f"{report_year} {board}上市报告", error))
    try:
        documents = parse_hk_prospectus_list(fetch(HK_PROSPECTUSES).text)
        names = {code: name for code, name, _ in parse_hk_prospectus_list(fetch(HK_CN_PROSPECTUSES).text)}
        # Keep PDF network work limited to the recent public list.
        for document in documents[:15]:
            try:
                records.append(parse_hk_prospectus(fetch(document[2], timeout=40).content, document, names.get(document[0]), today, retrieved))
            except Exception as error:
                warnings.append(source_error(f"港股招股 {document[0]} ", error))
        if not documents:
            warnings.append("港交所近期招股文件未返回可核对记录")
    except Exception as error:
        warnings.append(source_error("港交所招股文件", error))
    if not records:
        raise ValueError("；".join(warnings))
    # One completed market date plus at most one unresolved recent first-day date.
    yesterday = date.fromisoformat(today) - timedelta(days=1)
    while yesterday.weekday() >= 5:
        yesterday -= timedelta(days=1)
    quote_dates = [yesterday.isoformat()]
    known_performance = {row["id"] for row in prior if row.get("firstDayAsOf")}
    unresolved = sorted({row["listingDate"] for row in records if row.get("listingDate") and
                         (date.fromisoformat(today) - date.fromisoformat(row["listingDate"])).days in range(1, 46)
                         and row["id"] not in known_performance and row["listingDate"] != quote_dates[0]}, reverse=True)
    if unresolved:
        quote_dates.append(unresolved[0])
    for quote_date in quote_dates:
        try:
            enrich_hk_closes(records, quote_date)
        except Exception as error:
            # Quotation availability is independent of a successful issuance-calendar refresh.
            source_error(f"港交所日行情 {quote_date}", error)
    return records, "港交所上市报告及招股章程", HKEX_PAGE, warnings


def normalize_state(record, today):
    item = dict(record)
    if item.get("status") == "priced" and item.get("filingDate"):
        return item
    item["status"] = status_for(item, today)
    return item


CN_PRESERVED_FIELDS = (
    "listingDate", "applyDate", "applyEndDate", "applyCode", "price", "sharesOffered",
    "firstDayGain", "firstDayOpenPremium", "ballotRate", "subscriptionMultiple",
    "issuePE", "industryPE", "mainBusiness", "underwriter", "exchange", "board", "fullName",
)


def has_issuance_evidence(row):
    """A partial calendar refresh must not erase a previously documented issuance."""
    dates = ("expectedDate", "applyDate", "applyEndDate", "pricingDate", "expectedPricingDate",
             "filingDate", "prospectusDate", "listingDate")
    terms = ("price", "priceLow", "priceHigh", "sharesOffered", "offerAmount", "lotSize", "minApplicationShares")
    results = day(row.get("listingDate")) and (
        any(number(row.get(key)) is not None for key in ("firstDayGain", "subscriptionMultiple", "ballotRate"))
        or ((number(row.get("latestPrice")) or 0) > 0 and day(row.get("latestPriceAsOf")))
    )
    symbol = str(row.get("symbol") or "").strip().upper()
    patterns = {"CNY": r"(?!000000)[0-9]{6}", "HKD": r"(?!00000)[0-9]{5}", "USD": r"[A-Z][A-Z0-9.'-]{0,14}"}
    if not re.fullmatch(patterns.get(row.get("currency"), r"(?!)"), symbol) or symbol in {
        "TBD", "TBA", "UNKNOWN", "PENDING", "NONE", "NULL", "N.A.", "NAN"
    }:
        return False
    url = urlsplit(row.get("sourceUrl") or "")
    return (bool(clean(row.get("name")) and row.get("source") and url.scheme in {"http", "https"}
                 and url.hostname and not url.username and not url.password)
            and any(day(row.get(key)) for key in dates)
            and (any((number(row.get(key)) or 0) > 0 for key in terms) or bool(results)))


def merge_records(prior, incoming, today, warnings=None):
    # Do not infer listing from pricing or from an expired expected date.
    warnings = warnings if warnings is not None else []
    merged = {row["id"]: normalize_state(row, today) for row in prior}
    retained_count = 0
    conflicting_count = 0
    for incoming_row in incoming:
        row = dict(incoming_row)
        old = merged.get(row["id"], {})
        if old.get("status") == "listed" and row["status"] != "listed":
            if row.get("currency") == "CNY":
                conflicting_count += 1
            continue
        if old and row.get("currency") == "CNY":
            # The same code can theoretically return a different issuer or listing.
            # Do not blend old financial facts into a different issuance.
            same_listing = bool(old.get("listingDate")) and old.get("listingDate") == row.get("listingDate")
            if (old.get("name") != row.get("name") and not same_listing) or (
                old.get("listingDate") and row.get("listingDate") and old["listingDate"] != row["listingDate"]
            ):
                conflicting_count += 1
                continue
            old_retained = old.get("retainedFields") or {}
            retained = {}
            for field in CN_PRESERVED_FIELDS:
                if field not in row and old.get(field) is not None:
                    row[field] = old[field]
                    retained[field] = old_retained.get(field, old.get("retrievedAt"))
            if retained:
                row["retainedFields"] = retained
                retained_count += 1
        # Retain historical, explicitly disclosed subscription terms when the exchange
        # later confirms the listing in its report. Point to the original disclosure.
        if row.get("exchange") == "HKEX" and row.get("status") == "listed":
            prospectus = old.get("prospectusSourceUrl")
            if not prospectus and old.get("source") == "港交所全球发售招股章程":
                prospectus = old.get("sourceUrl")
            if prospectus:
                for field in ("applyDate", "applyEndDate", "expectedPricingDate", "priceLow", "priceHigh",
                              "lotSize", "lotSizeBasis", "minApplicationShares", "sharesOffered"):
                    if field in old and field not in row:
                        row[field] = old[field]
                row["prospectusSourceUrl"] = prospectus
            for field in ("firstDayClose", "firstDayGain", "firstDayAsOf", "firstDaySourceUrl"):
                if field in old and field not in row:
                    row[field] = old[field]
            if old.get("latestPriceAsOf", "") > row.get("latestPriceAsOf", ""):
                for field in ("latestPrice", "latestPriceAsOf", "latestPriceSourceUrl"):
                    if field in old:
                        row[field] = old[field]
        # Keep the coherent, dated disclosure instead of mixing offers or presenting
        # superseded estimates as confirmed terms. The previous status was aged above.
        if old and has_issuance_evidence(old) and not has_issuance_evidence(row):
            warnings.append(f"发行资料 {row['id']} 缺少关键字段，保留上次完整记录")
            continue
        same_fields = {key: value for key, value in row.items() if key not in {"retrievedAt", "updatedAt"}}
        old_fields = {key: value for key, value in old.items() if key not in {"retrievedAt", "updatedAt"}}
        merged[row["id"]] = dict(row)
        if same_fields == old_fields and old.get("updatedAt"):
            merged[row["id"]]["updatedAt"] = old["updatedAt"]
        elif same_fields != old_fields and row.get("retrievedAt"):
            merged[row["id"]]["updatedAt"] = row["retrievedAt"]
    if retained_count:
        warnings.append(f"A 股 {retained_count} 条发行资料存在字段缺失，沿用可核实旧值")
    if conflicting_count:
        warnings.append(f"A 股 {conflicting_count} 条发行身份或上市状态不完整，暂保留旧资料")
    return sorted(merged.values(), key=lambda row: row.get("listingDate") or row.get("expectedDate") or row.get("applyDate") or row.get("pricingDate") or row.get("filingDate") or "", reverse=True)


def coverage_warnings(market, prior, incoming, today):
    """Detect unexpectedly small input even when upstream reports a successful HTTP response."""
    if market == "cn" and len(prior) >= 50:
        minimum = min(400, math.floor(len(prior) * 0.8))
        incoming_count = len({row["id"] for row in incoming})
        if incoming_count < minimum:
            return [f"A 股仅收到 {incoming_count} 条，近期覆盖异常缩减，保留已有资料"]
    if market == "hk":
        year = today[:4]
        count = lambda records: len({row["id"] for row in records if row.get("status") == "listed" and
                                     row.get("listingDate", "").startswith(year)})
        old_count, new_count = count(prior), count(incoming)
        if old_count >= 10 and new_count < old_count * 0.8:
            return [f"港股当年上市报告仅返回 {new_count} 条，原有 {old_count} 条已保留"]
    return []


def validate_snapshot(data, market):
    if not isinstance(data, dict) or data.get("market") != market or data.get("status") not in {"ok", "stale", "unavailable"}:
        raise ValueError(f"{market} 快照的市场或状态无效")
    records = data.get("records")
    if not isinstance(records, list) or (data["status"] == "ok" and not records):
        raise ValueError(f"{market} IPO 记录列表无效")
    if data["status"] in {"stale", "unavailable"} and not data.get("warning"):
        raise ValueError(f"{market} 快照缺少失败原因")
    ids = set()
    for row in records:
        identifier = row.get("id", "")
        if not isinstance(identifier, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", identifier) or identifier in ids:
            raise ValueError(f"{market} IPO 记录标识重复或无效")
        ids.add(identifier)
        if not clean(row.get("name")) or not str(row.get("sourceUrl", "")).startswith("https://"):
            raise ValueError(f"{market}/{identifier} 缺少来源或公司名称")
        if row.get("currency") != MARKETS[market][0]:
            raise ValueError(f"{market}/{identifier} 币种无效")
        if row.get("status") not in {"upcoming", "subscription", "priced", "listed", "unconfirmed"}:
            raise ValueError(f"{market}/{identifier} 状态无效")
        if row["status"] == "listed" and not day(row.get("listingDate")):
            raise ValueError(f"{market}/{identifier} 已上市记录缺少实际日期")
        if row["status"] == "priced" and (not clean(row.get("symbol")) or str(row["symbol"]).upper() == "TBD"):
            raise ValueError(f"{market}/{identifier} 已定价记录缺少证券代码")
        if market == "hk" and row.get("firstDayGain") is not None:
            date_label = row.get("firstDayAsOf")
            if (row.get("status") != "listed" or not date_label or date_label != row.get("listingDate")
                    or row.get("firstDaySourceUrl") != hk_quote_url(date_label)
                    or not row.get("firstDayClose") or not row.get("price")
                    or abs(row["firstDayGain"] - (row["firstDayClose"] / row["price"] - 1) * 100) > .000001):
                raise ValueError(f"{market}/{identifier} 首日行情与上市日期、来源或发行价不符")
        if row.get("latestPrice") is not None and (not day(row.get("latestPriceAsOf")) or not row.get("latestPriceSourceUrl")):
            raise ValueError(f"{market}/{identifier} 最新收盘价缺少日期或来源")


def seed_archive(source, output=OUT):
    """One-time import of legacy sourced records; never import mock-data or unknown-source history."""
    root = Path(source) / "lib"
    us = read_json(root / "us-ipo-snapshot.json")
    us_rows = [r for row in us["records"] if (r := normalize_nasdaq(row, row["status"], market_today("us"), us.get("updatedAt")))]
    cn_rows = [r for row in read_json(root / "cn-ipo-snapshot.json") if (r := normalize_cn(row, market_today("cn")))]
    hk_rows = []
    for row in read_json(root / "hk-history-snapshot.json"):
        if not row.get("sourceUrl") or not row.get("source"):
            continue
        identifier = hk_code(row["code"])
        # Old history was moved from prospectuses by date alone. Carry it as a dated expectation.
        if identifier:
            hk_rows.append(compact({"id": identifier, "symbol": identifier, "name": row["name"], "status": "unconfirmed",
                "expectedDate": day(row.get("listingDate")), "expectedDateKind": "listing", "currency": "HKD",
                "exchange": "HKEX", "source": row["source"], "sourceUrl": row["sourceUrl"], "sourceKind": "official"}))
    for market, records, source_name, url, updated in (("us", us_rows, us["source"], NASDAQ_PAGE, us.get("updatedAt")),
            ("hk", hk_rows, "历史港交所招股文件", HKEX_PAGE, None), ("cn", cn_rows, "东方财富数据中心", CN_PAGE, None)):
        path = output / f"{market}.json"
        if not path.exists():
            atomic_write(path, {"market": market, "source": source_name, "sourceUrl": url, "updatedAt": updated,
                "status": "stale", "records": records, "warning": "迁入历史快照，等待独立刷新"})
            print(f"[{market.upper()} seed] {len(records)} sourced archive rows")


def refresh_market(market, output):
    path = output / f"{market}.json"
    previous = read_json(path, {"market": market, "source": "", "sourceUrl": "", "updatedAt": None, "records": []})
    today, attempted = market_today(market), now()
    try:
        if market == "us":
            rows, source, url, warnings = refresh_us(today, attempted)
        elif market == "hk":
            rows, source, url, warnings = refresh_hk(today, attempted, previous["records"])
        else:
            rows, source, url, warnings = refresh_cn(today, attempted)
        if not rows:
            raise ValueError("无有效记录，保留上一份快照")
        warnings.extend(coverage_warnings(market, previous["records"], rows, today))
        records = merge_records(previous["records"], rows, today, warnings)
        last_success = previous.get("updatedAt") if warnings else attempted
        snapshot = {"market": market, "source": source, "sourceUrl": url, "updatedAt": last_success, "attemptedAt": attempted,
                    "status": "stale" if warnings else "ok", "records": records}
        if warnings:
            snapshot["warning"] = "；".join(warnings)
            snapshot["partialUpdatedAt"] = attempted
        validate_snapshot(snapshot, market)
        atomic_write(path, snapshot)
        print(f"[{market.upper()}] {snapshot['status']}: fetched {len(rows)}, retained {len(records)}")
        if warnings:
            print(snapshot["warning"])
        return not warnings
    except Exception as error:
        previous["attemptedAt"] = attempted
        previous["status"] = "stale" if previous["records"] else "unavailable"
        previous["warning"] = source_error(f"{market.upper()} IPO 数据", error)
        previous["records"] = [normalize_state(row, today) for row in previous["records"]]
        atomic_write(path, previous)
        print(f"[{market.upper()}] {previous['status']}: {error}")
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--market", action="append", choices=MARKETS)
    parser.add_argument("--output", type=Path, default=OUT)
    parser.add_argument("--seed-from", type=Path)
    parser.add_argument("--seed-only", action="store_true")
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    if args.seed_from:
        seed_archive(args.seed_from, args.output)
    if args.seed_only:
        return
    markets = args.market or list(MARKETS)
    if args.validate_only:
        for market in markets:
            snapshot = read_json(args.output / f"{market}.json")
            validate_snapshot(snapshot, market)
            print(f"[{market.upper()}] validated {len(snapshot['records'])} records, {snapshot['status']}")
        return
    with ThreadPoolExecutor(max_workers=3) as executor:
        results = list(executor.map(lambda market: refresh_market(market, args.output), markets))
    if not all(results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
