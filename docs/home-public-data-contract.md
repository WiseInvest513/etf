# Wise Invest 首页接入 WiseTicks ETF 数据

核验时间为北京时间 2026-12-09 01:32。本文供主站首页的 ETF 数据速览使用。

## 公开接口

| 环境 | 已验证地址 |
| --- | --- |
| 生产 | `GET https://www.wise-etf.com/api/daily-board` |
| 本地 | `GET http://127.0.0.1:5555/api/daily-board` |

请求无需登录。一次 GET 得到申购与溢价两个数据集。接口读取 Redis 的当前快照、上次有效快照或产品目录，调用它不会触发采集、写缓存或运行定时任务。

- `schema_version` 当前为 `1.0`。摘要从 `funds.data` 与 `etfs.data` 获取，按六位字符串 `code` 去重，保留前导零。某一组缺失可独立降级。
- `generated_at` 是响应生成时间。`funds.as_of`、`etfs.as_of` 是各组最新字段时点。同组各产品可能有不同日期，显示具体产品时读该行字段。
- `expected.fund_subscription_date` 是额度快照期望日，`expected.etf_close_date` 是场内收盘快照期望日。直接沿用服务端期望日与行级状态。额度的采集窗口、首页旧列表的“最近业务日”和此接口的当日判定可以不同。
- 组级 `status` 可为 `fresh`、`partial`、`stale` 或 `unavailable`。它适合提示覆盖情况；行级状态决定数字是否可用于当前摘要。`source` 为 `cache`、`lkg` 或 `catalog`，场外基金按类别提供来源。即使组内数据来自缓存，也要核对当前性。

## 场外 QDII 申购额度

- 分类用 `daily_board_category`，当前支持 `nasdaq_passive`、`sp500_passive`、`us_active`。名称用 `name`。额度口径为代销／平台展示。
- 优先读取 `subscription_channels.agency` 的 `snapshot_status`、`status`、`as_of`、`daily_limit_cny` 与 `daily_limit`。此对象缺失时，用行级 `subscription_snapshot_status`、`subscription_status`、`subscription_as_of`、`daily_limit_cny`、`daily_limit`。同一行用同一口径的状态、金额和日期；`nav_date`、`nav_as_of` 对应基金净值。
- 计入当前可申购的条件为快照 `fresh`、额度日期等于 `expected.fund_subscription_date`，业务状态为 `open` 或 `limited`，且已知的金额大于 0。明确开放且额度未提供时可计为开放，金额显示“额度未披露”；`limited` 但金额缺失时，仅显示“限额申购，金额待确认”，不计入已确认可申购数量。格式化金额前要求有限数值，`null` 保留为缺失。
- 有当日已核实产品时，可展示“已确认可申购 X 只”，并注明覆盖范围。整组过期或不可用、当日没有核实数据时，展示“当日额度待更新”与查询入口。只有展示范围内各产品的状态都有当日有效记录、且均确认不可申购时，才显示 0 只。
- `suspended` 显示暂停申购。`stale` 若用于历史记录，保留该行原日期并标注“历史参考”；摘要不把这些金额或产品算作当前开放。状态 `unknown`、快照 `unavailable` 或额度日期缺失时显示“待确认”。

## 场内 ETF 溢价

- `premium` 是百分数，例如接口数值 `2.5` 表示 `+2.50%`，负值为折价，确认有效的 0 表示平价。`premium_pct` 为兼容字段。只接收有限数值，缺失值不转成 0。
- 对照场内价格 `market_price` 与基金公布净值 `nav`。价格时点用 `premium_quote_as_of`，兼容 `quote_as_of`；净值时点用 `premium_nav_as_of`，兼容 `nav_as_of`、`nav_date`。按北京时间分别展示，例如“价格 12/08 收盘 · 净值 12/07”，保留响应原始时点用于详细说明。
- 用于当前摘要的行须有有限溢价、两个时点、`premium_snapshot_status === 'fresh'`、`premium_alignment` 为 `aligned` 或 `expected_lag`。取价格的北京时间交易日，与 `expected.etf_close_date` 核对。正常的上一工作日公布净值仍可用于该次参考溢价，页面显示“跨日对照”。场内收盘与正式公布净值的参考值，与盘中 IOPV 分开。
- `stale` 或持续错位的 `misaligned` 行只适用于带时点的历史参考。缺失价格或净值日期、快照 `unavailable` 或字段异常时，摘要回退到完整溢价清单。展示溢价排序时，仅用通过上述检查的行按 `premium` 排序，并写明是对当前有效快照排序。

## 查询与详情深链

| 用途 | 生产地址 |
| --- | --- |
| 申购额度查询 | [QDII 额度](https://www.wise-etf.com/today/qdii-limits) |
| 按分类查额度 | [纳指](https://www.wise-etf.com/today/qdii-limits?index=nasdaq) · [标普](https://www.wise-etf.com/today/qdii-limits?index=sp500) · [主动基金列表](https://www.wise-etf.com/active) |
| 场内溢价清单 | [场内 ETF 按参考溢价降序](https://www.wise-etf.com/etf?sort=premium&direction=desc) |
| 产品详情 | `https://www.wise-etf.com/fund/{code}` 或 `https://www.wise-etf.com/etf/{code}` |
| 横向比较与成本 | [产品对比](https://www.wise-etf.com/tools?view=compare) · [买入成本计算](https://www.wise-etf.com/tools?view=cost) |

WiseTicks 首页使用自己的 [canonical](https://www.wise-etf.com/)，Wise Invest 首页使用 [主站 canonical](https://www.wise-invest.org/)。各自标题和描述应反映本页内容。两站之间使用摘要、教程链接与数据深链，主站教程链接采用文章注册表中的正式地址。

本次生产核验中，额度入口通过 308 跳转到 `/tools?view=query&kind=funds`，纳指及标普的 `index` 筛选随跳转保留。当前生产路由转入工具页后不应依赖主动基金的 `category` 参数预选，主动管理使用 `/active`。

## 主站接入与降级

主站使用服务端 GET，页面内共用一次请求，不把登录凭证带到 ETF 接口。本地和生产响应均带 `Cache-Control: no-store`，实测从 `Origin: https://www.wise-invest.org` 发起请求时，两者均未返回 `Access-Control-Allow-Origin`。因此主站前端不直接从浏览器读取这个跨域接口。

请求设超时并按响应结构验证。首屏用可点击的两类查询入口作为等待状态。超时、非 2xx、结构异常或该组无合格数据时，仍保留标题、简短状态和查询入口。服务端可做单次渲染内去重，源接口已有快照缓存；如以后在消费侧引入跨请求留存，应重新核对期望日与状态，保留原始时点。故障时任何旧值均不得回填为当前摘要。

本次两处接口均返回 HTTP 200、`schema_version: "1.0"` 和 57 条基金、16 条 ETF。两处基金当日期望为 12/09，最近额度为 12/08，均标记 `stale`。本地 ETF 标记 `fresh`，其场内价格为 12/08、净值为 12/07，属于 `expected_lag`。生产 ETF 在同一时段仍标记 `stale`，生产摘要应按响应状态降级。这两组验证结果是现场快照。
