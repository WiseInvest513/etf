# HOLD 公开披露频道

## 范围与入口

本频道迁入公开披露事实与计算，不迁入个人投资账本、文章、股东信、演讲正文或旧站应用。源项目 `../hold` 只作为本次只读迁移来源；当前构建、展示、采集和核验均只依赖 WiseTicks 自己的文件及 SEC 等原始来源。

| 页面 | 路由 |
| --- | --- |
| 名人持仓与关联机构 | `/hold`、`/hold/celebrities/:id`，可用 `?kind=CALL` 等切换证券类别 |
| 机构目录 | `/hold/institutions` |
| 机构两季详情、季度变化、股票 / CALL / PUT / WARRANT / PRN 与 CSV | `/hold/institutions/:id` |
| 同报告期共同持仓与 CSV | `/hold/common`，可带 `?fund=buffett&fund=duan`，保留范围、排序和所选标的 |
| 公司反查 | `/hold/companies`、`/hold/companies/NVDA` |
| 主站公司链接兼容 | `/hold?symbol=NVDA`，显示同一公司内容，canonical 为 `/hold/companies/NVDA` |
| 名人披露与明细 CSV | `/hold/celebrities`、`/hold/people/pelosi` |
| 七巨头持仓矩阵、股数变化与投资 / 合作 | `/hold/mag7` |
| Form 4 类型筛选、分页、CSV | `/hold/activity` |
| 特朗普资产、交易、政府相关企业计划 | `/hold/trump` |
| 口径与更新说明 | `/hold/methodology` |

实际已收录的公司页与 `/stocks?view=companies&symbol=NVDA` 双向连接；无 HOLD 覆盖的公司使用持仓检索入口，无美股档案的证券使用公司目录入口，原有财报、产业、相关新闻和主站研究入口继续复用。学习页、全站页脚、旧 QDII 入口进入本地 `/hold`；WITNESS 入口统一到 `https://www.wise-invest.org/witness`。智慧文集统一到 `https://www.wise-invest.org/anthology`。其中机构详情 `buffett`、`duan`、`lilu` 的文集入口分别带同名 `?person=` 筛选，其他页面保留通用目录；机构报告名称与主体不改称个人持仓。运行时与静态 SEO 使用同一链接规则。

## 数据与证据

- `data/hold/13f/`：23 家机构的 2026 Q3 / Q2 快照，44 份实际季度快照（1 家缺少两季报告），90 份归档原件；保留 reportDate、filingDate、fetchedAt、SEC URL、SHA-256、金额单位与修订信息。缺失不按零计算。
- `data/hold/public-actions/`：七巨头非衍生证券 Form 4，当前 241 条事件、63 份相关 XML 原件。P/S、授予、扣税、行权等类型分列，10b5-1、更正、直接 / 间接所有权分别保留，不把遗漏价格填成 0。
- `data/hold/celebrity-disclosures.json`：核对过的 PTR、OGE 和历史 13F 摘录。交易日、申报日期、报告期、金额区间、所有者与原件页码保持原样；未核验人物显示明确状态。没有迁入旧 `people-archive.json` 中的估算配置饼图。
- `data/hold/strategic-investments.json`、`trump.json`：逐项注明官方来源与事件日期；政策活动、企业投资计划、收入、个人受益持股及实体权益不混加。
- `data/hold/fund-profiles.json`、`people.json`：身份资料；头像取自迁移来源已有资产，来源记录见 `avatar-sources.json` 与 fund profiles。无头像保留文字缩写，不用近似人物替代。
- `public/hold/data/`：生成后的展示快照。目录 / 公司索引约 411 KB，机构详细数据按需取一次；最大 Citadel JSON 约 4.3 MB（未压缩）。浏览器内请求去重，无持续轮询、无浏览器直接请求 SEC。上线后沿用静态文件压缩 / 缓存；详情没有加载其他 22 家完整持仓。
- 当前 65 个证券代码可公司反查。对照两季原件发行人名称审计 69 个映射项，4 个冲突项隔离、4 个正确 CUSIP 补入。审计记录与原文证据见 `security-map-audit.json`；这项核对不是交易所实时代码认证。未映射证券完整保留 CUSIP、申报原名和证券类别，不猜测代码。共同持仓按机构 ID 去重计数，且仅比较同报告期普通证券。

## 证券名称防错

本次隔离 `G0176J109`（ALLEGION）、`G65163100`（JOBY）、`57667L107`（MATCH GROUP）、`G6683N103`（NU）。正确映射分别使用 `H1467J104 → CB`、`N97284108 → NBIS`、`595017104 → MCHP`、`G66721104 → NCLH`；CHUBB 在伯克希尔两季报告及反查中保留。

`src/hold/security-issuer-allowlist.js` 在渲染、索引、导出和 SEO 共用的模型入口核对 CUSIP 与发行人原名。新名称或冲突名称不会沿用旧代码，先回退到 CUSIP / 原名；维护者核对原始申报和证券标识证据后，更新审计文件、映射及名称白名单，再运行核验和构建。不能按新抓取名称自动放宽白名单。旧 CUSIP 与新 CUSIP 不因代码相同而合并，也不假设拆股数量可直接比较。

原迁移来源另存了两个明确的代码证据：LRCX / 512807306 的 SEC N-PORT accession `0001193125-26-323018`；NTRA / 632307104 的 N-PORT accession `0001193125-26-439057`。此次保留其映射，原始 13F 名称也通过校验。

## 独立更新

以下命令从 WiseTicks 根目录运行。使用真实联系地址配置 `SEC_USER_AGENT`。无新生产 cron，不改现有任务的路径和时间。

```sh
# 按季度更新全部注册机构；先在暂存目录校验，再替换最后一份有效快照
npm run hold:fetch -- --quarter 2026Q3

# 同一报告期只复查一家公司；其他机构仍必须已具备该两季快照
npm run hold:fetch -- --quarter 2026Q3 --fund buffett

# Form 4 顺序、低速采集；失败保留旧事件及上次成功时间
npm run hold:actions -- --since 2026-11-01

# 离线证据重放、单位/金额/数量检查与计算回归
npm run hold:verify

# 从本地源数据生成共享展示数据；npm run build 前也自动执行
npm run hold:build
npm run build
```

13F 采集包含原报告、更正重述与追加持仓处理；股票、期权、本金类与数量单位分开聚合。保密处理使用“新披露 / 未再披露”，不宣称交易动机。已记录的封面总额差异与特定旧格式单位修正见 `verification.json`、`value-unit-overrides.json`，核验不静默抹平差异。

Form 4 原件按 accession 缓存。更正保留标记；同份报告多个申报人不会把同一交易成倍计数。采集错误返回非零状态并保留来源状态。人工披露摘录与企业合作内容需要人工核对新原件后更新日期，不自动把检查时间当作新事件时间。

## Form 4 手动更新

HOLD 的 13F 和 Form 4 均由人工按需更新。`.github/workflows/hold-public-actions.yml` 仅保留 `workflow_dispatch`，手动执行时使用触发分支。IPO 的自动更新不会启动 HOLD 采集。

必须配置真实 `SEC_USER_AGENT`（Actions secret 或 repository variable，secret 优先）；没有配置或未带联系邮箱时，`--check-config` 明确失败，未采集、未写数据。不会回退到旧站默认联系人。可先运行 `npm run hold:actions -- --check-config` 检查。联系人不输出到日志。

流程为：校验配置 → SEC 顺序低速采集 → 原件重放及回归 → 完整构建 → 比较 source / generated actions JSON → 只暂存 `data/hold/public-actions/` 与 `public/hold/data/actions.json`。部分来源失败保留旧记录和成功日期，经核验后可保存错误状态，最终任务仍报告失败；校验或构建失败不保存。IPO 数据、共享 sitemap 和其他文件不进入该提交；并行更新使用普通 rebase，冲突即停止，不强推。13F 仍为上面的手动换季流程。

## SEO / GEO

`scripts/hold/seo.mjs` 与同一份本地展示快照生成 103 个公开页面，包含可抓取正文、报告期、数据边界、源证据、站内链接及 CollectionPage JSON-LD。机构大表的静态正文展示每类前 50 条，明确提示完整表格及 CSV；Form 4 静态正文展示前 100 条并注明总数。`generate_seo_pages.mjs`、`generate_sitemap.mjs` 和 `verify_seo_output.mjs` 已接入 HOLD，保持并行 IPO 路由。

canonical 继续使用全站 `SITE_ORIGIN`（当前 `https://www.wise-etf.com`），不擅自更换域名；sitemap lastmod 使用真实快照 / 人工核对日期，不使用构建当天日期。查询参数公司页规范化到独立公司 URL。未知代码不生成 sitemap 页面，运行时显示未收录、设置 `noindex,follow`，canonical 回公司目录。未知人物与机构同样回退到有效目录并禁止索引空态。

`vercel.json` 用 3 条精确 HOLD 规则重写公开目录和详情到对应静态 `index.html`；`/hold/data/*` 与 `/hold/avatars/*` 不匹配这些规则。部署前仍应在 Vercel 预览验证实际响应；本次只完成本地构建与规则检查，没有部署。

## 发布候选包

`scripts/prepare_release.py` 的白名单仅新增 `data/hold`，没有放开整个 `data`。发布候选必须包含 13F 注册表、两季快照与原件、Form 4 注册表 / latest / 原件及模型白名单，原有本地环境、数据库和其他私有文件排除规则继续生效。回归测试覆盖实际 manifest / ZIP 包的包含与排除；构建与核验可直接在候选包内运行，不依赖旧站。

## 旧链接兼容建议（未修改旧域名）

| 旧 HOLD 地址 | 建议目的地 |
| --- | --- |
| `/institutions` | Ticks `/hold/institutions` |
| `/institutions/:id` | Ticks `/hold/institutions/:id`，保留已登记 alias |
| `/companies/:ticker` | Ticks `/hold/companies/:ticker` |
| `/portfolio`、`/search` | Ticks `/hold/companies`；原来已选机构可到 `/hold/common?fund=:id` |
| `/celebrities?person=:id` | 历史人物到 `/hold/people/:id`，投资人到 `/hold/celebrities/:id` |
| `/activity`、`/mag7`、`/trump` | Ticks 对应 `/hold/*` |
| `/wisdom?person=:id` | 主站 `/anthology?person=:id` |
| `/wisdom?person=:id&file=:relativePath` | 主站 `/anthology?person=:id&file=:relativePath`；参数值保留原始 UTF-8 相对路径并正确 URL 编码 |
| `/wisdom#person` 或旧 `person:file` hash | 主站转为上述查询参数；先解码一次，再用 URLSearchParams 编码 |

`hold-legacy-anthology.json` 只存旧文档标识与目标链接建议，不含文章正文。主控已用 Blog 当前 `resolveLocation` 核验全部 66 条 proposedUrl，得到 66 个不同的 entry.path，person/path 不匹配为 0；核验状态保存在映射文件。仅旧域名切换尚未执行，本次没有发布跳转或关站。旧 API 原始文件下载地址须按主站真实文件服务单独映射，不能用 HTML 目录替代 PDF 响应。
