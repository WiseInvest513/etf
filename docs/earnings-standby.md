# 财报备用采集与核验

Mac mini 按需运行一次。默认只读 Nasdaq 日历和已披露的季度业绩，写入当前用户的
`~/Library/Application Support/WiseTicks/earnings-standby/nasdaq-v1.json`。
使用项目 Python 依赖环境，在仓库根目录执行以下命令。

```sh
python3 scripts/earnings_standby.py
```

可用 `--directory` 指定独立目录。指定 `--date YYYY-MM-DD`、`--symbol MU`
仅采集点名的日期或公司，可重复传参。日期按美东工作日，限近 14 天至未来 55 天；
公司限现有研究范围。默认沿用原采集器的到期判断，每批最多 6 日和 10 家公司，串行读取。
同一目录一小时内重复调用不再联网，遇到 401、403、429 停止当批。
连续失败或空数据保留上次观测；单次有错误则退出码为 1，查看脱敏统计。
本工具不安装定时任务，不读取财报主存储，不调用生产 cron。

## 离线验收

在本地 API 进程上单独设置 `WISE_EARNINGS_STANDBY_DIR` 指向该目录。
不设置时默认关闭。使用原有公开日历和业绩接口核对 `standbyDates`、
`standbySymbols`、`standbyUpdatedAt` 和每行 `isStandby`。
日历沿用备用来源字段 `fallbackAsOf`，保留主源的 `lastSuccessAt`、
`checkedAt` 和 `cloudUpdatedAt`。公司实际业绩的 `lastSuccessAt`
为实际采用样本的时间，原记录另见 `primaryLastSuccessAt`、
`primaryCheckedAt` 和 `primaryErrorCode`。备用日历超过 36 小时、
业绩超过 48 小时即弃用。有效主源、相同或更新的主源时间均优先。
`rows: null` 和空列表均不能用备用数据清空原记录。
单个文件最多 900000 字节，超限候选拒收，留意采集日志中的 ValueError。
复测命令如下。

```sh
WISEETF_SKIP_LEGACY_DB_INIT=1 python3 -m unittest discover -s tests -p 'test_earnings*.py'
node --test src/data/stock-snapshot-seed.test.js stocks-preview/earnings-calendar-model.test.js
```

## 仅供后续授权启用

上线前核对 Nasdaq 使用和再发布权限、存储配额及访问控制。当前只做离线模拟，未注册作业或传输。
原云端任务不依赖备用链路。若决定启用，需要已有 Upstash 实例允许独立最小权限写入
`wise:earnings:mac:v1`，限该键、读写与 Lua 原子检查所需命令。若无法隔离授权，保持关闭。
Mac 进程仅使用专属 `WISE_EARNINGS_STANDBY_REST_URL`、`WISE_EARNINGS_STANDBY_TOKEN`，
由受控环境注入，禁止复用主库管理员凭据。采集与上传分开，显式的 `--publish-only`
仅发布该目录内一小时内生成的快照，拒绝倒序版本，键在 48 小时后过期。
生产应用只有显式设置 `WISE_EARNINGS_STANDBY_READ=1` 才读取该键，每个财报接口增加一次只读查询。
若需停用，关闭读取开关、停止单独的转发即可。原始云端键、打包文件、采集时刻始终独立。

云端网络错误日志中 `phase=open` 包括域名解析、建连、TLS 与首个响应头等待，
`phase=read` 表示读取响应体；仅凭 TimeoutError 无法确认网络具体哪一段故障。
