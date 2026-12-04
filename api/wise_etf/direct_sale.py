"""Official fund-company direct-sale entry links.

These URLs are curated official company sites, used only as an entry point
when a verified, channel-specific purchase-limit feed is not available.
They must never be scraped for live 直销 numbers.
"""

from typing import Any, Dict, Optional, Sequence, Tuple


# Longer aliases first so "景顺长城" is not swallowed by "长城".
_COMPANY_ENTRIES: Tuple[Tuple[Tuple[str, ...], str, str], ...] = (
    (("华泰柏瑞基金", "华泰柏瑞"), "华泰柏瑞基金", "https://www.huatai-pb.com/"),
    (("景顺长城基金", "景顺长城"), "景顺长城基金", "https://www.igwfmc.com/"),
    (("创金合信基金", "创金合信"), "创金合信基金", "https://www.cjhxfund.com/"),
    (("浦银安盛基金", "浦银安盛"), "浦银安盛基金", "https://www.py-axa.com/"),
    (("国海富兰克林", "国富基金", "国富"), "国海富兰克林基金", "https://www.ftsfund.com/"),
    (("汇添富基金", "汇添富"), "汇添富基金", "https://www.99fund.com/"),
    (("易方达基金", "易方达"), "易方达基金", "https://www.efunds.com.cn/"),
    (("华宝基金", "华宝"), "华宝基金", "https://www.fsfund.com/"),
    (("天弘基金", "天弘"), "天弘基金", "https://www.thfund.com.cn/"),
    (("银华基金", "银华"), "银华基金", "https://www.yhfund.com.cn/"),
    (("嘉实基金", "嘉实"), "嘉实基金", "https://www.jsfund.cn/"),
    (("长城基金", "长城"), "长城基金", "https://www.ccfund.com/"),
    (("富国基金", "富国"), "富国基金", "https://www.fullgoal.com.cn/"),
    (("大成基金", "大成"), "大成基金", "https://www.dcfund.com.cn/"),
    (("华夏基金", "华夏"), "华夏基金", "https://www.chinaamc.com/"),
    (("南方基金", "南方"), "南方基金", "https://www.nffund.com/"),
    (("博时基金", "博时"), "博时基金", "https://www.bosera.com/"),
    (("国泰基金", "国泰"), "国泰基金", "https://www.gtfund.com/"),
    (("摩根基金", "上投摩根", "摩根"), "摩根基金", "https://www.cifm.com/"),
    (("万家基金", "万家"), "万家基金", "https://www.wjasset.com/"),
    (("招商基金", "招商"), "招商基金", "https://www.cmfchina.com/"),
    (("宝盈基金", "宝盈"), "宝盈基金", "https://www.byfunds.com/"),
    (("华安基金", "华安"), "华安基金", "https://www.huaan.com.cn/"),
    (("广发基金", "广发"), "广发基金", "https://www.gffunds.com.cn/"),
    (("建信基金", "建信"), "建信基金", "https://www.ccbfund.cn/"),
)


AGENCY_SOURCE = "eastmoney_basic"
AGENCY_SOURCE_LABEL = "东方财富基金接口"
AGENCY_CHANNEL_LABEL = "代销 / 平台展示"
DIRECT_CHANNEL_LABEL = "基金公司直销"
AGENCY_CALIBER_NOTE = (
    "该数字来自东方财富基金接口，更接近代销或平台展示，不是全部渠道，"
    "尤其不能当成基金公司直销额度。额度可能滞后，下单前请以基金公告和实际购买渠道为准。"
)
DIRECT_UNAVAILABLE_NOTE = (
    "暂无已核验、可稳定区分直销额度的公开数据源，因此不展示直销数字。"
    "请以基金公司直销页面和最新公告为准。"
)


def resolve_direct_sale_entry(
    name: Any = None,
    company: Any = None,
    code: Any = None,  # noqa: ARG001 - reserved for a future per-fund override
) -> Optional[Dict[str, str]]:
    """Return a stable official direct-sale entry, or None if the company is unknown."""

    parts: Sequence[str] = tuple(
        str(value).strip() for value in (company, name) if value is not None and str(value).strip()
    )
    if not parts:
        return None
    text = " ".join(parts)
    for aliases, official, url in _COMPANY_ENTRIES:
        if any(alias and alias in text for alias in aliases):
            return {
                "company": official,
                "entry_url": url,
                "entry_label": f"{official}直销入口",
            }
    return None
