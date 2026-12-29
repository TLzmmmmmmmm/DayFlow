# DayFlow Phase B-1 开发与验证报告

## B-1 正式批准

Project Owner 确认 Independent Review — APPROVED，Project Owner Approval — APPROVED。批准基线为 `6fe2065c6748d762f701eaae75f34adfbfb4f6dc`。B-1 已关闭，授权进入 B-2.1。当前正式版本及数据库仍为 v0.1.6、Schema 5。

## B-1-R1 · 定向修复与复审

首次独立审查结论为 **CONDITIONAL PASS**。B1-01 和 B1-02 核心存储保护已通过。本轮仅调整标题冲突返回值、共用编辑组件和 Goal、Step 删除前的本地写入处理，复审与 Owner 验收结论见上方批准记录。

- 基线为 `b0d672b8a29398a3d4697a638b1b968ce78ba267`，开发前已核对本地、GitHub 和指定分支。被测源码为 [7a8562a](https://github.com/TLzmmmmmmmm/DayFlow/commit/7a8562a352e39cad829c3204a7595c937de52752)，[查看本轮差异](https://github.com/TLzmmmmmmmm/DayFlow/compare/b0d672b8a29398a3d4697a638b1b968ce78ba267...codex/v0.1.7-engineering)。
- 未修改单实例入口、存储仓库、迁移或依赖。原有测试断言全部保留，单实例测试另增加 Windows 前台交接检查。版本仍为 0.1.6，Schema 5。未部署、未合并 main、未创建标签、未进入 B-2。所有验证使用隔离 Profile 和合成数据。

### R01 · 冲突重试

主进程在捕获 TitleConflict 时，用同一个 current 值生成英文提示和 IPC 的 currentTitle 字段。Task、Goal、Step 共用的 TitleField 单独保留冲突时的标题。失败草稿再次聚焦或列表刷新时，重试仍以该值为依据。用户按 Enter 后若又有变更，新的冲突答复更新提示和预期值，草稿保留。普通失焦不提交失败草稿，Esc 放弃并显示列表最新值，只清除该记录的标题错误。输入法组合保护及普通连续改名沿用原路径。

### R02 · 连续操作后删除

Step 删除点击和 Goal 确认框打开时分别截取相关的待确认写入。确认框存有当时的删除操作，所以先收到回执再点确认也能正确验证。按提交顺序等待，任何一次失败均停止删除。仅继承本地提交成功的标题，勾选仅使用对应 Step 已确认的完成时间，并核对完成状态。进度由保留的子项快照重新计算。其他字段、子项集合、顺序和父子身份继续使用操作开始时的快照，由原 SQLite 写事务完整比较。未增加确认弹窗。

### 负对照与复现

先构建基线，运行新增测试，再修改业务代码。测试通过实际 IPC 执行 SQLite 写入，延迟第一次回执。外部更新来自测试进程在同一合成库上的另一连接。首轮共 12 项，9 项失败、3 项原有保护通过。修复后同组 12/12 通过。增加 4 项后专项 16/16 通过。

| 场景 | 基线证据 | 修复后 |
|---|---|---|
| Task、Goal、Step 首次提示 B，重聚焦时列表为 C | 三条路径针对 B 重试后的数据库值均为 Draft | 全部保留 C，显示 C 并保留草稿。针对 C 再试才写入 Draft，延迟的旧列表响应不会反转结果 |
| Step 改名、勾选、连续改名后立即删除 | 3 项均留下本应删除的 Step | 等待相关成功回执后删除 |
| 改名或勾选 Step 后立即确认删除 Goal，或确认前已收到改名回执 | 3 项均留下本应删除的 Goal | 3 项均成功删除 |
| 回执含外部完成时间、外部 Goal 标题，或本地改名失败 | 3 项保护原本通过 | 保持拒删并保留外部数据 |
| 补充的 4 项 | 未计入首轮 | 三类标题在 B 已展示后通过其他写入刷新到 C，验证输入法、普通失焦、二次冲突、Esc 恢复 D。另测等待删除时外部改名，保留 Concurrent |

复查时以新增的 tests/e2e/b1-r1.spec.ts 为入口。私有包的 runs/negative.spec.ts.txt 保留初始测试文本，red 对应基线、green 对应开发复测、direct 对应扩展专项。首败保留独立日志、截图、Trace 和错误上下文。对照日志中的 after retry against B 可直接核验数据库标题。

### R1 验证记录

应用提交 7a8562a 的完整源码 E2E 先通过 221/221。Windows x64 解包版首次专项和第一次完整复跑均为 58/59，R1 新增 16 项在两轮均通过。唯一失败位于旧版 instance.spec.ts 第 51 行。主窗口最小化后 Electron 仍报告有焦点，等待 5 秒未出现预期的失焦，尚未执行三次并发启动。独立复测三轮均在同一处失败。保持显示器唤醒和另一次原测试复跑也未消除该现象。异常退出重启均通过。首败和重复失败未被后续通过结果覆盖。

**Windows 前台验证**。用隔离探针对照 Electron 事件与 Windows 当前前台窗口。后台测试进程发起重复启动时，两个独立进程都可能报告 isFocused() 为真，Windows 前台却不属于主窗口。最小化后缺少 blur，三次并发启动仍能恢复窗口并让 Windows 前台回到主窗口。改由真实前台的另一个隔离窗口发起重复启动后，观察到前台从第二个测试窗口移至主窗口，最小化后移回第二个窗口，再次启动又回到主窗口。该结果仅说明启动方和桌面条件会影响焦点转移，不保证任意后台进程都能取得 Windows 前台权限。

[d5327dd](https://github.com/TLzmmmmmmmm/DayFlow/commit/d5327ddfa88ad8678380fc99982b4dafec975829) 只为 Windows 测试增加 31 行。先验证主窗口和另一窗口实际切换焦点，再由有焦点的隔离窗口发起一次重复启动，要求两侧同时满足获得焦点和失去焦点的断言。之后完整执行原有写锁、后台重复启动、最小化、并发唤醒、选择和草稿检查。没有手工制造失焦、改返回值、延长超时或删减断言。独立打包版三轮 6/6 通过。单实例运行逻辑保持原状。

| 验证项 | 最终结果 |
|---|---|
| TypeScript、ESLint、electron-vite Build | 通过 |
| 单元测试 | 16 个文件，53/53 |
| 源码完整回归 | 7a8562a 初轮 221/221，d5327dd 增强测试后 221/221 |
| Windows x64 解包版 | 同一未签名程序，增强测试后 59/59，含 R1 的 16 项 |

各轮不累计计数。2026-12-29 在 Windows x64、Pacific Standard Time、Node 26.13.1、npm 11.20.0、Electron 45.7.0、Playwright 1.66.0 环境执行。以 npm run build 构建，使用 npm run test:e2e 和不同的 --output 目录运行。源码轮清空 DAYFLOW_TEST_EXE，打包轮仅指向隔离的 --win --dir --x64 --publish never 构建。打包筛选包含 b1-r1、b1、instance、persistence、editor-race、goal-delete、rollover、native-db、launch 和 keyboard 的 spec 文件。两次打包测试间未重新构建程序。

| 文件 | SHA-256 |
|---|---|
| DayFlow.exe | 6694a04ce704a185962c3b3b94fb48d223f4ca4e2ab92d1f3f1c04a922e1cc97 |
| resources/app.asar | d996142a884547bb6d44b8afeaa0c9f4a6a1e8d5864946fdf782df4d2e907a24 |

[Evidence Manifest](../acceptance/evidence-manifest.json) 追加 Phase B-1-R1 记录，708 项私有证据另附 index.json。双份 ZIP 位于同一物理磁盘，均已独立解压并验证 CRC、文件集合、成员和整包 SHA-256。归档 SHA-256 为 `4573724f27a36756d6e370b04b6c31d2496312f31b9bacdd2bf3fd08c0d9b45b`。runs.txt 记录基线、运行参数及首败、诊断和复跑。package 与 package-retry 保留原失败，launch.log 记录前台交接探针，package-final 与 full-final 为最终结果。未上传日志、私人路径或数据库。未对正式环境或安装器进行测试。

## B-1 初次送审记录

以下为首次送审时的实现及验证记录。本阶段只涉及单实例和普通记录写入保护。未发布、未合并 main、未创建标签，未操作正式安装、个人数据库或历史备份。Schema 5、版本号 0.1.6 和依赖锁保持原状，v0.1.7 留待 Phase B 完成后统一发布。未进入 B-2。

## 版本及范围

| 项目 | 身份 |
|---|---|
| 分支 | [codex/v0.1.7-engineering](https://github.com/TLzmmmmmmmm/DayFlow/compare/main...codex/v0.1.7-engineering) |
| 开发前本地 HEAD、main、GitHub main | `bf082c6a1f8e2acc366d26c04c39f3a8a8ae2bb9` |
| 本地与远端 v0.1.6 标签 | `600390cbb01b76ca6ee67016c50c8160f9cc158d` |
| 第一轮源码 | `9de0ead8365a9eb11142a166477e432596ad8a0e` |
| 修复后源码 | `509affaa3c7637b104a6b362becf3b35464fa045` |
| 环境 | Windows x64 10.0.26300，Pacific Standard Time，Node 26.13.1，npm 11.20.0，Electron 45.7.0，Playwright 1.66.0 |

仓库内未检索到标注 A01 的独立审查原文。本轮以 Owner 提供的 A01 文件清单和场景为核对依据。按[工作区管理规范](../workspace-management.md)在原工作树创建开发分支。升级恢复规范沿用，未开发自动备份、轮换、设置或外部同步。

## B1-01 单实例

- 在 Preview 路径重定向之后、注册数据库启动回调之前调用 Electron 的 `requestSingleInstanceLock()`。只有锁持有者进入 `openDatabase`、注册 IPC 和创建窗口。第二进程请求退出，无进程扫描、结束其他进程或自制持久锁文件。
- 启动时合并唤醒请求，等待 `ready-to-show`。正常唤醒只执行必要的 restore、show、focus，保留同一窗口和渲染上下文。退出期间忽略唤醒，正常退出在 `will-quit` 关闭数据库。异常退出后的重启由 Electron 和 SQLite 处理。
- 单元测试模拟第二进程、窗口未就绪、退出中和 ready 前退出。实际 Electron 测试保持首进程的独立 SQLite 写锁，第二进程仍能正常退出。原初始化必须执行 `BEGIN IMMEDIATE`，因此该用例会捕获重复初始化。最小化后并发启动三个进程，检查焦点、窗口数、选中行、日期和 Notes 草稿。另以主进程退出码 93 验证重启、重新持锁和已提交数据。

## B1-02 数据完整性

每条普通写操作经主进程 Zod 校验，进入 `PlanningService.write` 的 SQLite IMMEDIATE 事务，在事务内重读目标、核对身份和预期值、写入并取得结果。冲突抛错回滚，由 IPC 返回英文提示。未设置兼容旧参数的无条件写入通道。

| 操作 | 事务内校验与合并 |
|---|---|
| Event 编辑、完成 | 编辑器保留打开时的记录，只提交有改动的字段，每个修改字段必须有预期值。保留未改字段，使用合并后时间检查合法性。拖动和 Resize 保留原区间双端校验 |
| Event 删除 | 路由 ID 与快照 ID、标题、Notes、时间、颜色、完成状态和创建、更新时间一起比较。外部写入即使未动时间戳也会被识别 |
| Task 改名、勾选 | 按 ID、原计划日期和原标题或原勾选状态比较。独立字段可合并，顺延后旧日期不再有写权限。勾选已被另一个操作改变时拒绝并刷新 |
| Task 删除 | 校验原始日期、计划日期、顺序及其余完整字段。快速点击删除时等待该任务未确认的本地修改，仅把本次本地提交字段带入原快照 |
| Goal、Step | 标题按原值校验，Step 同时验证父子归属，完成状态按原布尔值校验。删除 Step 比较完整记录，删除 Goal 比较确认时标题、进度、全部子项内容及顺序，子项和父项一并回滚 |

重复系列、例外、结束日期、相对拖动和分组排序保留各自原有保护。普通删除未增加确认对话框。Goal 继续使用已有确认流程。

### 冲突恢复

- 刷新列表。Event 编辑器保留输入和原快照，提示复制草稿、重新打开并核对。键盘删除使用当前选中行，编辑器删除使用打开时的记录。
- 内联编辑在聚焦时记录原值，连续提交使用同步记录的待确认标题。标题冲突时显示当前标题和草稿，普通失焦不会重试。核对后可按 Enter 重试，Esc 放弃。目标已移除或顺延时，提示中仍有可复制的标题。存储层失败恢复已提交值，提示保留失败输入。
- 限制是基于业务状态的并发检测，无法区分字段被改变后又完全复原的历史过程。未引入全局版本列。未保存草稿仅保存在当前界面内，未新增跨进程草稿持久化。单实例仅约束使用该锁的构建，无法约束外部 SQLite 客户端或旧版本程序。

## 负对照及失败证据

基线构建后先运行新测试，再修改业务代码。所有输入为隔离合成数据。初次双启动 Trace 显示两次 launch 与 Profile 校验均返回，关闭第二上下文时超时，worker 清理也超时。保留首败，另做持锁断言并以真实进程补验。以下结果按场景去重。

| 场景 | 基线观察 | 修复后检查 |
|---|---|---|
| 单实例 | `hasSingleInstanceLock()` 返回 false | 主进程持锁，重复启动退出，独立 Profile 可同时运行 |
| 外部改 Notes / 改开始时间 | 两个目标均被删除，未提示 | 目标保持外部版本，草稿保留，关闭再启动核对整行 |
| 并发改名 | 数据库 External 被 My draft 覆盖 | 初次拒写，保留 External 和 My draft，明确重试成功 |
| 并发勾选 | 未报告外部已勾选 | 显示冲突，刷新展示已勾选状态 |
| 删除缺失记录 | 仅提示通用存储故障 | 明确提示记录变化或已移除，刷新旧行 |
| 自动顺延后删除 | 顺延任务被旧列表删除 | 任务仍在次日 |
| 外部修改 Step 后删除 Step / Goal | 修改过的子项丢失，删除父项时整组消失 | 两种路径均拒绝，保留修改过的子项 |

私有归档中的 red 为首轮，red2 为 6 项失败，red4 为 4 项失败（含重复持锁检查），green 为 9 项初次通过。comparison.json 是对已关闭合成库的只读查询摘要。red3 因 Windows 命令行过滤表达式解析失败，未产生测试结论。初次专项 lock 中，退出后才取 Playwright 进程句柄导致失败，旧测试也在顺延后误用旧日期。改为退出前取得句柄，并增加旧日期拒写断言后使用新快照，lock2 三项通过。首轮 lint 扫到本地测试证据副本，改为文本后缀后按原规则重跑。打包首轮受工具下载网络限制，保留日志，在独立新目录重建。

## 验证结果

第一轮完整源码回归 201/204 通过。两处存储触发器失败后输入框错误保留未提交值，另一次快速改回原名只保存了中间值。修复后区分存储故障和字段冲突，并在 React 下一次渲染前同步跟踪已提交标题。原 persistence 专项 8/8 通过。既有测试调用适配强制快照参数，未删除或放宽断言。


| 修复后验证 | 结果 |
|---|---|
| TypeScript、ESLint、electron-vite Build | 全部通过 |
| Vitest | 16 个文件，53/53 通过，含 3 项启动退出时序测试 |
| 完整源码 E2E | 205/205 通过，6.7 分钟。与首轮相比新增缺失记录的草稿恢复 |
| Windows x64 解包版专项 | 41/41 通过，1.2 分钟。覆盖 B1、单实例、持久化、编辑竞争、Goal 删除、顺延、SQLite 和启动隔离 |
| 直接 Preview 验证 | 三个独立进程分别持锁，UserData 与 sessionData 匹配预设路径。Preview 无参数再次启动只唤醒原窗口，仍显示所选次日、Tasks 页和未提交文本 |

专项和全套存在重叠，未合并计数。使用 electron-builder 的 Windows x64 目录构建且禁用发布，未签名。测试使用独立目录内的 DayFlow.exe 和同构建的 DayFlow Preview.exe，普通副本显式指定隔离目录，Preview 使用同级独立 UserData。没有创建快捷方式。未执行正式安装、真实个人数据测试或人工验收。

| 打包文件 | SHA-256 |
|---|---|
| DayFlow.exe | 8a4ec2632115c3faf6d6ea19c646045918a523dfa1a42b3b6923b6ff957c22d5 |
| resources/app.asar | 9483df6a0459c485160ae0431e8b1c6c0f3479fadc32b13d09b965eb85625722 |

## 复现与审查

1. 在已安装锁定依赖的 Windows 工作区，使用被测源码提交。执行 npm run typecheck、npm run lint、npm test、npm run build。确保 DAYFLOW_TEST_EXE 未设置。每轮 Playwright 使用新的独立输出目录，禁止复用历史证据路径。
2. 运行 npm run test:e2e -- --output=<独立目录>。聚焦检查可在双横线后追加 b1.spec、instance.spec、persistence.spec。测试启动器核验两个会话路径，记录 PID，关闭测试进程的 GPU 着色器磁盘缓存。保留首败和复测，不执行批量清理。
3. 负对照用基线应用构建和私有包中的 negative.ts.txt，按 runs.txt 复现。不要用修复后的测试调用参数编译旧业务接口。检查 red 双启动 trace、red2 和 red4 中的失败截图、trace、日志及 comparison.json。原始日志只保存在本机。
4. 打包验证将 DAYFLOW_TEST_EXE 指向独立解包目录内的测试可执行文件，运行 b1.spec、instance.spec、persistence.spec、editor-race.spec、goal-delete.spec、rollover.spec、native-db.spec、launch.spec。直接 Preview 探针和运行方法见私有包中的 preview.cjs.txt、runs.txt。

[证据清单](../acceptance/evidence-manifest.json) 的 Phase B-1 项收录 692 个成员，另有 index.json。两份 ZIP 均已通过 CRC、独立解压、文件集合、原件及解压成员 SHA-256 校验。归档 SHA-256 为 `ecfa4da1b236040b63906a2149218012408e547d52b8e7d54b297269d8442d6a`。两份位于同一物理磁盘。原始 Profile、SQLite 文件和程序包未入 ZIP，私人路径及日志未提交 Git。早期负对照与开发诊断位于工作树内被忽略的专用目录，正式两轮全套与打包测试输出位于仓库外，均未覆盖历史证据。

首次独立审查的结论及后续修复见本报告开头。
