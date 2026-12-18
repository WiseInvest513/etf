# CHAIN 结构化来源核对

接入日期：2026-12-09。这里核对本地源资料与迁移结果的字段一致性，不代表重新确认所有关系今天仍有效。公司资料没有统一更新时间；接入日不作为资料更新日。

## 覆盖与边界

| 产业 | 环节 | 行业内主体记录 |
| --- | ---: | ---: |
| AI | 7 | 91 |
| 存储 | 4 | 53 |
| 机器人 | 8 | 45 |
| 航天 | 8 | 40 |
| 核电 | 8 | 58 |

共 35 个环节、287 条行业内主体记录，跨行业可能重复；AI 另外保留 66 项产品映射。公司记录只抽取身份、交易代码、产业角色、产品、客户类别、观察指标与失效条件，不接入源站缺少统一时点的市值、收入、员工、社交热度或模拟新闻。

数据入口：[industry-catalog.json](../stocks-preview/industry-catalog.json)。其中 `sourceSha256` 保留九份源文件哈希，`relationshipAudit` 保存逐条迁移状态。旧 9 条位于 `industry-data.js`，仅用于既有字段回归核对；当前界面统一读取新目录。

## 映射限制

- HBM 仅映射四条 HBM 产品关系；DRAM、NAND/SSD、NOR 不借用 HBM 证据。机器人、航天、核电源资料没有双方证据时只显示业务框架与主体，不生成客户/供应商边。
- 交易代码缺失、N/A，或未纳入本站股票覆盖的主体只显示产业资料，不提供虚构报价。原始代码与市场字段保留；“源资料未列交易代码”不等于断言其当前仍未上市。
- 公司资料通过现有档案进入财报和资讯，保持 HOLD 入口；源站仅作只读资料来源，没有修改源数据或调用源站自动监控。

## 本轮关联的加密交互

- 按需展开四周期已收盘对照；关键区域依据与主图联动；成交分布滑块查看估算价位、POC、VAL/VAH。算法、缓存、时点与缺失边界见 [加密观察数据](crypto-observation-data.md)。
- 保留已有行情、衍生品、风险工具、受认证的合约课程和主站教程入口。不迁 BTC/ETH 定投、文章正文、私有策略、VIP 内容或个人记录。未推送、部署、关站及调用生产 cron。

## 验证记录

- 14 项前端测试、7 项分析 API / 课程认证测试通过；ESLint 与 Vite 构建通过。构建仍提示美股包超过 500 kB，可作为后续按需拆包事项。
- 5555 下 1512×900 桌面、390×844 手机实际检查五个产业、全部关系、公司搜索、未覆盖主体、财报/资讯、HOLD 链接；分析页检查四周期读取、选中区域、历史隐藏、成交分布、切换币种和页面溢出，未发现新增控制台错误。
- 深色偏好补验使用独立无头 Chrome。390、1330、1512px 下均点验了赛道、英伟达产业资料、公司档案和 Esc 关闭。浅底上的主标题对比度从 1.02∶1 提高至 13.91∶1，公司档案弹窗从 1.10∶1 提高至 15.05∶1，产业资料弹窗保持 15.05∶1。浅色偏好同样通过，未发现整页横向溢出或控制台错误。
- 加密分析另在 1330 和 390px 下完成深色偏好的 BTC/ETH 切换、四周期对照、成交价位滑动与 ETH 状态重置验证。

## 28 条关系逐项核对

原有 9 条全部保留，补齐 19 条；关系对象原始字段、嵌入证据的标题、链接、日期、级别和说明均与源文件一致，`changedFields` 全部为空。源文件级别为 27 条 verified、1 条 reported；前端显示为“原始披露”与“报道”，不把本地迁移过程当作事实再认证。

| 迁移 | 源关系 ID | 方向 | 产品 | 原始日期与出处 |
| --- | --- | --- | --- | --- |
| 原有保留 | `micron-to-nvidia-hbm3e` | 美光科技 → 英伟达 | HBM3E → NVIDIA H200 | [2024-02-26 · Micron Investor Relations](https://investors.micron.com/news/press-release/2024/Micron-Commences-Volume-Production-of-Industry-Leading-HBM3E-Solution-to-Accelerate-the-Growth-of-AI-02-26-2024/default.aspx) |
| 原有保留 | `tsmc-to-nvidia-3dfabric` | 台积电 → 英伟达 | 先进制程与 3DFabric | [2022-11-08 · TSMC](https://www.tsmc.com/english/news-events/blog-article-20221108) |
| 原有保留 | `supermicro-integrates-nvidia-blackwell` | 超微电脑 → 英伟达 | AI 服务器 / 机架集成 Blackwell GPU | [2024-03-19 · Supermicro](https://www.supermicro.com/en/pressreleases/supermicro-grows-ai-optimized-product-portfolio-new-generation-systems-and-rack) |
| 本次补齐 | `nvidia-deployed-by-alphabet-cloud` | 英伟达 → Alphabet | Google Cloud 部署 NVIDIA GPU（未披露采购金额） | [2025-10-29 · Alphabet Investor Relations](https://abc.xyz/investor/events/event-details/2025/2025-Q3-Earnings-Call-2025-4OI4Bac_Q9/default.aspx) |
| 本次补齐 | `skhynix-to-nvidia-hbm3e` | SK海力士 → 英伟达 | HBM3E → NVIDIA 加速计算平台 | [2023-08-21 · SK hynix Newsroom](https://news.skhynix.com/en/sk-hynix-develops-worlds-best-performing-hbm3e/) |
| 本次补齐 | `asml-to-tsmc-highna-euv` | 阿斯麦 → 台积电 | High NA EUV / 大尺寸光罩路线 | [2026-09-08 · ASML Investor Relations](https://investor.asml.com/news-releases/news-release-details/asml-and-tsmc-announce-initiative-pioneer-industry-transition-large-format-photomasks-high-na-euv) |
| 本次补齐 | `nvidia-to-microsoft-blackwell` | 英伟达 → 微软 | Azure 采用 Grace Blackwell GB200 | [2024-03-18 · Microsoft Source](https://news.microsoft.com/source/2024/03/18/microsoft-and-nvidia-announce-major-integrations-to-accelerate-generative-ai-for-enterprises-everywhere-2/) |
| 原有保留 | `nvidia-to-microsoft-gb200-ga` | 英伟达 → 微软 | Azure ND GB200 V6 / GB200 NVL72 | [2025-03-18 · Microsoft Azure Blog](https://azure.microsoft.com/en-us/blog/microsoft-and-nvidia-accelerate-ai-development-and-performance/) |
| 本次补齐 | `amd-to-microsoft-mi300x` | 超威半导体 → 微软 | Azure ND MI300X ← Instinct MI300X | [2023-11-15 · AMD Investor Relations](https://ir.amd.com/news-events/press-releases/detail/1169/amd-brings-new-ai-and-compute-capabilities-to-microsoft-customers) |
| 原有保留 | `amd-to-microsoft-openai-workloads` | 超威半导体 → 微软 | MI300X 支撑部分 Azure OpenAI 工作负载 | [2024-05-21 · AMD Newsroom](https://www.amd.com/en/newsroom/press-releases/2024-5-21-amd-instinct-mi300x-accelerators-power-microsoft-a.html) |
| 原有保留 | `dell-integrates-nvidia-ai-factory` | 戴尔科技 → 英伟达 | Dell AI Factory / PowerEdge + Blackwell | [2024-03-18 · Dell Technologies Investor Relations](https://investors.delltechnologies.com/news-events/press-releases/detail/163/dell-offers-complete-nvidia-powered-ai-factory-solutions-to-help-global-enterprises-accelerate-ai-adoption) |
| 原有保留 | `arista-integrates-nvidia-ai-networking` | 阿里斯塔网络 → 英伟达 | AI 数据中心交换机与 NVIDIA NIC/服务器协同 | [2024-05-29 · Arista Networks Investor Relations](https://investors.arista.com/Communications/Press-Releases-and-Events/Press-Release-Detail/2024/Arista-Delivers-Holistic-AI-Solutions-in-Collaboration-with-NVIDIA/default.aspx) |
| 原有保留 | `vertiv-integrates-nvidia-gb200-facility` | Vertiv → 英伟达 | GB200 NVL72 电力 / 液冷蓝图 | [2024-10-15 · Vertiv](https://www.vertiv.com/en-us/about/news-and-events/corporate-news/vertiv-codevelops-with-nvidia-complete-power-and-cooling-blueprint-for--nvidia-gb200-nvl72-platform/) |
| 本次补齐 | `nvidia-to-oracle-blackwell` | 英伟达 → 甲骨文 | OCI Supercluster / Blackwell GPU | [2024-09-11 · Oracle](https://www.oracle.com/news/announcement/ocw24-oracle-offers-first-zettascale-cloud-computing-cluster-2024-09-11/) |
| 本次补齐 | `nvidia-to-meta-grand-teton` | 英伟达 → Meta Platforms | Meta Grand Teton ← NVIDIA Hopper | [2022-10-18 · NVIDIA Blog](https://blogs.nvidia.com/blog/meta-grand-teton/) |
| 原有保留 | `nvidia-to-aws-p5` | 英伟达 → 亚马逊 AWS | Amazon EC2 P5 ← NVIDIA H100 | [2023-07-26 · AWS News Blog](https://aws.amazon.com/blogs/aws/new-amazon-ec2-p5-instances-powered-by-nvidia-h100-tensor-core-gpus-for-accelerating-generative-ai-and-hpc-applications/) |
| 本次补齐 | `equinix-offers-nvidia-dgx` | Equinix → 英伟达 | Equinix Private AI with NVIDIA DGX | [2024-01-24 · Equinix Investor Relations](https://investor.equinix.com/news-events/press-releases/detail/1028/equinix-announces-fully-managed-service-for-nvidia-dgx-ai) |
| 本次补齐 | `tsmc-manufactures-broadcom-cowos` | 台积电 → 博通 | CoWoS 2X reticle interposer | [2020-03-03 · TSMC](https://pr.tsmc.com/english/news/2026) |
| 本次补齐 | `tsmc-manufactures-amd-mi300` | 台积电 → 超威半导体 | 3DFabric / SoIC 支撑 MI300 | [2023-09-27 · TSMC](https://pr.tsmc.com/english/news/3070) |
| 本次补齐 | `ibiden-to-tsmc-substrate` | 揖斐电 → 台积电 | 先进封装基板 / Substrate Design Tech | [2023-09-27 · TSMC](https://pr.tsmc.com/english/news/3070) |
| 本次补齐 | `skhynix-to-tsmc-hbm-packaging` | SK海力士 → 台积电 | HBM3 / HBM3E 进入 CoWoS 等封装生态 | [2023-09-27 · TSMC](https://pr.tsmc.com/english/news/3070) |
| 本次补齐 | `micron-to-tsmc-hbm-packaging` | 美光科技 → 台积电 | HBM3 / HBM3E 进入 CoWoS 等封装生态 | [2023-09-27 · TSMC](https://pr.tsmc.com/english/news/3070) |
| 本次补齐 | `lumentum-to-nvidia-photonics` | Lumentum → 英伟达 | 高功率激光器 → Spectrum-X Photonics | [2025-03-18 · Lumentum Investor Relations](https://investor.lumentum.com/financial-news-releases/news-details/2025/Lumentum-Selected-as-an-NVIDIA-Silicon-Photonics-Ecosystem-Partner-to-Advance-AI-Networking-at-Scale/default.aspx) |
| 本次补齐 | `coherent-to-nvidia-optics` | Coherent → 英伟达 | 下一代数据中心光学技术 | [2026-03-02 · Coherent](https://www.coherent.com/news/press-releases/nvidia-and-coherent-announce-strategic-partnership) |
| 本次补齐 | `eaton-to-nvidia-power` | 伊顿 → 英伟达 | AI 数据中心 HVDC / 电力基础设施 | [2025-07-15 · Eaton](https://www.eaton.com/us/en-us/company/news-insights/news-releases/2025/eaton-accelerates-data-center-infrastrructure-in-ai-era-with-nvidia.html) |
| 本次补齐 | `ase-to-nvidia-packaging` | ASE 日月光 → 英伟达 | SPIL 先进封装 / 测试产能 | [2025-01-16 · ASE Holdings](https://www.aseglobal.com/press-room/spil-hosts-nvidia-founder-and-ceo-at-new-factory-site/) |
| 本次补齐 | `broadcom-to-alphabet-tpu` | 博通 → Alphabet | Google TPU 多代定制芯片 | [2026-04-06 · Broadcom Investor Relations](https://investors.broadcom.com/static-files/c906d370-921b-4bc2-bb7b-57877dfcf1ae) |
| 本次补齐 | `micron-to-nvidia-platform-2025` | 美光科技 → 英伟达 | 数据中心到边缘内存进入 NVIDIA 平台 | [2025-03-18 · Micron Investor Relations](https://investors.micron.com/news/press-release/2025/Micron-Innovates-From-the-Data-Center-to-the-Edge-With-NVIDIA-03-18-2025/default.aspx) |
