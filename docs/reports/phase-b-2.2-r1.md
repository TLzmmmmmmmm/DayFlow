# Phase B-2.2-R1 · 待处理的顺延请求

首次 Independent Review 为 CONDITIONAL PASS。A05 的自动重试策略通过独立逻辑验证。此次只处理 B22-R01。Independent Review 为 APPROVED WITH KNOWN RISKS，Project Owner Approval 为 APPROVED。批准基线 072c15c，历史 Resize 间歇性失败仍为已知风险。

| 项目 | 记录 |
|---|---|
| 分支 | codex/v0.1.7-engineering |
| 已核对的本地及远端基线 | a0512e79f9b49d22058a99e901936e86d47e0d5e |
| 冻结源码和测试 | bd95ba988717e037027fd632407927e6a52b774f |
| 应用及数据 | 0.1.6，Schema 5。未修改 IPC 协议、主进程、SQLite 事务、表、依赖或排序规则 |

## 隔离负对照

原版 saveTask 在新增历史未完成任务或取消完成后触发 dayflow-resume。调度器仅在 idle 接受此信号。已经完成的事务无法处理之后才提交的任务，环境信号的去重也丢掉了后续业务请求。

使用真实 Electron 和独立合成 SQLite，在两个进程分别控制本地日期。浏览 2036-12-19，本地日期为 21 日。通过界面新增任务或取消完成。测试只延迟第一条真实处理器的成功响应，后续保存及列表读取可正常完成。解除延迟并推进至少 60 秒，核对 IPC 记录、任务列表、选中日期与 SQLite。基线状态机 10 项中 7 项通过，writing、committed、reading 各失败一次。基线 Electron 结果如下。

| 场景 | 基线现象 | 修复后各事务移动条数 |
|---|---|---|
| idle | 正常顺延 | 1 |
| ready | 草稿阻止已请求的顺延，提交后由同一次写入处理 | 1 |
| writing | 已提交、回执被扣住，新增 Late 未顺延 | 0、1 |
| committed | 扣住回执后开始输入，释放回执并等待两秒，提交的 Late 未顺延 | 0、1 |
| reading · tasks:list | 新增 Late 未顺延 | 0、1 |
| reading · events:list | 取消完成的 Reopen 未顺延 | 0、1 |
| reading · goals:list | 新增 Late、Next、Last 全部留在历史日期 | 0、3 |

基线五项失败的首个事务移动数均为 0，随后未见补充请求。所有原始失败、截图、Trace 和 a05.jsonl 均在私有目录保留。阶段判断依据是受控回执和界面操作顺序，未向生产代码注入状态探针。

## 实现与边界

- usePlanning.ts 仅在保存成功、任务未完成且计划日早于本地今天时发出 dayflow-overdue-task。useRollover.ts 分别连接此事件和原有的 focus、dayflow-resume。日期检查仍由原有定时器处理。
- rollover.ts 在派发写入前消费 pendingTask。调度器只知道派发时点，无法从延迟回执或 moved 数量判断在途的新保存是否被覆盖，因此保守保留派发后收到的业务信号。多个信号合并为一个标记。普通唤醒不会设置该标记。
- 空闲时同一轮同步业务确认通过微任务合并，写入前再次检查忙碌与退出状态。ready 中的任务由下一次写入覆盖。writing、committed、reading 中的新业务请求在当前顺延和刷新结束后进入 ready，沿用每秒一次的本地检查，在界面空闲时执行。没有新增数据库轮询、递归提交或并发事务。
- waiting 中的请求由已安排的重试覆盖，exhausted 仍须手动 Retry。业务信号不会改变失败次数或计时器。保留 1、3、10 秒退避及四次上限。第一次失败后新增历史任务、下一次成功时不再追加空写。
- 保留原有输入法、编辑、弹窗、拖动及保存期间的保护。顺延目标仍由主进程在每次事务内按真实本地日期计算。读取失败、回执丢失、组件卸载与页面退出仍沿用 A05 的保护。挂起状态仅在当前会话有效，重启时按已有规则扫描未完成任务。

## 验证重点

1. 状态机使用可控时钟，分别注入业务和重复环境信号，覆盖全部七个阶段。包括等待截止前 1 毫秒、失败期间积累请求、手动恢复、停止后已排微任务及迟到回执。检查调用数和计时器清理。
2. Electron 在前三次等待及耗尽后各新增 1 条历史任务，连续唤醒，确认不提前执行。第四次失败后推进 60 秒并模拟跨多日到 25 日，仍只有四次失败。解除故障并连续点击 Retry 十次，总计一个成功事务，按原有顺序移动 4 条新增任务及 2 条原任务。当前仍浏览 19 日。核对完成状态、originalDate、重复系列、重启和持久化。
3. 单独测试读取结束后连续新增 3 条历史任务。首个空事务之后，断言每个后续事务实际移动至少 1 条、合计 3 条，无重复记录。允许任务分批进入不同事务。延迟列表读取的三任务用例则严格要求只补充一次。
4. [B-2.2 的原始报告](phase-b-2.2.md)保留两轮完整源码结果 271/274、273/274 及 Windows 焦点、M4-R05、M3-R07、extension Resize 的首败记录。原归档不变，未修订相关交互或放宽断言。B10、B11 仍为 DEFERRED BY PROJECT OWNER。

## 逐轮记录

| 轮次 | 通过 / 总数 | 说明 |
|---|---:|---|
| red-unit | 7/10 | 基线状态机，三项按预期失败 |
| red | 2/7 | 基线 Electron，五项按预期失败 |
| first-unit | 9/10 | 初版空闲时同步信号导致 3 次写入，预期为 2 次。保留复现日志 |
| second-unit | 10/10 | 合并同一轮同步信号后通过，未调整预期调用数 |
| first | 7/7 | 首批 Electron 对照全部通过 |
| expanded | 9/9 | 增加退避、耗尽、多日手动恢复及顺延后连续新增 |
| 定向单元 | 16/16 | 补足普通环境信号和待执行微任务清理 |
| 冻结工程检查 | 通过 | TypeScript、ESLint、Unit 17 文件 69 项、Build 和 Windows 解包构建 |

| full | 282/283 | 完整源码 10.0 分钟。A05 16/16、R1 9/9、既有 rollover 8/8。另有一项 Resize 失败 |
| package | 96/96 | 独立 Windows x64 相关专项 2.7 分钟 |
| focused | 38/38 | 源码 A05、R1、既有 rollover 和 drag-preview。首败用例原断言复测通过，完整套件仍按 282/283 记录 |

各轮互有重叠，不合计为独立用例。开发基线负对照使用现有应用构建和新增测试，修复后的 first、expanded 为工作区验证。冻结后未修改测试断言。

## 完整源码首败

第 220 项 drag-preview.spec.ts 第 102 行，第三次 Resize 预期将 10:00–12:00 缩短为 10:00–11:00，实际仍为 10:00–12:00。resize.json 中前两次事件更新均已成功。最后一次从第 47 格按下、第 43 格松开，滚动位置均为 425，出现 eventResizeStart 和 eventResizeStop，未见 eventResize 回调或对应 events:update，数据库保留上次保存时间。该次手势中有 6 条 buttons=0 的 mousemove，整个用例共 36 条，其中 30 条位于第一次 Resize。不能据此确认额外输入的来源或因果关系。保留 failure.png、resize.json、error-context.md、trace.zip。未将该风险标为已解决，未更改拖动或 Resize 逻辑。

## 复验环境与步骤

Windows x64 10.0.26300，Pacific Standard Time，Node 26.13.1，npm 11.20.0，Electron 45.7.0，Playwright 1.66.0，better-sqlite3 13.2.0。打开独立 Profile 时核验 userData 和 sessionData。所有跨日用例使用测试时钟，未改系统时间。

| 文件 | SHA-256 |
|---|---|
| DayFlow.exe | d00e5092925e64f8e18c5c62c15e5b80f6f7589d10a5cb234eb7b1b9e096a452 |
| resources/app.asar | 8dc46e68758c2158e0f1e5b54a244de9c2ffa755f7ad7e7cbcefb1eb118c072b |

1. 冻结提交按锁文件环境执行 npm run typecheck、npm run lint、npm test、npm run build。状态机定向执行 npm test -- rollover。
2. 源码轮不设置 DAYFLOW_TEST_EXE。运行 npm run test:e2e -- --output=<全新专用路径>。专项在双横线后指定 a05.spec rollover.spec drag-preview.spec。只复验新用例可指定 a05.spec -g B22-R01。每轮分配新路径。
3. 负对照用基线应用配合 tests/e2e/a05.spec.ts 中的 B22-R01 historical save during 七个用例。状态机在基线模块上用 Vitest 运行新增的 coalesces pending work 测试，原实现不读取传入的业务信号参数。
4. Windows 使用 electron-builder --win --dir --x64 --publish never 独立构建，未签名或安装。DAYFLOW_TEST_EXE 指向 dist/b22r1-bd95ba9/win-unpacked/DayFlow.exe 的绝对路径。过滤参数为 a05.spec rollover.spec cold.spec b1.spec b1-r1.spec persistence.spec mixed-groups.spec native-db.spec store.spec refresh-review.spec range-race.spec。
5. 私有目录内 a05.jsonl 记录受控时间、所选日期、列表、IPC、完整性与外键。复算脚本使用 mode=ro 读取已退出用例的 SQLite，逐条比较普通任务 ID、原日期、计划日期、完成状态、标题和排序，复核失败或成功轨迹。保留基线失败库，仅归档测试证据。

## 私有证据与提交边界

red、first、expanded、full、package、focused 分别独立检查 7、7、9、25、25、25 个数据库，共 98 个。Schema 均为 5，integrity_check 返回 ok，foreign_key_check 均为零行。负对照数据按失败现场复核，数据库结构完整不代表业务顺延已成功。

[Evidence Manifest](../acceptance/evidence-manifest.json) 追加 DayFlow-B22R1-bd95ba9.zip。522 个原始文件及 index.json，SHA-256 为 e1426783780186de86f5dcf62d02fd5971eedb3c03216260a1af42beb2bc6586。两份同盘副本通过 CRC、独立解压、成员集合及逐文件 SHA-256 核验，不能防范整盘故障。负对照、开发验证、冻结回归、脚本及日志分别由 baseline、development、tested 和 runs 定位。数据库、Chromium Profile 和程序包未入 ZIP。仅提交代码、测试及公开摘要。

未操作正式安装、个人数据库、main、标签或历史 Preview。未进入 Phase B-3。独立复审及 Owner 批准结果见开头。
