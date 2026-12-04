# WiseTicks — ETF、市场信息与学习入口

发布前先读 [2026-12-03 发布准备与交接](docs/release-readiness-2026-12-03.md)。发布候选通过 `scripts/prepare_release.py` 导出，`npm run check:release` 只读检查配置与数据时点。

界面开发先读根目录 [AGENTS.md](AGENTS.md) 与 [共享界面约束](docs/ui-constraints.md)。一级/二级导航、正文宽度、方框、列表、百科、路径和数据口径对所有对话统一生效；公共视觉变量在 `src/platform/ui-tokens.css`。

ETF 阅读字号以用户试用后的最新要求为准：正文、表格内容和常用控件16px，辅助说明14–15px；手机同样保持可读字号。规则集中在 `src/etf/etf-typography.css`，覆盖分类、详情、居中预览、百科和购买路径。产品返回入口至少44px高。列表顶部合并为一行信息与操作，再接筛选和表格；名称允许省略，实际数值和状态完整展示，不使用1.5倍放大列宽。

> 以 ETF 为核心，连接市场信息、投资工具与系统学习；加密行情和快讯使用 EquationNews。

## 旧 ETF 界面收敛（2026-11-25）

用户确认清理低价值的独立页面。`/today/qdii-limits` 合并至工具的基金额度查询；`/today/etf-premium` 合并至场内 ETF 的溢价排序；`/chooser` 合并至买入成本计算；`/lazy` 收回 ETF 学习入口；`/export` 合并至查询表格的 CSV 导出。旧地址保留永久跳转与客户端兼容，退出 sitemap，停止生成独立 SEO 落地页。额度历史和 API 数据保留。

## 功能概览

- **场外基金对比**：纳指被动、标普500被动、美股主动三大分类，对比费率、规模、自然年度与滚动收益
- **场内 ETF**：溢价率、跟踪误差、日均成交一览
- **每日快照**
  - 昨日涨跌：各基金实际日涨幅（非指数估算）
  - 近1年滚动涨幅
  - 场外申购状态与额度、场内收盘溢价率
- **历史数据**：年度涨跌幅（1990-2025）、关键周期 CAGR、汇率历史
- **今日简报**：每日自动生成市场摘要
- **自选 & 对比**：最多4只基金横向对比
- **加密市场**：新闻时间线、CZ / 何一与马斯克推文、理财提醒；全市场市值矩阵、情绪指数、清算分布与规则化市场阶段观察

## WiseTicks 页面与组件

五个主栏目使用 `src/platform/` 的统一导航、卡片、蓝/青/金/紫配色、真实品牌标识和原生 emoji。
卡片悬浮上移 4px；系统开启“减少动态效果”时取消位移。手机端保留五个栏目，福利、VIP 和群聊收纳到更多入口。

| 入口 | 复用内容 |
|------|----------|
| `/` | 真实市场快照、ETF 额度/溢价快览、自选、原有持仓与市场参考 |
| `/nasdaq`、`/sp500`、`/active`、`/etf` | 原基金与场内 ETF 列表、筛选、排序、比较和详情链接 |
| `/indices` | 原首页的指数、月度收益、历史溢价、PE 参考、持仓与汇率分析 |
| `/qdii` | 原 Wise ID 登录门与 QDII 快照；不改变测试访问门配置 |
| `/tools` | 跨分类额度查询、公开产品对比、买入成本计算；查询结果直接导出 CSV |
| `/learn`、`/learn/etf` | 原 ETF 学习文章，并连接 CHAIN 和主站教程 |
| `/crypto` | 新增真实行情与快讯；没有有效数据时显示待更新，不使用模拟价格 |
| `/stocks` | 快讯、宏观、财报、赛道、公司与观察工作区；新闻和日历仍是注明采集日期的手动快照 |

ETF 抓取、Redis 数据键、定时任务和 Wise ID 客户端配置继续复用。旧场内外选择器的自动评分、路径推荐和长期曲线已移除，工具只做公开资料对比与明确假设下的买入成本计算。
限购快览会核对数据日期和状态；旧记录显示“待确认”。溢价继续区分历史参考和实时估值口径。
品牌展示更新为 WiseTicks，正式域名、canonical、SSO 回调仍沿用当前配置；域名切换需要单独发布处理。

### EquationNews 接入与隔离

前端只请求本站 `/api/crypto/market`、`/api/crypto/news`，由 `api/crypto_feed.py` 适配上游：

- 行情：`https://eqn.news/api/v1/market`，按字段表解析 BTC / ETH、全市场币种及 `g`（总市值）、`fng`（情绪日值）、`liq`（清算）。历史市值从十亿美元、清算从百万美元统一转成 USD，各模块保留上游自己的日期。
- 快讯：`https://api.eqn.news/public/v1/news`，保留原始时间、频道、币种、游标和出处。
- 行情/快讯按需批量更新，服务端快照缓存 60 秒；浏览器每 60–65 秒检查，后台标签页与离线时暂停，失败逐步退避。同页请求合并，切换页面复用短期快照，连续手动刷新也有 10 秒保护。
- Redis 使用独立 `wiseticks:crypto:v1:` 命名空间、每份快照的跨实例更新锁和每秒一次上游访问门；暖实例缓存过期后先读共享快照，不增加 ETF cron。无 Redis 的本地环境仅保证进程内去重。
- 公开新鲜快照支持 gzip、ETag/304、最多 15 秒浏览器缓存与 30 秒 CDN 缓存；过期快照、关键词搜索和历史分页不进入 CDN 缓存。缓存时长受快照与报价剩余有效期限制，编码结果复用，避免重复压缩。
- 遵守 ETag/304 和 429/Retry-After；上游故障时展示带原始日期的上次快照。没有快照时返回 503 和重试时间。
- 行情缺失 BTC/ETH、无效价格、未来或回退时间均不能覆盖有效快照。超过 5 分钟的价格标记为 stale。
- 常用行情/频道快照保留 7 天；任意关键词和历史分页缓存只保留 5 分钟，进程缓存最多 64 项。

`/crypto` 默认打开三栏快讯工作区；`?view=market` 打开行情看板。左侧只保留新闻、人物/理财、交易所公告与行情异动频道。CZ 与何一使用上游联合频道 `cz`，马斯克为 `elon`，理财提醒为 `earn`；另保留 `main/binance/korea/pricechange/major/oi`。每条时间线使用 WiseTicks 品牌标识，页面隐藏数据源标注，保留“查看原文”链接与实际发布时间；详情可查看英文和明确标注的上游 AI 公告摘要。关键词搜索范围为近30天。历史分页独立于最新页轮询，翻页后仍可刷新最新内容。

前端校验市场响应结构；旧API只返回BTC/ETH报价或关键指标缺失时显示明确提示与重试入口，自动重试且不覆盖完整快照。本地API修改后须使用热更新服务，避免页面代码与API进程版本不一致。

行情支持矩阵前50/100/200、1h/24h/7d颜色窗口、市值/平方根市值权重，以及1h/4h/24h清算分布。市场阶段由 `src/crypto/market-model.js` 的透明规则推导，不宣称牛熊拐点；前端可展开阈值。阶段要求行情≤5分钟、总市值≤30分钟、清算≤15分钟、情绪≤48小时，原生资产前500有效样本≥50且覆盖率≥80%，更新失败或关键数据缺失即暂停。情绪为日值，清算历史为UTC自然日，与滚动24h口径不同。没有新增外部收费服务、推送任务或ETF定时任务。

行情下方的全部币种表复用同一份市场快照，展示上游覆盖的约1000个币种：价格、1h/24h/7d涨跌、市值、24h成交额、流通量和7日采样走势。默认每页50行；搜索、分类、排序、分页与币种详情都在本地完成，不新增行情请求。图标懒加载并使用上游不可变静态缓存。手机保留固定币种列，其余字段横向滚动；上游缺失字段显示空值，旧报价标记延迟。

限制与字段说明见 [EquationNews API 文档](https://eqn.news/api-docs)。本次没有接入美股新闻或财报 API。

## 数据说明

| 字段 | 来源 | 说明 |
|------|------|------|
| 运作费率 | 天天基金 API | 管理费 + 托管费（年化），不含申购赎回费 |
| 近1年滚动 | 东方财富基金 API | 最近一年滚动涨幅，每日更新 |
| 昨日涨跌 | 天天基金 API | 各基金实际日涨幅 |
| 25年涨幅 | 产品目录 | 2024 年末累计净值至 2025 年末累计净值 |
| 规模 / 费率 | 产品目录 | 低频刷新，保留报告期 |
| 跟踪误差 | 东方财富 F10 特色数据页 | 年化跟踪误差，每日核验，保留上游披露日 |
| 申购状态 / 额度 | 东方财富基金 API | 每日更新；未知不会显示成暂停 |
| ETF 溢价率 | 东方财富行情 + 最新公布净值 | 工作日收盘后更新，任一侧缺失则不重算 |
| USD/CNY | Yahoo Finance | 后端统一快照，失败时标记 stale |

## 技术栈

- **前端**：React 19 + Vite + Recharts
- **后端**：FastAPI (Python) + uvicorn
- **部署**：Vercel（前端 + API Serverless）

## 本地运行

```bash
# Node 22 与 Python 3.12；先创建隔离 Python 环境
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci

# 启动（同时启动前端 :5555 和后端 :8000）
# 本地如需手动调用 cron，请在 .env.local 设置 APP_ENV=development。
npm run dev
```

`dev:api` 优先使用仓库 `.venv`，不再误用 macOS 自带 Python 3.9。前端及 `/api` 入口始终是5555，8000只供内部代理。

访问 http://localhost:5555

生产环境必须设置 `CRON_SECRET`、Wise ID OIDC 凭据和 Upstash Redis；
cron/admin 接口默认关闭匿名访问。可参考 [`.env.example`](./.env.example)。

## Wise ID 统一登录

WiseTicks 不保存邮箱密码或向浏览器签发长期 JWT。用户通过 Wise Invest 的
OIDC Authorization Code + PKCE 登录，回调后由 WiseTicks 在 Redis 中建立
30 天可撤销会话，浏览器只持有 `HttpOnly` 会话 Cookie。

在 Wise Invest 的 SSO 后台为 `wise_etf` 登记以下回调地址：

```text
https://www.wise-etf.com/api/auth/callback/wise
http://localhost:5555/api/auth/callback/wise
```

生产环境只需配置 `WISE_AUTH_CLIENT_SECRET`。会话签名密钥会通过用途隔离的
SHA-256 从 Client Secret 自动派生，正式回调地址默认使用 `www.wise-etf.com`。
真实 secret 只能保存在本地或 Vercel 环境变量中，不能使用 `VITE_*` 前缀，
也不能提交到 Git。只有切换主域名时才需要覆盖 `WISE_AUTH_REDIRECT_URI`。

## 更新节奏

| 北京时间 | 任务 | 内容 |
|---------|------|------|
| 工作日 10:10/10:20/10:30 | `/api/cron/funds/{category}` | 三类场外基金错峰更新净值、滚动一年、昨日涨跌、申购状态/额度、跟踪误差；周末不接受上游的闭市状态 |
| 工作日 15:30 | `/api/cron/etfs` | ETF 收盘行情、最新公布净值、滚动一年、跟踪误差与溢价率 |
| 工作日次日 07:30 | `/api/cron/prem` | 补齐历史溢价快照 |

### QDII 估值 v3（默认影子运行）

QDII 估值不再由用户访问页面时临时抓取。受保护的后台任务先更新季度持仓，
再用 Yahoo 批量行情（缺失时才调用对应市场备用源）生成 Redis 快照；公开接口
只读最后一次已验证快照。行情或汇率不完整时只发布短期 `partial`，不会覆盖
永久 Last-Known-Good。

| 北京时间 | 任务 | 内容 |
|---------|------|------|
| 每日 08:10–08:25 | `/api/cron/qdii/holdings/{batch}` | 4 个持仓批次，A/C 份额共用组合 |
| 工作日 09:00–15:45 | `/api/cron/qdii/quotes-asia` | 亚洲交易时段，每 15 分钟 |
| 工作日 16:00–次日 08:55 | `/api/cron/qdii/quotes`（含 late 别名） | 美股盘前/盘中/盘后，每 5 分钟 |

公开读取接口是 `GET /api/v2/qdii/valuations`。生产前端默认显示“逐步上线中”
的内部测试访问门，未解锁时完全不轮询；完成最终验收后设置
`VITE_QDII_ENABLED=true` 可移除访问门。周末可验证周五收盘快照、缓存和
公式，真实盘前/盘中切换需在下一个交易日验收。

本地 5555 可使用独立 QDII 文件，避免开发时依赖长期未更新的共享发布缓存：
在 `.env.local` 设置 `WISEETF_LOCAL_QDII_SNAPSHOT` 为本工作区
`_work/local-qdii-snapshot.json` 的绝对路径，运行
`python3 scripts/refresh_local_qdii.py --watch`（去掉 `--watch` 只更新一次）。
该进程复用现有季报解析与估值公式，每日核对持仓、每5分钟采集行情，原子写本地文件；
Redis 写入全部禁用，不调用 cron、不改数据库。只有本机地址且非部署环境会读取此文件，
公开接口仍不抓上游并继续按会员过滤。文件超过15分钟显示历史状态，失败保留原值与原日期。
这不修复或替代线上任务的部署与运行状态，原14项 cron 配置保持不变。
估值图片区分行情时点、快照生成、规模报告期、净值与持仓日期，导出时间单独标注。

工具与学习现已接入 `src/tools/PublicTools.jsx` 和 `src/learn/LearningDirectory.jsx`，
开发及正式构建使用同一入口。查询支持当前筛选 CSV 导出及按需读取已有额度历史；
没有存档的日期不补造。旧 `view=cost/query/compare` 工具链接继续可用，个人数值参数会清除。

规模、费率和已经完结的 2025 自然年度收益来自低频产品目录，不随每日
cron 重复抓取。需要刷新时先只读检查，质量门通过后再原子写入：

```bash
python3 scripts/refresh_catalog_metadata.py
python3 scripts/refresh_catalog_metadata.py --write
```

基金列表、QDII 产品资料和工具公开快照在读取时按字段日期合并最新目录：
新报告期的规模不会被旧行情缓存覆盖，目录文件更新后无需清空日更缓存。
规模保留实际报告期，跟踪误差保留独立披露日；近一年滚动收益、日涨跌和净值
继续使用东方财富各基金最新公布净值日，不把元数据抓取日当作收益截止日。

上游部分失败只会进入短期热缓存；完整永久快照不会被残缺结果覆盖。

## 项目结构

```
├── api/
│   ├── index.py        # FastAPI 路由、provider 与快照发布
│   ├── crypto_feed.py  # 隔离的 EquationNews 行情、快讯与缓存
│   └── wise_etf/       # 无副作用的数据契约、规范化与计算
├── catalog/            # 唯一产品目录与 JSON Schema
├── scripts/            # 目录 bootstrap / 低频元数据刷新
├── src/
│   ├── App.jsx         # React 前端主文件
│   ├── platform/       # 统一组件、栏目与原数据快览
│   ├── crypto/         # 行情、快讯、筛选与刷新
│   └── data/           # Web 数据模型与契约测试
├── tests/              # Python 数据/缓存/目录契约测试
├── public/             # 静态资源
├── vercel.json         # Vercel 部署配置
└── requirements.txt    # Python 依赖
```

## API 接口

| 接口 | 说明 |
|------|------|
| `GET /api/funds/nasdaq_passive` | 纳指被动基金列表 |
| `GET /api/funds/sp500_passive` | 标普500被动基金列表 |
| `GET /api/funds/us_active` | 美股主动基金列表 |
| `GET /api/etfs` | 场内ETF列表 |
| `GET /api/live_data` | 兼容旧客户端的每日字段快照 |
| `GET /api/monthly-returns` | 最近12个完整自然月收益 + 当月 MTD |
| `GET /api/market-sentiment` | VIX、CNN 情绪、PE 与指数快照 |
| `GET /api/overview` | 总览统计数据 |
| `GET /api/news` | 今日简报 |
| `GET /api/crypto/market` | 全市场币种、价格/涨跌/成交额/供应量/采样走势、市值、情绪与清算快照及原始时间 |
| `GET /api/crypto/news` | 加密快讯；支持 channel、coin、query、before、limit |
| `GET /api/v2/qdii/valuations` | QDII v3 已验证估值快照，保留原有会员权限过滤 |
| `GET /api/risk/drawdown/{code}` | 已收录产品的近一年累计净值最大回撤，含窗口、观察数与原始净值日 |

### ETF 列表与详情

2026-11-25 的界面迭代统一了全局导航和 ETF 二级导航：基金清单保留平铺数据、近一年滚动与近一年回撤，2025 全年表现放在产品详情。主动 QDII 与被动产品共用居中预览和独立详情；旧侧边抽屉已移除。原有自选、简约、主题、导出与权限过滤仍可用。

`/etf/encyclopedia` 提供纳斯达克100、标普500、道琼斯工业指数的介绍、方法、风险和参考ETF持仓；`/guide` 共用这些资料与三种购买方式矩阵，原详细教程保留在展开区域。

`GET /api/index-reference/{NDX|SPX|DJI}` 分别读取 Invesco QQQ、Vanguard VOO、State Street DIA 官方披露。每 6 小时按需检查独立 `wiseticks:index-reference:v2:` 缓存，保留 90 天；日期倒退、未来披露、重复或不足十项的权重不会覆盖有效快照。仓位不按比例放大，VOO 月度披露与其他产品的日度披露分别显示。随代码附带的是已核验的真实披露快照；刷新失败保留原始报告期。

`GET /api/market/charts/{NDX|SPX|QQQ|DJI|BTC|ETH}?period={1h|4h|1d|1w}` 提供 Yahoo Finance 真实 OHLC、成交量、币种与原始行情时点；4小时线由实际小时线聚合。日/周线缓存30分钟，小时线缓存5分钟，失败退避2分钟，最多两个并发来源请求，独立缓存前缀 `wiseticks:market-charts:v2:`。首页 BTC/ETH 图表与现有加密资讯来源分别标明，不用价格折线合成蜡烛。涨跌按前收口径显示；原始日期不会因刷新页面而更新。

上述两个服务不增加或修改现有14项 cron，不写入原基金额度、溢价和 QDII 发布缓存。主动基金估算沿用原权限过滤后的快照；历史行情会明确标为历史，缺失价格保留空值。

首页 K 线与原市场指标之间的交易时钟通过 `GET /api/market/session` 读取服务器时间及未来15天的交易区间（`Cache-Control: no-store`）。前端使用单调时钟按秒推进、每分钟及页面恢复可见时重新校时，切换时段不必等待新行情。北京时间与美东时间分别显示日期；交易时段按 `America/New_York` 换算，覆盖夏令时、周末、2026—2028已公布休市日及提前收盘。日历来源为 [NYSE](https://www.nyse.com/trade/hours-calendars)，盘前、盘后与2026-12-06起夜盘规则参考 [Nasdaq交易时间](https://www.nasdaq.com/market-activity/stock-market-holiday-schedule) 和 [23/5说明](https://www.nasdaq.com/newsroom/nasdaq-explains-what-is-23-5-trading)。超出已核验日历范围显示“时段待确认”；这是计划交易时段，不代表行情时效或个股停复牌状态。

状态栏的市场快讯通过 `MarketSessionBar` 的 `news` 数据入口预留，目前不请求快讯源、不展示样例消息；接入时传入 `title`、`url`、`source`、`published_at` 即可显示标题、原文来源与时间。现有 VIX、QQQ估值、汇率与产品数量继续保留。此接口不读写行情或基金快照、不新增定时任务。

列表保留代码、名称、C 类代码、费率、规模、跟踪误差、代销额度等既有字段；补充最新净值、参考估算、近一年最大回撤。2025 全年收益保留在详情的“表现与历史”，不再占用列表宽度。列表支持列显示设置，默认完整展示；窄屏保留横向滚动并固定代码。

点击参考估算打开产品预览。主动基金复用原有、经过权限过滤的持仓与股票快照；贡献单位为百分点，计算为“披露权重 × 股票涨跌 / 100”，缺失行情不当作零、不放大权重。被动产品尚未取得独立基金持仓时，仅标记展示有原始报告期的 QQQ / VOO 参考持仓和指数参考涨跌，不能作为该基金的完整估算净值；RSP 等权产品不套用市值加权持仓。旧快照显示历史日期。

回撤服务只读取东方财富历史累计净值，使用最新观察日向前 365 天的窗口及边界前最近一个基准观察，基准最多偏差 14 天。完整窗口至少 160 个观察值，不能有超过 31 天的断档；不足则不输出数值。独立 `wiseticks:fund-risk:v1:` 缓存每 6 小时更新，保留 30 天，失败保留原值和原日期并退避。客户端与单实例各限制最多两个并发冷请求。服务不写入原有基金、限购、溢价或 QDII 缓存，也不新增或修改 cron。

## 迁移校验

### 40 年指数历史与统一 ETF 页面（2026-11-25）

ETF 主入口沿用兼容地址 `/indices` 展示总览，二级导航不再另列“指数与汇率”。各分类去掉重复行情横幅；基金列表保留原有字段、筛选、自选、对比、列设置与居中预览。购买路径改为三张详细卡片及费用/操作核对；链上美股改为产品结构、持有人权利、教程和可调成本模型，默认不赋予任何路径回报优势，未投入金额仍保留为现金。

`GET /api/index-history/{NDX|SPX|DJI}` 提供 40 年日收盘统计：累计涨幅、年化、先买后卖的最大上涨区间、最大回撤、完整回本区间与单列的未恢复区间。价格指数按美元计算，不含股息、汇率、费用、税费与通胀；图按月末抽样并保留关键日期，统计使用全部实际日线。只纳入已结束的正常交易日线，包含提前收盘处理。

核验基线保存在 `api/index_history_snapshot.json`：纳指/标普及1992年后的道琼斯来自 Yahoo Finance；道琼斯更早日线来自 [Steve Miller 的 stevedata / Pinnacle Systems](https://svmiller.com/stevedata/reference/DJIA.html)，来源段在接口和界面分别标注。基线发布时三者共同窗口为1986-11-24至2026-11-24，各10077个观察。此后按已取得的最新日线滚动窗口，日期不会因打开页面而刷新。

历史服务使用独立 `wiseticks:index-history:v1:` 前缀，每6小时按上次日线向前7天增量合并；验证40年覆盖、日线连续性、重复/非法/未来数据后才发布。单实例最多两个上游并发，每指数互斥；失败退避5分钟并保留原始有效数据与日期。此服务不写入原市场/基金缓存，不修改原14项 cron。

界面规则入口为根目录 `AGENTS.md` 与 `docs/ui-constraints.md`。所有并行开发对话应先读取这两个文件；公共导航来自 `platform-model.js`，宽度等共享变量来自 `ui-tokens.css`。

```bash
node --test src/**/*.test.js
python3 -m unittest discover -s tests
npx eslint src/platform src/crypto src/App.jsx
npm run build
```

`tests/test_platform_migration.py` 固定原有 14 条 cron 配置及 UTC 时刻，并校验加密路由参数。
`tests/test_crypto_feed.py` 覆盖失败回退、跨实例并发去重、限流、gzip/304、缓存有效期、字段变化和缓存隔离；`src/crypto/*.test.js` 覆盖浏览器请求合并、退避、币种筛选/排序与采样曲线解析。
构建继续生成并校验产品、分类、学习和每日数据的静态 SEO 页面。构建取不到每日快照时显示待更新，不能填入旧目录中的模拟每日字段。
本地验收不会主动触发生产 cron，也不能替代正式环境的 Wise ID 完整授权和交易时段验收。
