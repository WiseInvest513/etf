"""Match IPO snapshots with issuer names and verified prospectus descriptions.

Run after refresh.py. Only identity.json is written. Listing reports identify
the IPO, the bilingual security lists supply current short names, and reviewed
business summaries stay bound to a specific prospectus, never a ticker alone.
"""
import argparse
import hashlib
from datetime import datetime, timedelta
import io
import json
import re
import time
import unicodedata
from urllib.parse import urlencode

import openpyxl

import refresh as h

OUTPUT = h.OUT / "identity.json"
CN_LIST = "https://www.hkex.com.hk/chi/services/trading/securities/securitieslists/ListOfSecurities_c.xlsx"
EN_LIST = "https://www.hkex.com.hk/eng/services/trading/securities/securitieslists/ListOfSecurities.xlsx"
HK_DOCUMENTS = "https://www1.hkexnews.hk/listedco/listconews/sehk/"

# Display and search variants for the reviewed issuer names, not legal names.
# Keep HKEX originals too. Extend the character pairs as new issuers appear.
SIMPLIFIED = str.maketrans(
    "來侖偉備傳億優儲凱創劍劑勁動務勝勢匯協國團奧妝孿實寧寶導島嶺師廈廠廣愛戶摯撥數昇時東業極構樂橋機歡氣滬漢潯澤濟濱瀾為無爾瑤環療發眾碼礦禮穎築紅納紐結統綠維網線羅聖聞聯聲脈腦臥臨華葉蓋藍藥蘇蘭術衛裝製見視計訊記調諧諾譜豐貝貨資賓質賽車軒輕連進達遠適邁醫鈞銀銅鋁鋒鋼錫鎖鎮鏈長門開陝際雙雲電頓領風飛飲養馬馭駕體鬆魯鱘鳴鴿鵬麥麵黃齊龍產",
    "来仑伟备传亿优储凯创剑剂劲动务胜势汇协国团奥妆孪实宁宝导岛岭师厦厂广爱户挚拨数升时东业极构乐桥机欢气沪汉浔泽济滨澜为无尔瑶环疗发众码矿礼颖筑红纳纽结统绿维网线罗圣闻联声脉脑卧临华叶盖蓝药苏兰术卫装制见视计讯记调谐诺谱丰贝货资宾质赛车轩轻连进达远适迈医钧银铜铝锋钢锡锁镇链长门开陕际双云电顿领风飞饮养马驭驾体松鲁鲟鸣鸽鹏麦面黄齐龙产",
)

# Read from the cover and summary of each final prospectus. A filing date
# or a code on its own cannot distinguish repeated offerings or ticker reuse.
SEC_PROFILES = {
    "1973276/0001493152-26-057152.txt": (
        "LIS", "2026-12-17", "核能技术",
        "LIS Technologies 研发激光铀浓缩技术，目标是为美国及其他市场的核能企业供应浓缩铀。招股时公司仍处于早期研发阶段。",
    ),
    "2160422/0001104659-26-137940.txt": (
        "KACQU", "2026-12-16", "特殊目的收购公司（SPAC）",
        "Kartoon Studios Acquisition 计划在北美等市场寻找媒体与娱乐企业，重点关注儿童和家庭娱乐。招股时尚未选定并购标的。每个发行单位含一股 A 类普通股和一份可赎回认股权证。",
    ),
}

HK_COVERS = {
    ("09875", "2026-12-18"): (
        "2026/1218/2026121800109.pdf", "瑤芯微（上海）電子科技股份有限公司",
        "Alkaidsemi (Shanghai) Technologies Corporation",
    ),
    ("03917", "2026-12-18"): (
        "2026/1218/2026121800021.pdf", "昆侖新能源材料技術（宜昌）股份有限公司",
        "Kunlun New Energy Materials Technology (Yichang) Co., Ltd.",
    ),
}

# (symbol, prospectus date) -> prospectus, industry, business summary.
HK_PROFILES = {
    ("09875", "2026-12-18"): (
        "2026/1218/2026121800110_c.pdf", "半导体",
        "瑶芯微设计功率器件和音频芯片，开发生产工艺并销售产品。应用场景包括汽车、消费电子和工业设备，也涵盖 AI 数据中心电源。",
    ),
    ("03917", "2026-12-18"): (
        "2026/1218/2026121800022_c.pdf", "锂电池材料",
        "昆仑新材研发、生产和销售锂电池电解液。公司还开发固态电解质、凝胶电解质和钠离子电解液等新型电池材料。",
    ),
    ("07682", "2026-12-08"): (
        "2026/1208/2026120800018_c.pdf", "中医药",
        "保济元和经营品牌中成药和中医诊所。产品包括保济丸、飞鹰活络油和浓缩中药颗粒，业务涵盖配方开发、生产、销售和分销。",
    ),
    ("02437", "2026-12-07"): (
        "2026/1207/2026120700034_c.pdf", "户外服饰",
        "坦博尔设计和销售户外服饰。产品按使用场景分成顶尖户外、运动户外和城市轻户外三个系列，覆盖滑雪、登山、徒步和日常通勤。",
    ),
    ("00977", "2026-11-30"): (
        "2026/1130/2026113000010_c.pdf", "半导体",
        "酷芯提供视觉处理 AI 系统级芯片（SoC）及配套方案，产品用于无人机、智能物联网设备和智能穿戴设备。",
    ),
    ("03364", "2026-11-27"): (
        "2026/1127/2026112700026_c.pdf", "连锁餐饮",
        "袁记食品以袁记云饺为主要品牌，销售饺子、云吞等产品。公司集中制备主要食材，门店负责现场包制和烹煮。",
    ),
    ("03707", "2026-11-27"): (
        "2026/1127/2026112700022_c.pdf", "电子材料",
        "贝斯特材开发、生产和销售声学增强材料、电子陶瓷材料、电子胶粘剂和能源增强材料，应用于消费电子和新能源设备。",
    ),
    ("03275", "2026-11-23"): (
        "2026/1123/2026112300008_c.pdf", "工业机器人",
        "微亿智造面向工业客户开发具身智能机器人和配套系统。公司自研软硬件，让机器人感知环境、学习并执行复杂任务。",
    ),
    ("03752", "2026-06-30"): (
        "2026/0630/2026063000033.pdf", "工业机器人",
        "珞石设计、生产并销售工业机器人、柔性协作机器人和具身智能机器人，也为中国内地及海外客户提供配套方案。",
    ),
    ("02714", "2026-01-29"): (
        "2026/0129/2026012900024_c.pdf", "生猪养殖",
        "牧原食品从事生猪养殖、屠宰和猪肉加工，在养殖环节采用智能化设备。",
    ),
    ("02508", "2025-06-18"): (
        "2025/0618/2025061800128_c.pdf", "母婴护理",
        "圣贝拉为产后女性和家庭提供产后护理、产后修复和居家护理服务。",
    ),
    ("02619", "2025-06-17"): (
        "2025/0617/2025061700044_c.pdf", "厨房小家电",
        "香江电器为品牌客户设计或代工生产家居用品，主要收入来自电热水壶等厨房小家电。",
    ),
    ("06693", "2025-02-28"): (
        "2025/0228/2025022800057_c.pdf", "黄金采矿",
        "赤峰黄金的主要业务包括黄金开采、选矿和销售，招股时经营的矿山分布于中国、东南亚和西非。",
    ),
}


def download(url):
    time.sleep(0.6)
    return h.fetch(url, timeout=35).content


def rows(content):
    book = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    try:
        sheet = book.active
        sheet.reset_dimensions()  # HKEX's declared sheet dimensions may truncate the data.
        yield from sheet.values
    finally:
        book.close()


def securities(content, wanted, chinese):
    result = {}
    as_of = None
    has_header = False
    for row in rows(content):
        if not row:
            continue
        if not as_of:
            match = re.search(r"\d{1,2}/\d{1,2}/\d{4}", str(row[0]))
            if match:
                as_of = datetime.strptime(match[0], "%d/%m/%Y").date().isoformat()
        if len(row) < 6:
            continue
        if row[0] == ("股份代號" if chinese else "Stock Code") and "ISIN" in str(row[5]):
            has_header = True
        code = h.hk_code(row[0])
        if code not in wanted or row[2] != ("股本" if chinese else "Equity"):
            continue
        isin, name = h.clean(row[5]), h.clean(row[1])
        if not name or not re.fullmatch(r"[A-Z]{2}[A-Z0-9]{9}\d", isin or ""):
            continue
        result[code] = (isin, name)
        if len(result) == len(wanted):
            break
    if not as_of or not has_header or not result:
        raise ValueError("港交所证券表日期、字段或内容无法核对")
    return as_of, result


def report_url(board, year):
    if board == "主板":
        return h.HK_REPORT_ROOT + f"Main/NLR{year}_Chi.xlsx"
    if board == "GEM":
        return h.HK_REPORT_ROOT + f"GEM/tc_newlistings{year}.xlsx"
    raise ValueError(f"未知港股板块 {board}")


def report_names(content, board):
    main = board == "主板"
    result = {}
    for row in rows(content):
        if len(row) < (10 if main else 15):
            continue
        code, name = h.hk_code(row[1]), h.clean(row[2])
        day, price = h.day(row[4 if main else 0]), h.number(row[9 if main else 5])
        if not code or not name or not day or not price:
            continue
        industry = None if main else h.clean(row[14])
        result[code, day, price] = (name, industry)
    if not result:
        raise ValueError(f"港交所{board}中文上市报告无可核对记录")
    return result


def simplified(text):
    return unicodedata.normalize("NFKC", text).translate(SIMPLIFIED).replace("维升药业", "维昇药业")


def hk_names(row, short, english, full, english_full):
    code = row["symbol"]
    official = [short, english, full, english_full, row["name"]]
    aliases = [code, code.lstrip("0"), f"{code}.HK"]
    for value in filter(None, official):
        normal = unicodedata.normalize("NFKC", value)
        aliases.extend([value, normal, simplified(value)])
        stem = re.sub(r"(?:\s*-\s*(?:H\s*股|H Shares|W|P|B|DRS))+$", "", normal, flags=re.I)
        if stem != normal:
            aliases.extend([stem, simplified(stem)])
    if code == "02561" and short.startswith("維昇藥業"):
        aliases.append("维升药业")
    return h.compact({
        "symbol": code, "nameHant": short, "nameZh": simplified(short), "nameEn": english_full or english,
        "fullNameHant": full, "fullNameZh": simplified(full) if full else None,
        "aliases": list(dict.fromkeys(aliases)),
    })


def listed_names(listed):
    if not listed:
        return {}
    wanted = {r["symbol"] for r in listed}
    day, zh = securities(download(CN_LIST), wanted, True)
    en_day, en = securities(download(EN_LIST), wanted, False)
    if day != en_day:
        raise ValueError("港交所中英文证券表日期不一致")
    reports, result = {}, {}
    for row in listed:
        code, date = row["symbol"], row["listingDate"]
        url = report_url(row["board"], date[:4])
        if url not in reports:
            reports[url] = report_names(download(url), row["board"])
        key = code, date, row["price"]
        if code not in zh or code not in en or date > day or key not in reports[url]:
            continue
        if zh[code][0] != en[code][0]:
            raise ValueError(f"{code} 中英文证券表 ISIN 不一致")
        full, industry = reports[url][key]
        item = hk_names(row, zh[code][1], en[code][1], full, row["name"])
        item.update(listingDate=date, isin=zh[code][0], identitySourceUrl=url, identityAsOf=day,
                    shortNameSourceUrl=CN_LIST, englishNameSourceUrl=row["sourceUrl"], englishShortNameSourceUrl=EN_LIST)
        if industry:
            item.update(industry=simplified(industry), profileSourceUrl=url, profileAsOf=date)
        result[row["id"]] = item
    return result


def offering_names(offers):
    if not offers:
        return {}
    # The prospectus index rolls off. Verification of the file, date and
    # code on the current offering is required before joining the two lists.
    cn = h.parse_hk_prospectus_list(download(h.HK_CN_PROSPECTUSES))
    en = h.parse_hk_prospectus_list(download(h.HK_PROSPECTUSES))
    english = {(s, url): name for s, name, url in en}
    result = {}
    for row in offers:
        code, date, url = row["symbol"], row["applyDate"], row["sourceUrl"]
        day_path = HK_DOCUMENTS + datetime.fromisoformat(date).strftime("%Y/%m%d/%Y%m%d")
        matches = [(name, src) for s, name, src in cn if s == code and src.startswith(day_path)]
        if (code, url) not in english or not url.startswith(day_path) or len(matches) != 1:
            continue
        short, source = matches[0]
        en_short = english[code, url]
        if row["name"] not in (short, en_short):
            continue
        full = en_full = None
        cover = HK_COVERS.get((code, date))
        if cover and url == HK_DOCUMENTS + cover[0] and source == HK_DOCUMENTS + HK_PROFILES[code, date][0]:
            full, en_full = cover[1:]
        item = hk_names(row, short, en_short, full, en_full)
        item.update(applyDate=date, identitySourceUrl=source, englishNameSourceUrl=url, identityAsOf=date)
        result[row["id"]] = item
    return result


# Chinese labels for the SEC's issuer classifications, not business summaries.
# https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list
SIC = {
    "1000": "金属采矿", "1040": "金银矿开采", "1389": "油气田服务", "1623": "管线及公用设施建设",
    "1700": "专业工程承包", "1731": "电气安装", "2000": "食品及相关产品", "2080": "饮料", "2741": "出版",
    "2810": "工业无机化学品", "2834": "药物制剂", "2836": "生物制品（不含诊断试剂）",
    "3443": "金属板材加工", "3490": "金属制品", "3533": "油气田机械设备", "3564": "风机及空气净化设备",
    "3580": "制冷和服务业机械", "3620": "工业电气设备", "3674": "半导体及相关器件", "3721": "飞机制造",
    "3728": "飞机零部件及辅助设备", "3760": "航天器及相关部件", "3826": "实验室分析仪器",
    "3841": "外科及医疗器械", "3845": "电子医疗和电疗设备", "3944": "游戏及玩具",
    "4210": "公路货运和快递", "4700": "运输服务", "4731": "货运代理", "4911": "电力服务",
    "5090": "耐用品批发", "5160": "化学品批发", "5172": "石油及石油制品批发", "5180": "酒类批发",
    "5411": "食品杂货零售", "5712": "家具零售", "5810": "餐饮服务", "5812": "餐厅", "5961": "邮购零售",
    "6022": "州注册商业银行", "6153": "短期商业信贷", "6163": "贷款经纪", "6199": "金融服务",
    "6211": "证券经纪及承销", "6221": "商品合约经纪及交易", "6282": "投资咨询", "6331": "财产及意外保险",
    "6411": "保险代理及经纪服务", "6500": "房地产", "6531": "房地产代理及管理", "6770": "空白支票公司",
    "6792": "石油特许权交易", "6798": "房地产投资信托", "7310": "广告服务", "7359": "设备租赁",
    "7370": "计算机编程及数据处理", "7371": "计算机编程服务", "7372": "软件产品", "7373": "计算机集成系统设计",
    "7374": "数据处理服务", "7380": "商业服务", "7389": "其他商业服务", "7990": "休闲娱乐服务",
    "8000": "医疗服务", "8071": "医学实验室", "8090": "其他健康服务", "8200": "教育服务",
    "8711": "工程服务", "8742": "管理咨询",
}
SEC_SUMMARIES = {
    "0001104659-25-089710": "Gemini 运营数字资产交易所和场外交易平台，面向个人与机构客户提供交易服务，并按交易量等因素收取费用。",
    "0001104659-25-077583": "Bullish 经营数字资产交易所，并通过 CoinDesk 提供市场数据、指数、新闻分析和行业会议服务。",
    "0001628280-25-030855": "Chime 提供面向消费者的金融服务平台，用户可通过平台使用支票账户和储蓄账户。存款由合作银行持有。",
    "0001193125-25-323742": "Medline 为医院等医疗机构提供手术和日常护理用品，也为客户管理医疗物资的采购、配送和库存。",
    "0001628280-25-037014": "Figma 提供在线协作设计工具。团队可用 FigJam 梳理产品构想，在 Figma Design 中共同设计界面和制作原型。",
    "0001193125-25-135795": "Circle 发行美元稳定币 USDC，支持机构客户铸造和赎回。其收入主要来自为流通中的稳定币持有的储备资产。",
    "0001104659-26-084293": "Csquare 运营数据中心，为企业客户提供设备托管所需的空间、电力、冷却和网络互联服务。",
    "0001628280-26-046635": "Neutron Holdings 以 Lime 品牌运营共享电动滑板车和电动自行车，用户通过应用查找、解锁车辆并按次付费。",
    "0001104659-26-079884": "Bending Spoons 收购和运营数字产品，业务包括笔记软件 Evernote、视频平台 Vimeo 和文件传输服务 WeTransfer。",
}


def sec_filing_match(hit, row, listed):
    doc = hit["_source"]
    names, ciks, sics = doc.get("display_names", []), doc.get("ciks", []), doc.get("sics", [])
    if doc.get("form") != "424B4" or len(names) != 1 or len(ciks) != 1 or len(sics) != 1 or sics[0] not in SIC:
        return None
    match = re.fullmatch(r"(.+?)\s+\(([^()]+)\)\s+\(CIK (\d+)\)", names[0])
    if not match or row["symbol"] not in match[2].split(", ") or match[3] != ciks[0]:
        return None
    def legal_name(text):
        return re.sub(r"[\s.,()]+", "", unicodedata.normalize("NFKC", text).casefold())

    if legal_name(match[1]) != legal_name(row["name"]):
        return None
    filed = h.day(doc["file_date"])
    if not filed or not -1 <= (datetime.fromisoformat(filed) - datetime.fromisoformat(listed)).days <= 3:
        return None
    accession, _, filename = hit["_id"].partition(":")
    if not re.fullmatch(r"\d{10}-\d{2}-\d{6}", accession) or not re.fullmatch(r"[\w.-]+\.html?", filename):
        return None
    base = h.SEC_ROOT + f"edgar/data/{int(ciks[0])}/{accession.replace('-', '')}/"
    url = base + filename
    return h.compact({
        "nameEn": row["name"], "symbol": row["symbol"], "aliases": [row["name"], row["symbol"]],
        "listingDate": listed, "filingDate": filed, "identitySourceUrl": url, "identityAsOf": filed,
        "sic": sics[0], "industry": SIC[sics[0]], "industryAsOf": filed,
        "industrySourceUrl": base + accession + "-index.html",
        "mainBusiness": SEC_SUMMARIES.get(accession), "profileSourceUrl": url, "profileAsOf": filed,
    })


def sec_history(rows, previous, checked):
    # The legacy calendar only gives an expected date. Require a separately
    # verified trading date for the same deal, legal name, symbol and price.
    quotes = h.read_json(h.OUT / "enrichment.json", {}).get("markets", {}).get("us", {}).get("records", {})
    result, pending = {}, {}
    for row in rows:
        key = row["id"]
        quote = quotes.get(key, {})
        if not row.get("expectedDate") or row["expectedDate"] != quote.get("listingDate"):
            continue
        if any(quote.get(k) != row.get(k) for k in ("symbol", "name", "price", "currency", "id")):
            continue
        old = previous.get("records", {}).get("us", {}).get(key)
        if old and old.get("sic") and matches(old, row, "us"):
            result[key] = old.copy()
        elif row.get("symbol"):
            pending[key] = row
    if not pending:
        return result

    def fingerprint():
        issued = sorted((k, r["symbol"], r["name"], r["expectedDate"]) for k, r in pending.items() if k not in result)
        return hashlib.sha256(json.dumps(issued).encode("utf8")).hexdigest()

    # The SEC issuer index may add ticker mappings later. Re-check unresolved
    # records monthly, or sooner when new confirmed listings become available.
    today = h.market_today("us")
    if checked.get("digest") == fingerprint() and h.day(checked.get("asOf")):
        if (datetime.fromisoformat(today) - datetime.fromisoformat(checked["asOf"])).days < 30:
            return result
    dates = [datetime.fromisoformat(r["expectedDate"]) for r in pending.values()]
    start = (min(dates) - timedelta(days=1)).date().isoformat()
    end = (max(dates) + timedelta(days=3)).date().isoformat()
    base = f"https://efts.sec.gov/LATEST/search-index?forms=424B4&dateRange=custom&startdt={start}&enddt={end}"
    hits = []
    try:
        for offset in range(0, 1200, 100):
            response = json.loads(download(base + f"&from={offset}&size=100"))
            if response.get("timed_out"):
                return result
            page = response["hits"]
            hits.extend(page["hits"])
            if len(hits) >= page["total"]["value"]:
                break
        if len({hit["_id"] for hit in hits}) != page["total"]["value"]:
            return result
        for key, row in pending.items():
            candidates = [item for hit in hits if (item := sec_filing_match(hit, row, row["expectedDate"]))]
            if len(candidates) == 1:
                result[key] = candidates[0]
        checked.update(asOf=today, digest=fingerprint())
    except (KeyError, ValueError, TypeError, h.requests.RequestException) as exc:
        print(f"SEC 行业检索暂不可用，保留已核实记录（{type(exc).__name__}）")
    return result


def sec_names(records):
    result = {}
    for row in records:
        url = row.get("sourceUrl", "")
        path = url.removeprefix(h.SEC_ROOT + "edgar/data/")
        if path == url or path not in SEC_PROFILES:
            continue
        symbol, date, industry, business = SEC_PROFILES[path]
        if row.get("symbol") != symbol or row.get("filingDate") != date:
            continue
        result[row["id"]] = {
            "symbol": symbol, "filingDate": date, "nameEn": row["name"], "aliases": [symbol, row["name"]],
            "industry": industry, "mainBusiness": business, "identitySourceUrl": url, "profileSourceUrl": url,
            "identityAsOf": date, "profileAsOf": date,
        }
    return result


def matches(item, row, market):
    if not item or not row or item.get("symbol") != row.get("symbol"):
        return False
    if market == "cn":
        return (item.get("nameZh") == row.get("name") and bool(row.get("applyDate"))
                and item.get("applyDate") == row["applyDate"] and item.get("listingDate") == row.get("listingDate"))
    if market == "us":
        if item.get("sic"):
            return item.get("listingDate") == row.get("expectedDate") and item.get("nameEn") == row.get("name")
        return (item.get("filingDate") == row.get("filingDate")
                and item.get("identitySourceUrl") == row.get("sourceUrl"))
    key = "listingDate" if row.get("listingDate") else "applyDate"
    return (row.get(key) and item.get(key) == row[key]
            and item.get("englishNameSourceUrl") == row.get("sourceUrl") and row["name"] in item["aliases"])


# The IPO reports do not classify Main Board industries. Use only the public
# industry label (never profile prose), after matching a full issuer name.
# Unknown or renamed issuers need manual review, not fuzzy ticker matches.
INDUSTRY_SOURCE = "东方财富港股 F10"
INDUSTRY_API = "https://datacenter.eastmoney.com/securities/api/data/v1/get"
INDUSTRY_PAGE = "https://emweb.eastmoney.com/PC_HKF10/pages/home/index.html?code={}&color=w&type=web"


def issuer_key(name):
    name = unicodedata.normalize("NFKC", name).casefold()
    name = re.sub(r"(?:\s*-\s*(?:h\s*股|h shares|w|p|b|drs))+$", "", name)
    return re.sub(r"[\s.,\-()]+", "", name)


def industry_match(item, info):
    if info.get("SECUCODE") != item["symbol"] + ".HK" or info.get("SECURITY_CODE") != item["symbol"]:
        return False
    return any(item.get(field) and info.get(target) and issuer_key(item[field]) == issuer_key(info[target])
               for field, target in (("fullNameZh", "ORG_NAME"), ("nameEn", "ORG_EN_ABBR")))


def fill_industries(names, previous):
    today = h.market_today("hk")
    pending = {}
    for key, item in names.items():
        if item.get("industry") or not item.get("listingDate"):
            continue
        code = item["symbol"]
        old = previous.get("records", {}).get("hk", {}).get(key, {})
        if (old.get("profileSource") == INDUSTRY_SOURCE and old.get("isin") == item.get("isin")
                and old.get("listingDate") == item["listingDate"] and old.get("nameEn") == item["nameEn"]
                and old.get("industry") and h.day(old.get("profileAsOf"))):
            item.update(industry=old["industry"], profileSource=INDUSTRY_SOURCE,
                        profileSourceUrl=INDUSTRY_PAGE.format(code), profileAsOf=old["profileAsOf"])
            if (datetime.fromisoformat(today) - datetime.fromisoformat(old["profileAsOf"])).days < 30:
                continue
        pending[code] = item
    codes = sorted(pending)
    for offset in range(0, len(codes), 64):
        batch = codes[offset:offset + 64]
        condition = ",".join(f'"{s}.HK"' for s in batch)
        query = urlencode({
            "reportName": "RPT_HKF10_INFO_ORGPROFILE",
            "columns": "SECUCODE,SECURITY_CODE,ORG_NAME,ORG_EN_ABBR,BELONG_INDUSTRY",
            "filter": f"(SECUCODE in ({condition}))", "pageSize": 64, "pageNumber": 1,
            "source": "F10", "client": "PC",
        })
        try:
            payload = json.loads(download(INDUSTRY_API + "?" + query))
            if not payload.get("success") or not payload.get("result"):
                raise ValueError("行业数据不可用")
            for info in payload["result"]["data"]:
                code = info.get("SECURITY_CODE")
                industry = h.clean(info.get("BELONG_INDUSTRY"))
                if code in batch and industry and industry_match(pending[code], info):
                    pending[code].update(industry=industry, profileSource=INDUSTRY_SOURCE,
                                         profileSourceUrl=INDUSTRY_PAGE.format(code), profileAsOf=today)
        except (ValueError, KeyError, AttributeError, TypeError, h.requests.RequestException) as exc:
            print(f"港股行业补充暂不可用，保留已核实记录（{type(exc).__name__}）")


# The aggregated IPO calendar omits some classifications, notably on BSE.
# Fill reviewed exceptions only for the same issuer and subscription date.
CN_DISCLOSURES = {
    ("920319", "天广实", "2026-11-25"): (
        "医药制造业", "2026-08-04",
        "https://www.bse.cn/disclosure/2026/2026-08-04/1785845775_163720.pdf#page=131"),
    ("920067", "华晟智能", "2026-11-11"): (
        "通用设备制造业", "2026-11-09",
        "https://www.bse.cn/disclosure/2026/2026-11-09/1794216433853_702376.pdf#page=15"),
    ("920309", "菊乐股份", "2026-11-04"): (
        "酒、饮料和精制茶制造业", "2026-11-13",
        "https://www.bse.cn/disclosure/2026/2026-11-13/1794561006861_870474.pdf#page=51"),
    ("920097", "泓毅股份", "2026-12-09"): (
        "汽车制造业", "2026-12-07",
        "https://www.bse.cn/disclosure/2026/2026-12-07/677b8a5fc233430480b2bca0c5e6248e.pdf#page=14"),
    ("920113", "邦泽创科", "2026-12-02"): (
        "通用设备制造业", "2026-10-30",
        "https://www.bse.cn/disclosure/2026/2026-10-30/1793350992326_330949.pdf#page=16"),
    ("920316", "鑫巨宏", "2026-12-23"): (
        "计算机、通信和其他电子设备制造业", "2026-12-14",
        "https://www.bse.cn/disclosure/2026/2026-12-14/833e9e4dfe0f4b7b935327b5f1e38941.pdf#page=102"),
    ("301698", "宇隆科技", "2026-12-22"): (
        "计算机、通信和其他电子设备制造业", "2026-12-15",
        "https://yc.cfi.cn/p20261215000009.html"),
}


def cn_industries(rows, previous):
    records = {}
    if not rows:
        return records
    query = urlencode({
        "reportName": "RPTA_APP_IPOAPPLY",
        "columns": "SECURITY_CODE,SECURITY_NAME_ABBR,APPLY_DATE,LISTING_DATE,INDUSTRY_NAME",
        "pageNumber": 1, "pageSize": 530, "sortColumns": "APPLY_DATE,SECURITY_CODE",
        "sortTypes": "-1,-1", "source": "WEB", "client": "WEB",
    })
    try:
        data = json.loads(download(h.CN_ENDPOINT + "?" + query))["result"]["data"]
        index = {(r["SECURITY_CODE"], r["SECURITY_NAME_ABBR"], h.day(r["APPLY_DATE"])): r for r in data}
    except (ValueError, KeyError, TypeError, h.requests.RequestException) as exc:
        print(f"A 股行业暂不可用，保留已核实记录（{type(exc).__name__}）")
        index = {}
    today = h.market_today("cn")
    for row in rows:
        code, name, apply = row["symbol"], row["name"], row.get("applyDate")
        if not apply:
            continue
        key = code, name, apply
        info = index.get(key, {})
        industry = h.clean(info.get("INDUSTRY_NAME"))
        url, date = h.CN_PAGE, today
        if key in CN_DISCLOSURES:
            industry, date, url = CN_DISCLOSURES[key]
        elif not industry or (row.get("listingDate") and row["listingDate"] != h.day(info.get("LISTING_DATE"))):
            old = previous.get("records", {}).get("cn", {}).get(row["id"])
            if matches(old, row, "cn"):
                records[row["id"]] = old.copy()
            continue
        records[row["id"]] = h.compact({
            "symbol": code, "nameZh": name, "applyDate": apply, "listingDate": row.get("listingDate"),
            "industry": industry, "industrySourceUrl": url, "industryAsOf": date,
            "identitySourceUrl": row["sourceUrl"], "identityAsOf": today,
        })
    return records


def stamp_changes(records, previous, checked_at):
    # A new edition of the daily HKEX spreadsheet does not, by itself,
    # mean that every issuer page in the sitemap changed.
    def material(item):
        return {k: v for k, v in item.items() if k not in {"industrySourceUrl", "identityAsOf", "profileAsOf", "industryAsOf", "updatedAt"}}

    for market, items in records.items():
        for key, item in items.items():
            old = previous.get("records", {}).get(market, {}).get(key, {})
            if material(old) == material(item):
                item["updatedAt"] = old.get("updatedAt") or old["identityAsOf"]
            else:
                item["updatedAt"] = checked_at


def build(snapshots, previous):
    hk = snapshots["hk"]
    listed = [r for r in hk if r.get("listingDate")]
    offers = [r for r in hk if r.get("applyDate") and not r.get("listingDate")]
    names = {**listed_names(listed), **offering_names(offers)}
    for row in hk:
        key = row["id"]
        old = previous.get("records", {}).get("hk", {}).get(key)
        if matches(old, row, "hk"):
            # Don't convert a missing or delisted stock into a different issuer.
            if key in names and old.get("isin") and old["isin"] != names[key].get("isin"):
                raise ValueError(f"{key} 同一批上市记录 ISIN 发生变化")
            names.setdefault(key, old.copy())
        if key not in names:
            continue
        item = names[key]
        date = row.get("prospectusDate") or row.get("applyDate")
        profile = HK_PROFILES.get((row["symbol"], date))
        if not profile:
            continue
        path, industry, description = profile
        if "applyDate" in item and (HK_DOCUMENTS + path != item["identitySourceUrl"] or not item.get("fullNameHant")):
            continue
        item.update(industry=industry, mainBusiness=description, profileSourceUrl=HK_DOCUMENTS + path, profileAsOf=date)
    fill_industries(names, previous)
    checked = previous.get("secLookup", {}).copy()
    history = sec_history(snapshots["us"], previous, checked)
    records = {"hk": names, "us": {**history, **sec_names(snapshots["us"])}}
    checked_at = h.now()
    if "cn" in snapshots:
        records["cn"] = cn_industries(snapshots["cn"], previous)
    for market in ("hk", "us"):
        for item in records[market].values():
            if item.get("industry") and not item.get("industrySourceUrl"):
                item.update(industrySourceUrl=item["profileSourceUrl"], industryAsOf=item["profileAsOf"])
    stamp_changes(records, previous, checked_at)
    return {"version": 1, "updatedAt": checked_at, "records": records, "secLookup": checked}


def validate(data, snapshots):
    if data.get("version") != 1 or not h.day(data.get("updatedAt")):
        raise ValueError("公司资料版本或更新时间缺失")
    for market, rows_in_market in snapshots.items():
        source = {r["id"]: r for r in rows_in_market}
        records = data["records"][market]
        if market == "hk" and source and not records:
            raise ValueError("港股名称匹配为空")
        for key, item in records.items():
            if not matches(item, source.get(key), market):
                raise ValueError(f"{market}/{key} 公司资料与新股身份不符")
            if item.get("industry") and (not item.get("industrySourceUrl") or not h.day(item.get("industryAsOf"))):
                raise ValueError(f"{market}/{key} 缺少行业来源或日期")
            if market == "cn":
                continue
            if not item.get("nameEn") or not h.day(item.get("identityAsOf")) or not item.get("identitySourceUrl"):
                raise ValueError(f"{market}/{key} 缺少名称或来源")
            if market == "hk" and (not re.fullmatch(r"\d{5}", item["symbol"])
                                   or not item.get("nameHant") or not item.get("nameZh")):
                raise ValueError(f"hk/{key} 港股名称或代码格式不符")
            if (item.get("mainBusiness") or item.get("industry")) and (not item.get("profileSourceUrl") or not h.day(item.get("profileAsOf"))):
                raise ValueError(f"{market}/{key} 缺少公司资料来源或日期")


def retain_matches(previous, snapshots):
    """Discard stale joins if an independent upstream is temporarily offline."""
    kept = {}
    for market, rows in snapshots.items():
        by_id = {r["id"]: r for r in rows}
        kept[market] = {key: item for key, item in previous["records"][market].items()
                        if matches(item, by_id.get(key), market)}
    return {**previous, "records": kept}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--validate-only", action="store_true", help="Check local snapshots without fetching or writing")
    parser.add_argument("--retain-matches", action="store_true", help="Retain only previously checked, still matching issuers")
    args = parser.parse_args()
    snapshots = {market: h.read_json(h.OUT / f"{market}.json")["records"] for market in ("hk", "us", "cn")}
    previous = h.read_json(OUTPUT, {})
    if args.validate_only:
        data = previous
    elif args.retain_matches:
        data = retain_matches(previous, snapshots)
    else:
        data = build(snapshots, previous)
    validate(data, snapshots)
    if not args.validate_only:
        h.atomic_write(OUTPUT, data)
    for market, records in data["records"].items():
        descriptions = sum(bool(i.get("mainBusiness")) for i in records.values())
        print(f"{market}: {len(records)}/{len(snapshots[market])} 份公司资料，{descriptions} 份招股书业务摘要，{sum(bool(i.get('industry')) for i in records.values())} 份行业")


if __name__ == "__main__":
    main()
