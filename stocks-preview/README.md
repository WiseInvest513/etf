# 美股研究原型

入口：http://localhost:5555/stocks 。2026-12-03 已通过 `src/stocks/StocksPage.jsx` 接入主应用，替换美股占位页，按需加载本目录已有工作区、样式与共用报价 Provider；复用唯一的 WiseTicks 导航、登录和页脚。源码目录名保留，避免重写已完成内容。

旧 `/stocks-preview`、`/stocks-preview/` 和 `/stocks/preview` 自动转到 `/stocks`，保留公司档案及视图等查询参数。兼容 HTML 入口转交主应用，不再单独挂载第二套外壳；公司图标通过 Vite 资源导入进入正式构建，不依赖开发目录 URL。本地接入不表示已部署，数据覆盖与视觉仍按实际标识和用户验收为准。

## 本轮可用

- 导航：快讯 / 宏观 / 财报 / 赛道 / 公司 / 观察，名称来自共享 `platform-model.js`。事件日历为单独工具入口。支持浏览器前进/后退，旧 `view=recap` 转到观察。
- 公司目录：64家主要覆盖公司；中文/代码/产品搜索、赛道与编辑重点名单筛选、价格排序。独立公司档案 `/stocks/companies/MU?tab=earnings` 可复制、刷新恢复，与快览复用内容；兼容旧查询地址，候选观察保留已有研究资料；基金数据依旧走授权接口。
- 事件日历：`?view=events`，本周 / 未来30天 / 全部已收录；宏观、美联储、财报与电话会议、交易安排合并显示。北京/美东精确时间转换，未知时刻保留美东日期和盘前/盘后。官方记录优先，会议跨度与电话会议不合并成虚假的发布时间。
- 观察：`?view=observations`，盘前关注、收盘复盘、每周观察、专题跟踪。真实证据与待验证问题分开，当前标记为研究底稿，不冒充已发布观点。收盘统计严格限制同日常规时段；不是全市场样本。
- 赛道：精选8个 / 完整16个，6方向筛选，涨跌排序，64家公司公开行情快照，进入产品与公司。
- 财报：周历、月历、结果，中文/代码搜索，时段与重点公司筛选，官方日程、估计日程区分。月历手机转为日期列表。
- 公司：业务入口、报价及真实5日收盘走势、财报、国内基金、相关新闻。美光完整财报样板取自官方 FY2026 Q4 发布；其他公司没有核验的字段保持缺失。
- 国内基金：反向匹配 `/api/v2/qdii/valuations` 返回的可见持仓。保留原权限、报告期与数据时点；没有复制受限基金数据到公开 JSON。
- 新闻：Yahoo RSS、Federal Reserve 官方 RSS、已核验公司 IR 公告。标题译文保留英文原文、原始URL和发布时间；栏目示例独立切换。

## 数据边界

| 内容 | 目前来源与状态 | 后续接入 |
| --- | --- | --- |
| 股价、涨跌 | 已接共用 QDII 缓存的只读接口与共享前端状态；未覆盖公司显示带日期的历史归档 | 补齐证券池、独立证券质量门禁、持久化日线；见 [数据方案](../docs/stock-quote-data.md) |
| 日历 | Nasdaq 2026年11月关注公司日程，41条；再叠加美光与博通两条官方确认 | 覆盖更多月份、官方确认更新、取消/改期历史 |
| 财报 | 美光官方披露的 GAAP 结果及 Non-GAAP 指引，分别呈现 | 同口径市场预期快照、更多公司、事件窗口股价反应 |
| 基金 | 现有授权接口，源数据可能更新，按实际报告期显示 | 接入更新季报、基金份额归组、明确未覆盖范围 |
| 新闻 | 原型手动采集标题，不复制文章全文；去掉不相关的美联储行政公告 | 正式供应商、去重、公司实体映射、翻译审核、更新链 |

手动采集脚本为 `collect-public-snapshots.py`，只写此目录的 `data/`。没有创建计划任务、触发生产 cron 或改变原有14项任务。

行业变化是已覆盖主要成分的同日等权变化，不是官方指数，也不是行业全覆盖。`chartPreviousClose` 是图表区间基准，不能当昨日收盘；采集优先使用供应商日涨跌字段。缺失数值不填0。报价对应的交易日与采集日可以不同。

电话会议时间与财报发布时间是两个字段。美光官方只确认电话会议时刻；UI 不把该时刻标成结果发布时间。Nasdaq 日期在未有公司核验时仍标估计。

## 新闻与日历供应商评估

建议先以公司 IR + Fed / BLS / BEA 官方发布作为事实层，再选一个授权新闻源与结构化财报源。不要把参考网站当生产数据接口。

| 候选 | 已核对的能力 | 本项目用途与待确认 |
| --- | --- | --- |
| [Benzinga](https://www.benzinga.com/apis) | 新闻、公司公告、异动原因、财报日程与结果等产品 | 优先评估快讯与事件跟踪；需确认中文覆盖、站内展示授权与报价 |
| [FMP 新闻](https://site.financialmodelingprep.com/developer/docs/stable/stock-news) + [财报日历](https://site.financialmodelingprep.com/developer/docs/stable/earnings-calendar) | 带ticker的标题/链接，日历日期、EPS估计与实际 | 适合统一结构化接入；需确认历史预期、GAAP口径、商业许可与计划额度 |
| [Finnhub](https://finnhub.io/docs/api/company-news) | 作为公司新闻/财报候选保留 | 本次文档正文未能读取，尚未完成字段与授权验证，不据此作最终选型 |

没有采购、创建账号、保存 API Key，或宣称已取得商用新闻再分发许可。生产接入应由服务端保存凭据，聚合缓存、按供应商额度拉取，前端读取快照；避免每个卡片独立轮询。

建议新闻记录字段：`id, provider, source_url, original_title, title_zh, published_at, updated_at, symbols, sectors, event_id, category, translation_status`。财报记录另存 `fiscal_period, release_at, call_at, exchange_date, session, confirmation, actual, consensus_as_of, consensus_basis, guidance, source_url`。这让新闻、财报、赛道和基金关联共用主体，而不是各页复制内容。

## 参考与核验

- [BLS 2026年11月](https://www.bls.gov/schedule/2026/11_sched.htm)、[12月](https://www.bls.gov/schedule/2026/12_sched.htm)、[BEA 日程](https://www.bea.gov/news/schedule)、[FOMC 日程](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)：2026-11-25 人工核对，11条宏观/会议记录，代码保留具体来源。未来改期需要重新核验；未接入实际值或一致预期。
- [NasdaqNav](https://nasdaqnav.top/overview)：用户截图中的赛道卡片与公司详情组织；本次页面抓取不可用，未使用其数值作来源。
- [投资导航财报日历](https://invest-nav.com/tools/earnings-calendar/)：周/月切换、公司图标、盘前盘后与重点过滤。
- [TradingView 财报日历](https://www.tradingview.com/earnings-calendar/?countries=us)：日期、时区、预期/实际与公司详情的衔接。
- [美光财报](https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Fiscal-Fourth-Quarter-and-Full-Year-2026-Results/)、[美光电话会议](https://micron.gcs-web.com/node/51226/pdf)、[博通电话会议](https://investors.broadcom.com/node/64841/pdf)。
- [NYSE 休市安排](https://www.nyse.com/trade/hours-calendars)。

概念图只用于视觉探索；保留 WiseTicks 实际共享导航和尺寸、原16赛道分类、真实公司映射。未采纳概念图生成的虚构日历、公司持仓和不正确成分。功能检查不代表用户视觉验收。

验证：`node --test stocks-preview/*.test.js`，以及 `eslint stocks-preview/*.jsx stocks-preview/*.js`。浏览器测试临时脚本置于仓库外，覆盖1512/1717/1024/390px、筛选、排序、URL恢复/返回、公司财报与基金跳转；Browser插件未提供，使用本机Playwright Chrome。截图与检查记录在对话可视化目录中，不写入源码仓库。
