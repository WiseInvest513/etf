# 加密排版样板资源

记录日期：2026-11-25。头像从本地静态目录提供，不随频道刷新重新请求上游。当前字体统一回到 WiseTicks 原有 Inter / 系统黑体字栈，数字开启等宽数字；下列三组字体只保留为历史样板资源，当前页面不加载。

- `fonts/SpaceGrotesk-VF.woff2`：Space Grotesk，标题与核心金额；`spacegrotesk-OFL.txt` 附 SIL Open Font License。
- `fonts/SourceSerif4-latin.woff2`：Source Serif 4，快讯西文正文，中文回落系统黑体；`sourceserif4-OFL.txt` 附许可证。
- `fonts/JetBrainsMono-latin.woff2`：JetBrains Mono，时间与数据；`jetbrainsmono-OFL.txt` 附许可证。
- 字体文件来自 `https://eqn.news/_shared/fonts/<filename>` 的公开开源字体副本；许可证分别核对自 `https://raw.githubusercontent.com/google/fonts/main/ofl/<spacegrotesk|sourceserif4|jetbrainsmono>/OFL.txt`。未使用参考站的CSS、品牌字标或专有字体。
- `channels/<cz|yihe|elon|binance|upbit|bithumb>.webp` 来自 `https://eqn.news/_shared/img/src/<key>.webp`。人物、机构映射由该站公开 `app.js` 的 `CH_ICON` 与 `SRC_IMG` 配置确认；该站说明人物图片为对应X账号头像。图片用于识别对应公共人物/机构，相关权利归原权利人，未修改头像内容。
- WiseTicks 使用用户确认的 A 方案「W＋行情点」，频道与时间轴图标为 `/wiseticks/brand/wiseticks-icon.svg`。功能线形图标由本项目组件绘制，未使用对方Logo。
