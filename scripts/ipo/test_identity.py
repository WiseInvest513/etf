import io
from unittest import TestCase
from unittest.mock import patch

import openpyxl

import identity as ids


def excel(*rows):
    output = io.BytesIO()
    book = openpyxl.Workbook()
    for row in rows:
        book.active.append(row)
    book.save(output)
    book.close()
    return output.getvalue()


def stock_list(chinese, isin="HK0000000001"):
    header = ("股份代號", "股份名稱", "", "", "", "國際證券號碼 (ISIN)") if chinese else (
        "Stock Code", "Name of Securities", "", "", "", "ISIN")
    return excel(["18/12/2026"], header,
                 ["00977", "酷芯" if chinese else "KUXIN", "股本" if chinese else "Equity", "", "", isin])


class IdentityTests(TestCase):
    row = dict(id="00977", symbol="00977", listingDate="2026-12-08", board="主板", price=131.2,
               name="Hefei Kuxin Microelectronics Co., Ltd. - H Shares", sourceUrl=ids.h.HK_REPORT_ROOT + "Main/NLR2026_Eng.xlsx")

    def test_listing_key_includes_board_code_date_and_offer_price(self):
        files = {
            ids.CN_LIST: stock_list(True),
            ids.EN_LIST: stock_list(False),
            ids.report_url("主板", "2026"): excel(
                [1, 977, "合肥酷芯微電子股份有限公司 - H 股", None, "2026-12-08", None, None, None, None, 131.20]),
        }
        with patch.object(ids, "download", side_effect=files.__getitem__):
            row = ids.listed_names([self.row])["00977"]
            self.assertEqual(row["fullNameZh"], "合肥酷芯微电子股份有限公司 - H 股")
            self.assertTrue({"00977", "977", "KUXIN", "合肥酷芯微電子股份有限公司"}.issubset(row["aliases"]))
            self.assertEqual(ids.listed_names([dict(self.row, listingDate="2026-12-07")]), {})
            self.assertEqual(ids.listed_names([dict(self.row, price=12.5)]), {})
            files[ids.EN_LIST] = stock_list(False, "HK0000000002")
            with self.assertRaisesRegex(ValueError, "ISIN"):
                ids.listed_names([self.row])

    def test_gem_industry_and_short_name_normalization(self):
        gem = excel(["2026-07-08", 8090, "山東寶蓋新材料", None, None, 4.2] + [None] * 8 + ["工業 - 工業工程"])
        self.assertEqual(ids.report_names(gem, "GEM")[("08090", "2026-07-08", 4.2)][1], "工業 - 工業工程")
        self.assertEqual(ids.simplified("維昇藥業－Ｂ"), "维昇药业-B")
        self.assertEqual(ids.simplified("保濟元和ＴＣＭ"), "保济元和TCM")

    def test_offering_needs_both_documents_and_same_application_date(self):
        en = ids.HK_DOCUMENTS + "2026/1218/2026121800021.pdf"
        zh = ids.HK_DOCUMENTS + "2026/1218/2026121800022_c.pdf"
        row = dict(id="03917", symbol="03917", name="昆侖新材", applyDate="2026-12-18", sourceUrl=en)
        with patch.object(ids, "download", return_value=b""), patch.object(
            ids.h, "parse_hk_prospectus_list",
            side_effect=[[("03917", "昆侖新材", zh)], [("03917", "KUNLUN MATERIAL", en)]] * 3
        ):
            snapshots = {"hk": [row], "us": []}
            data = ids.build(snapshots, {})
            ids.validate(data, snapshots)
            item = data["records"]["hk"]["03917"]
            self.assertEqual(item["nameZh"], "昆仑新材")
            self.assertIn("KUNLUN MATERIAL", item["aliases"])
            self.assertIn("电解液", item["mainBusiness"])
            self.assertEqual(item["profileSourceUrl"], zh)
            self.assertFalse(ids.offering_names([dict(row, applyDate="2026-12-19")]))
            self.assertFalse(ids.offering_names([dict(row, sourceUrl=zh)]))
            self.assertFalse(ids.matches(item, dict(row, listingDate="2026-12-29"), "hk"))

    def test_sec_summary_cannot_follow_an_unrelated_filing(self):
        row = dict(id="sec-0001104659-26-137940", symbol="KACQU", filingDate="2026-12-16",
                   name="Kartoon Studios Acquisition Corp",
                   sourceUrl=ids.h.SEC_ROOT + "edgar/data/2160422/0001104659-26-137940.txt")
        item = ids.sec_names([row])[row["id"]]
        self.assertIn("SPAC", item["industry"])
        self.assertEqual(item["profileAsOf"], row["filingDate"])
        self.assertFalse(ids.sec_names([dict(row, symbol="OTHER")]))
        self.assertFalse(ids.sec_names([dict(row, sourceUrl="https://example.org/same-symbol")]))
        self.assertFalse(ids.matches(item, dict(row, filingDate="2026-12-15"), "us"))

    def test_industry_requires_full_name_and_code_and_preserves_observation_date(self):
        item = {"symbol": "00668", "listingDate": "2026-02-01", "nameEn": "Anker Innovations Technology Co., Ltd. - H Shares",
                "fullNameZh": "安克创新科技股份有限公司 - H股", "isin": "HK0000000001"}
        info = {"SECURITY_CODE": "00668", "SECUCODE": "00668.HK", "ORG_NAME": "安克创新科技股份有限公司",
                "ORG_EN_ABBR": "Anker Innovations Technology Co., Ltd.", "BELONG_INDUSTRY": "家庭电器及用品"}
        self.assertTrue(ids.industry_match(item, info))
        self.assertFalse(ids.industry_match(item, dict(info, SECUCODE="00888.HK")))
        self.assertFalse(ids.industry_match(item, dict(info, ORG_NAME="安克", ORG_EN_ABBR="Anker")))
        payload = ids.json.dumps({"success": True, "result": {"data": [info]}})
        with patch.object(ids, "download", return_value=payload) as fetch:
            updated = {"00668": item.copy()}
            ids.fill_industries(updated, {})
            self.assertEqual(updated["00668"]["industry"], "家庭电器及用品")
            second = {"00668": item.copy()}
            ids.fill_industries(second, {"records": {"hk": updated}})
            self.assertEqual(second, updated)
            self.assertEqual(fetch.call_count, 1)

    def test_rechecking_an_unchanged_issuer_keeps_its_material_update_date(self):
        prior = {"symbol": "12345", "identityAsOf": "2026-12-17", "industry": "工业"}
        previous = {"records": {"hk": {"12345": prior}}}
        item = dict(prior, identityAsOf="2026-12-18")
        records = {"hk": {"12345": item}}
        ids.stamp_changes(records, previous, "2026-12-18")
        self.assertEqual(item["updatedAt"], "2026-12-17")
        item["industry"] = "工业工程"
        ids.stamp_changes(records, previous, "2026-12-18")
        self.assertEqual(item["updatedAt"], "2026-12-18")

    def test_cn_industry_must_match_issuer_and_dates(self):
        row = dict(id="301661", symbol="301661", name="猎奇智能", listingDate="2026-12-08",
                   applyDate="2026-11-26", sourceUrl=ids.h.CN_PAGE)
        info = dict(SECURITY_CODE="301661", SECURITY_NAME_ABBR="猎奇智能", APPLY_DATE="2026-11-26",
                    LISTING_DATE="2026-12-08", INDUSTRY_NAME="专用设备制造业")
        with patch.object(ids, "download", return_value=ids.json.dumps({"result": {"data": [info]}})):
            item = ids.cn_industries([row], {})["301661"]
            self.assertEqual(item["industry"], "专用设备制造业")
            self.assertTrue(item.get("industrySourceUrl"))
            self.assertFalse(ids.cn_industries([dict(row, name="其他公司")], {}))
            self.assertFalse(ids.cn_industries([dict(row, listingDate="2026-12-09")], {}))
            self.assertFalse(ids.cn_industries([dict(row, applyDate="2026-11-27")], {}))

    def test_sec_history_requires_exact_symbol_name_date_and_unambiguous_filing(self):
        row = dict(id="deal", name="Figma, Inc.", symbol="FIG", price=33, currency="USD", expectedDate="2025-07-31")
        quote = dict(row, listingDate=row["expectedDate"])
        hit = {"_id": "0001628280-25-037014:figma424b4.htm",
               "_source": {"form": "424B4", "display_names": ["Figma, Inc.  (FIG)  (CIK 0001579878)"],
                           "file_date": "2025-07-31", "sics": ["7372"], "ciks": ["0001579878"]}}
        item = ids.sec_filing_match(hit, row, quote["listingDate"])
        self.assertEqual(item["industry"], "软件产品")
        self.assertIn("FigJam", item["mainBusiness"])
        self.assertIsNone(ids.sec_filing_match(hit, dict(row, symbol="FIGU"), quote["listingDate"]))
        self.assertIsNone(ids.sec_filing_match(hit, dict(row, name="Other"), quote["listingDate"]))
        self.assertIsNone(ids.sec_filing_match(hit, row, "2024-07-31"))
        other = dict(hit, _id="0001628280-25-037015:other.htm")
        response = ids.json.dumps({"hits": {"hits": [hit, other], "total": {"value": 2}}})
        quotes = {"markets": {"us": {"records": {"deal": quote}}}}
        with patch.object(ids.h, "read_json", return_value=quotes), patch.object(ids, "download", return_value=response) as fetch:
            cache = {}
            self.assertEqual(ids.sec_history([row], {}, cache), {})
            self.assertEqual(ids.sec_history([row], {}, cache), {})
            self.assertEqual(fetch.call_count, 1)


class IdentityRetentionTest(TestCase):
    def test_independent_source_failure_drops_only_outdated_identity(self):
        current = {"id": "a", "symbol": "301661", "name": "测试", "applyDate": "2025-02-03"}
        old = {"nameZh": "测试", "symbol": "301661", "applyDate": current["applyDate"]}
        data = {"updatedAt": "2025-02-01", "records": {"cn": {"a": old, "delisted": old}}}
        self.assertEqual(ids.retain_matches(data, {"cn": [current]})["records"]["cn"], {"a": old})
        other = {**current, "applyDate": "2025-03-01"}
        self.assertEqual(ids.retain_matches(data, {"cn": [other]})["records"]["cn"], {})
        self.assertEqual(len(data["records"]["cn"]), 2)
