# DayFlow B-4.3 · Clear History 实施报告

状态为待 Independent Review 与 Project Owner 人工验收。开发分支 `codex/v0.1.7-engineering`，包版本 0.1.6。B-4.2-R1 的批准记录独立提交于 a7803f5。Owner 已批准 [Schema 6 最小方案](phase-b-4.3-schema.md)。未改变依赖、正式安装、个人库或历史归档。

[基线至最终应用提交](https://github.com/TLzmmmmmmmm/DayFlow/compare/e6dea51e4acde64c7f7c24813d08a1c16c8bec52...6ae7ca3826844b502f2428321d4d829fd478020d) · [含验收材料的分支对比](https://github.com/TLzmmmmmmmm/DayFlow/compare/e6dea51e4acde64c7f7c24813d08a1c16c8bec52...codex/v0.1.7-engineering)。固定文档提交 SHA 与 Compare 随推送回执提供。

## Preview 与操作

桌面 **DayFlow v0.1.7 Preview** 指向 `%USERPROFILE%\DayFlowPreview\B43-6ae7ca3\Program\DayFlow Preview.exe`。标题显示 Development build。快捷方式传入隔离目录，直接启动也按程序名设置独立 UserData 与 SessionData。实测两者均为本次预览根下的 UserData，数据库为其中的 dayflow-v2.sqlite。程序 ASAR 与干净解包版 SHA-256 相同，均为 `7826a7cdd3df501515ef51e1f0c22888eb5ec402b6d52c5a0ea1ebd6fa4e52a1`。

按[验收清单](../acceptance/clear-history.md)操作。以 2026-12-31 为 Before，检查 12 个事件、13 个任务，先取消，再在预览中确认删除。交付副本只验证了启动、真实顺延、计数和取消，留给 Owner 的记录未清除。自动化实际删除使用其他隔离副本。

[桌面入口](../acceptance/v0.1.7/key/history-entry.png) · [窄窗口入口](../acceptance/v0.1.7/key/history-small-entry.png)

![Clear History 预览](../acceptance/v0.1.7/key/history-preview.png)

![最终确认](../acceptance/v0.1.7/key/history-confirm.png)

## 数据与事务

1. Schema 5 的两类根各追加可空 INTEGER cleared_before，旧值 NULL。旧版本沿用原迁移链并在立即事务中校验结构、完整性和外键。Schema 5 及更早程序不能直接读取新库。回退需恢复升级前一致备份，不能调低版本号。没有自动备份、撤销或 VACUUM。
2. 普通事件按 end_min ≤ D，普通任务按 plan_date < 日期。D 取固定钟表零点。独立例外按实际行判定，删除独立事件级联删除来源链接，保留仍被引用的排除。Goals、Steps、Progress 和 Settings 不在写入范围。
3. 已有系列边界只前进，不重写 first、规则、星期、结束日或未来身份。事件在普通分段、pin 和 stop 后保护分支按实际结束判断。删除短 pin 时先屏蔽被替代的长槽。仅移除无来源和 pin 引用且最长段也无法跨界的旧状态。任务由同一规则和保护状态遍历器处理，历史排序及历史任务状态随清理移除。保守保留根、规则和可能需要的状态，未按天生成排除行。新系列和新普通记录均可落在旧日期。
4. 列表保留 A03 候选筛选。预览在主进程同一读事务中用 SQL 统计普通记录并逐项统计重复实例，不使用展示上限或向页面发送整库。一次性随机令牌仅在当前主进程连接保留，绑定日期、今天、逻辑计数和数据库版本。SQLite total_changes() 捕获本连接写入，PRAGMA data_version 捕获其他连接提交。即使替换后数量相同也会拒绝。无关写入也可能要求重新确认。
5. 日期和参数经受信 IPC 与主进程独立校验。进入 BEGIN IMMEDIATE 后重算快照，原子删除后复查剩余数为零及未跨日再提交。异常回滚，令牌失效，无自动重试。等待写入、未解决草稿或顺延未完成时阻止开启，模态期间沿用顺延延后机制。计数乱序、失败、空值和零结果不得提交。刷新失败单独提示，不能假装删除失败再执行一次。
6. 业务对象与并发校验值分开检查。多段规则 guard 覆盖原规则和状态，新增下界为 NULL 时保留原事件序列化，清理改变依赖时会使旧 guard 失效。110 天长事件反例的 10 个跨界实例保留，除冲突校验值外逐字段对照，另验 guard 变化。原型的首次 guard 差异与断言原件保留。

## 五年验证

Windows x64 10.0.26300，Pacific，Node 26.13.1，Electron 45.8.3，better-sqlite3 13.2.0。复用 B-4.1 y5、seed 417，在隔离 SQLite 库中单次计时。统计窗口从截止日前 1900 天到之后 30 天，覆盖全部合成历史。未来对照限该窗口。

| 指标 | 结果 |
|---|---:|
| 删除预览 | 60.1 ms |
| 写事务，含快照重验和删除后复查 | 181.2 ms |
| 清理后当天事件与任务两次查询合计 | 2.4 ms |
| 预览、独立展开差值与提交结果 | 19,803 Events / 28,917 Tasks |
| 普通表行数，含独立例外 | Events 18,251 → 31，Tasks 27,375 → 45 |
| 对照窗口保留逻辑对象 | 149 Events / 158 Tasks |
| 当天可见 | 18 Events / 18 Tasks |

对保留对象执行完整深比较，重启后再比一次，原日期重复预览为 0 / 0。两类根各 254 个不变。事件状态 256 → 3，任务状态 255 → 2。integrity_check 为 ok，foreign_key_check 为空。以上为单机单次观测，不代表 P95 或物理磁盘释放。另用 24,999 个事件和 24,999 个任务的重复实例验证不截断。

## 回归记录

- 初始单测 72/73。测试夹具在顺延前多放入了一个普通未完成任务，手动排序因缺少该任务而正确拒绝。修正造数顺序，保留原日志和排序断言。增加短 pin 与重新创建历史系列覆盖后，最终单元测试 18 文件 74/74。TypeScript、ESLint、独立离线 npm ci、Build 和 Windows x64 解包构建通过。
- `2c0e4eb60d2ae76d4b9563ddde9381546f4eccfe` 上 Windows 解包版专项 1/1，运行 5fd60f542f91472f9a171a0cf712448e。验证取消、Esc、快速切日及响应乱序、未来日期 IPC、草稿保护、查询失败、确认后外部变化、双击、仅一次提交、成功后刷新失败与重载后双零。
- 同一应用提交完整源码 E2E 一轮，335f73fafc5e4e23bec7dfc42747d848，282/284，0 自动重试，0 中断，11.2 分钟。Clear History、Manage Series、SQLite 存储契约、重复规则、顺延、冲突和历史查询相关回归通过。全部窗口在非活动 Windows 桌面正常创建并显示，无隐藏被测窗口、屏蔽输入或系统设置调整。
- 第 164 项 persistence.spec.ts:6 首次返回的接口比旧白名单多 history:preview、history:cancel、history:commit。保留精确数组断言，增加这三项及四个非法或伪造调用。测试提交 `e36b5eb982b45265e2c1f45c5ed9a6f30e6ddade` 上定向复测 161f9bedbca341548c2dffff7ffa0991，1/1。补跑类型检查及该文件 ESLint 通过。
- 第 239 项 instance.spec.ts:20 的第一窗口未在 5 秒内报告失焦。单独在真实前台用原断言复测 5db98e4e7baf40b7ae3c77a589153ab5，1/1，3.2 秒。未证明根因，保留窗口焦点间歇风险。专项不与全套合并，未重跑整套。
- 最终预览 `6ae7ca3826844b502f2428321d4d829fd478020d` 仅收紧窄侧栏两项间距，并增加一条单测。首版 760 px 下 Manage Series 折行，修正后 760 × 560 实测两入口单行。主进程、preload、渲染 JS 逐文件 SHA-256 与整套受测构建相同。样式调整后只检查了最终预览的路径、布局、计数和取消。窗口宽度 ≤680 px 时沿用现有隐藏侧栏策略。

## 剩余风险和证据

删除无法撤销。保留规则结构不等于历史实例可恢复。连接版本检查偏保守，无关写入也可能触发重审。旧版拒绝 Schema 6，正式升级前需独立备份决策。当前未签名，保留构建链 tar 风险、B-4.2-R1 打包间歇失败记录与 B12 延期，未作鼠标事件专项调查。未执行完整打包回归、十年矩阵、长稳、历史清理、安装或正式发布。

四次运行的 workspace verify 均通过。[Evidence Manifest](../acceptance/evidence-manifest.json) 新增 DayFlow-B43-6ae7ca3.zip，3,266 项及 index.json。两份同盘副本分别通过 CRC、独立解压和逐项 SHA-256，未实现跨盘容灾。原始断言、失败和成功日志保留，未归档业务库或 Chromium 配置。提交前 full-37b9c0cc79c449b8be1a5eb925bd9350 核验 41 条、82 份，每套 52,141 项，0 失败。

工作区最终重建与独立检出的 HTML 字节比对发现资源名不同。复核 main、preload、渲染 JS 及图标内容相同，CSS 忽略 CRLF / LF 后无差异。以独立检出的 ASAR 为人工验收对象。
