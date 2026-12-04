# 工具与学习 · 统一样式预览

复用项目的 5555 开发服务。在项目根目录运行：

```sh
npm run dev:web
```

- 工具预览：<http://127.0.0.1:5555/tools>
- 学习预览：<http://127.0.0.1:5555/learn>

本地开发默认在这两个标准地址显示最新页面，直接访问、刷新和顶部导航切换均不需要预览参数。
这只影响本地开发服务，不替换 `src/platform/PlatformPages.jsx` 的生产导出。
- 其他导航展示项目现有页面，便于比较。

开发环境通过 `preview-plugin.mjs` 仅替换 `App.jsx` 引入的工具、学习页面导出；
不影响标准生产构建。独立的 `vite.config.mjs` 用于本轮原型构建验证，
不要与主服务同时启动。共用真实的
`PlatformLayout`、`platform-model.js`、`PlatformUI`、`wiseticks-v2.css`
和 `ui-tokens.css`，未复制导航，也未修改正式入口。界面规范以项目
`AGENTS.md`、`docs/ui-constraints.md` 和 `skills/wiseticks-ui/SKILL.md` 为准。

## 购买路径

工具首屏的四个问题入口是购买路径、产品对比、额度与溢价、买入成本。
默认进入购买路径：

- ETF 与指数：QQQ / VOO / DIA。区分境内基金、境内 ETF 和美国上市 ETF；
  QQQ、VOO 可联动对应指数的额度与溢价查询。DIA 如实注明暂未收录场外路线。
- 美股：按港资、美资证券账户组织七个券商教程；另介绍 BIT 数字证券账户。
  从指数路径进入时保留所选 ETF，继续阅读开户、入金与第一笔交易教程。
- 加密：BTC / ETH，提供币安、OKX、Bitget 与 Gate 入口。前三者链接主站教程，
  Gate 的买币教程未收录，明确标注并使用官方入门帮助。
- 桌面路径连接线有流动效果，悬停与键盘聚焦强调对应卡片；减少动态效果
  设置下停止动效，手机按顺序阅读各路径。

实际品牌图标来自用户提供的 `/Users/balala/Persona/图标/企业图标/`，
复制到 `public/prototypes/tools-learning/brands/`；`sources.json` 记录来源。
`purchase-objects.png` 是透明插画素材表，全部标签、表单、路径与链接由代码渲染。

## 其他工具与学习

公开查询和产品对比只读取 `/api/daily-board` 公共快照。六项计算包括
场内外买入成本、长期费用、美股交易成本、汇率影响、加密现货成本、APR/APY。
后五项位于“更多计算”。查询到的产品可以带入比较，比较费率可带入长期费用；
历史折溢价不自动带入即时买入成本假设。

不收集持仓、不保存输入，不将参数写入 URL、浏览器存储或接口。
参数仅在当前页面内存使用；切换工具、刷新和浏览器缓存恢复时重置。
学习页将 ETF、美股、加密学习串联到 Wise Invest 主站，HOLD 提供
机构持仓、政商名人、七巨头与智慧文集入口。

Vite 缓存和构建输出独立存放在 `/tmp`。公开数据使用本机 8000 端口 API，
即时计算不依赖 API。本机免登录受现有开发环境与域名校验约束。

```sh
node --test prototypes/tools-learning/tool-models.test.js prototypes/tools-learning/tool-public-data.test.js
./node_modules/.bin/vite build --config prototypes/tools-learning/vite.config.mjs
```
