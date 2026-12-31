# DayFlow B-4.2-R1 实施报告

开发分支 `codex/v0.1.7-engineering`，应用 0.1.6，Schema 5。[批准基线至受测提交](https://github.com/TLzmmmmmmmm/DayFlow/compare/4cf0544be8361f2b6fd4d14a12d1dacbbe42ce6f...9a9f2158fbcfa724c5b7ad4410929f15b237452d)。受测 SHA 为 `9a9f2158fbcfa724c5b7ad4410929f15b237452d`。后续提交仅含文档及清单。[含交付材料的分支对比](https://github.com/TLzmmmmmmmm/DayFlow/compare/4cf0544be8361f2b6fd4d14a12d1dacbbe42ce6f...codex/v0.1.7-engineering)，推送后的固定 SHA 与 Compare 随交付回执提供。

## 审计修复

- B42-R01。基线直接执行 npm audit，普通环境有 8 个告警包，NODE_ENV=production 下为 0。生产模式另继承 npm_config_include=dev 时，即使传 --omit=dev 也有 8 个。退出码依次为 1、0、1。
- 修复仅调整 npm 子进程环境。显式包含 prod、peer、optional，全量包含 dev，生产排除 dev。对同参数的离线 npm ls 逐项校验直接依赖名称与版本。范围不符或不可确认时不执行对应审计，标记 UNVERIFIED。未改用户配置。直接依赖核对用于验证选择范围，不能证明每个间接依赖都有公开漏洞数据。
- 三次 npm run deps:release 分别使用普通环境、NODE_ENV=production、生产环境同时继承 npm_config_include=dev 和 npm_config_omit=dev。结果均为全量 25 个根、1 high 和 7 moderate，生产 9 个根、0 告警。版本查询成功，均为 REVIEW，退出 1。保留发布前人工评估。
- B42-R02。原始 high=1、total=0、空告警、退出 0 返回 CLEAR，修复后为 UNVERIFIED。核验五级安全非负整数、总和、对象总数、逐级分布及 info 阈值下的退出码。错误、缺项、未知严重度、异常退出和矛盾报告不能放行。专项 8/8，含双环境反向范围、合法零与非零、错误及人工门禁。

## 运行时与数据

仅改 Electron 精确版本和对应锁项。React、FullCalendar、Builder 与 better-sqlite3 13.2.0 未变。见[官方来源、维护内容和风险](phase-b-4.2-advisories.md)。Windows x64 ZIP 的 SHA-256 为 `ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600`，与 electron 包内 checksums.json 一致。前后 ASAR 均为 `2fb790e10d0b58f784fe4bc86f106f022e3cfc0d2559b1f77b401073ab9e07d1`，运行时在 ASAR 外单独验证。

独立克隆中干净 npm ci、TypeScript、ESLint、单测 17 文件 69 项、dist:win 内的 Build 和 Windows x64 NSIS 构建通过。未签名，未安装。安装包 SHA-256 为 `cc73282bbc1fa322b27ffd4f11bf40f8eb33dfb9f52b4b8107fff6b7e6a879d0`。

45.7.0 解包版分别在两个隔离目录创建 Schema 5 数据并写入任务。45.8.3 源码和解包版各接手一份并重启。实测 Chromium 156.0.8078.159、Node 24.24.0、SQLite 3.54.1。ASAR 唯一原生模块与安装的 win32-x64.node 哈希相同。Electron 与本机 Node 实际加载和异常回滚通过，保留原任务，WAL 与 SHM 正常。各轮 integrity_check 为 ok、foreign_key_check 空，Schema 未变。未接触个人库。

## 五年基准

同机串行使用 B-4.1 的 y5 数据与原始断言，仅在私有脚本副本重定向解包程序和 ASAR 路径。旧版取 B-4.2 保留构建，新版取本次 NSIS 同源解包目录。bench 与 confirm 各 30 次，report.mjs 校验环境、样本数和签名。单位毫秒。

| 指标 | 45.7.0 | 45.8.3 | 目标上限 |
|---|---:|---:|---:|
| bench 首启单值 | 766.2 | 808.4 | 2500 |
| 切日 P95，60 次 | 56.7 | 44.2 | 150 |
| Manage Series P95 | 51.3 | 50.5 | 150 |
| 保存确认 P95 | 14.7 | 15.1 | 100 |
| 勾选确认 P95 | 12.5 | 13.7 | 80 |
| 100 条导入 P95 | 102.5 | 109.6 | 1500 |

六项达标。导入中位数 83.3 → 83.4，勾选中位数 9.1 → 9.0。confirm 进程首启另测 768.8 → 935.0，bench 重启中位数 804.7 → 795.6。启动样本有限，未观察到持续明显退化，不能推断冷机分布。

## E2E 与首次失败

保留原始断言、截图和 trace，未自动重试。既有完整用例覆盖 B-1 冲突保护、B-2.1 拖动与 Resize、B-2.2-R1 自动顺延、Manage Series、Quick Input 和原生持久化。

| 环境 | 运行 ID | 结果 |
|---|---|---|
| 源码 | f9700ea05b414bec891740ab4a9baec2 | 283/283 |
| 打包首轮 | 848112ffb8bd40a7a25ae7c57058c3f7 | 282/283 |
| 45.7.0 instance.spec.ts × 3 | eae49ba215a448ebaf611076ea77da4a | 5/6 |
| 45.8.3 instance.spec.ts × 3 | 625b9c5aa0614d3a96cc071f1553258a | 5/6 |
| 打包完整复测 | 47ccd8b43e80480dbd4124b2f92c078e | 279/283 |
| 打包第二轮失败项，单次原用例复测 | d599f7ac107b4cf49ef81a5d0386e147 | 4/4 |

首轮第 238 项在 instance.spec.ts 第 57 行等待第二窗口获得焦点，5 秒超时。两版本的对照均在第三次出现相同超时，第二轮完整打包运行该项通过。未证实为升级引入。

第二轮第 63、66 项为 B09 跨日裁剪，分别在移动前目标已关闭、预期 00:10–00:20 的镜像未出现。第 254 项 M4-R05 移动后仍显示 09:00–11:00，预期 10:00–12:00。第 283 项 M5-R02 在采集页面状态时目标已关闭。四项在源码、打包首轮和单次定向复测均通过。关闭原因及间歇失败根因未定，未将其归因于 B12。两次打包均有失败，不能合并计为单轮全绿。

## 决策与边界

保留 Electron 45.8.3。所有必要用例均在原断言下通过过，未发现可重复的版本特有兼容问题、数据损坏或明显性能退化。窗口焦点和上述四项间歇失败作为复审风险保留。建议复审接受上述风险后进入 B-4.3，当前未启动。

全量告警仍集中于构建链，未发现新增影响正式应用的高危告警。Owner 保留 tar 7.5.24 风险，v0.1.7 发布前复查上游。B12 为 DEFERRED BY PROJECT OWNER，未开展专项调查。未修改业务逻辑、正式安装或历史材料，未合并 main 或打 Tag。

## 证据

六次运行均通过 workspace verify。[Evidence Manifest](../acceptance/evidence-manifest.json) 记录 DayFlow-B42-R1-9a9f215.zip，9,767 项另加 index.json，保留原始失败及复测。两份均通过 CRC、独立解压和逐项哈希验证，仍有同盘风险。 npm run release:audit -- full 记录 full-d0faf6df04d14913a1ccc6e10a0da21b，40 条记录、80 份归档、每套 48,875 项，0 失败。
