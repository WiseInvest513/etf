export const NAV_GROUPS = [
  { key: "guide", label: "核心介绍", tab: "guide" },
  { key: "learn", label: "ETF 学习", href: "/learn/etf" },
  { key: "nasdaq", label: "纳指基金", tab: "nasdaq" },
  { key: "sp500", label: "标普基金", tab: "sp500" },
  { key: "etf", label: "场内 ETF", tab: "etf" },
  { key: "active", label: "主动基金", tab: "active" },
  { key: "onchain", label: "链上美股", tab: "onchain", featured: true, badge: "新" },
  { key: "qdii", label: "QDII 估值", href: "/qdii" },
];

export const VIP_JOIN_URL = "https://vip.wise-invest.org/join";

export const FOOTER_NAV_ITEMS = [
  { id: "learn", label: "ETF 学习", href: "/learn/etf" },
  { id: "nasdaq", label: "纳指被动" }, { id: "sp500", label: "标普 500" },
  { id: "etf", label: "场内 ETF" }, { id: "active", label: "美股主动" },
  { id: "onchain", label: "链上美股" },
  { id: "chooser", label: "买入成本", href: "/tools?view=cost" },
  { id: "today-limits", label: "今日额度", href: "/tools?view=query&kind=funds" },
  { id: "today-premium", label: "今日溢价", href: "/etf?sort=premium&direction=desc" },
  { id: "qdii", label: "QDII 估值", href: "/qdii" },
];
