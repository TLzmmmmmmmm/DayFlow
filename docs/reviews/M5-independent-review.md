# M5 独立审查与专项调查 · 2026-12-16

审查基线 `d3065825f32944ae933f790f5fdae3b3964bd0ee`，首轮被测源码 `4bb45dce17e3fd5cccbb7cc509f64293a3352896`。Independent Reviewer 审查了 GitHub 源码、打包配置、验收矩阵和测试实现。**CONDITIONAL PASS**，M4 正式归档通过，允许 M5 候选进入作者验收。首轮未发现明确需要立即修改的业务源码缺陷。下文为开发者调查，待独立复审。

## M5-R01 · 子进程异常退出，未定因

要求提取首失信息，与 M3 对照，分离断言、关库、退出和重开验证。时间为本机 UTC−08:00，以下为整个命令的起止时刻。原始日志未单独记录子进程精确时刻、退出码或信号。

| 原始证据 | 时间 | 输出与退出 |
| --- | --- | --- |
| M3 installed-tests.json | 12-15 18:10:01.089232 至 18:11:33.502795 | R01，6.8 s，`R01 passed` 后父进程报 `Error: Command failed: …electron.exe …review.js R01 …`，套件退出 1 |
| M5 09-test-e2e.json | 12-16 12:16:21.738371 至 12:19:02.413157 | R04-view，274 ms，`R04-view passed` 后 `Error: Command failed: …electron.exe …review.js R04-view …`，套件退出 1 |

两例的失败信息出现在测试报告中。stderr 仅有 NO_COLOR 与 FORCE_COLOR 警告，未提供 SQLite 堆栈。execFileSync 使用继承的 stdio 和 15 s 限制，原始日志无法从套件退出码反推原生进程退出码。Windows Application 查询未找到对应的 electron.exe 事件 1000、1001、1002。两次用例不同，均在 finally 前打印通过，不能从最后一行判断崩溃发生在关库阶段。

独立克隆仅给诊断副本 tests/db/review.ts 增加阶段观测。R01 和 R04-view 各 3 次，每次使用新的合成数据库。6/6 的连接状态依次为双开、external 关闭且 db 开、双关，随后记录 app.exit(0) 请求。未观测到 before-quit、will-quit、quit 或 process exit 回调。父进程实际获得 6 个 0。重开只读连接，完整性均为 ok，外键异常均 0，版本均 1，任务 ID、日期、标题、顺序和完成状态与关闭前相同。R04-view 故意移除的视图仍缺失，未自动重建。R04-view 每次比对 1 条任务，R01 每次比对 4 条任务。

未发现这些副本退出导致数据损坏的证据。测试子进程与真实窗口退出路径不同，不能排除低频原生退出问题。再次出现时优先保留 error.status、signal、pid、阶段时间和系统故障事件。未改正式数据库或退出逻辑。证据见新归档 review-d306582 下 review-observed.ts、r01-*.json，原始失败仍在 M3 和首轮 M5 包。

## M5-R02 · 结束时间冲突后重试

要求独立分析 end-only 重试漏提交，M4-R05 保持 CLOSED。原始 14-packaged.json（12-16 12:19:38.024619 至 12:22:16.803558）及 range-race 的 trace.zip、conflict-followup.json 保留。控制实验在原打包版使用独立配置和真实 IPC，记录见 rcdiag.spec.ts 和 comparison 下的 status.json、range.json 与截图。

| 观察 | 首轮失败 | 正常对照 |
| --- | --- | --- |
| 第一手势与重试 | 脚本位置 (670.34,173.33) → (670.34,194.83)，再 (520.47,173.33) → (520.47,194.83)，两次按下均命中开始手柄 | DOM 实测 (670,173) → (670,194)，再 (520,173) → (520,194)，36 → 38 槽 |
| 冲突刷新 | 首次出现 time changed，重试前两视图已为 09:00–12:00 | 首次 Save failed，两视图同步 |
| ResizeStart / Stop / Resize | 原 trace 仅有测试动作。未挂 observe 时 drag.ts 的 started 检查可直接返回 true，无法还原实际回调或额外移动 | 2 / 2 / 2 |
| events:update | 原始调用次数、返回和最终提示缺失 | 两次，先冲突失败后成功，清除冲突并显示 Saved |
| 终值 | SQLite 1797440400000–1797451200000，右栏 09:00–12:00。右栏断言先失败，未取到最终时间轴 | SQLite 1797442200000–1797451200000，双视图 09:30–12:00 |

在相同的第二次手势放开前，分别注入 buttons=0 的移出 (60,78) 和错槽 (520,129)。前者回调计数 2/2/1，后者 2/2/2。两者都仅有第一次冲突 IPC，最终数据库和双视图保持 09:00–12:00，显示 Save failed。这能产生相似结果，但原始失败缺少对应轨迹，**不归入 M3-R07-A，也不建议现在接受风险**。

### 额外复现与修复

- 让第二手势在旧界面开始，松开前释放首次冲突回读。保护正确阻止过期写入，FullCalendar 的 revert 恢复按下时的旧对象，导致时间轴 09:00–11:00，右栏与 SQLite 09:00–12:00。原始失败在重试前已完成刷新，因此不能用这条路径解释原始失败。
- 另一次先成功创建任务，再以错误时间槽结束调整。零更新 IPC，实际时间未变，仍显示上次的 Saved。移出时间轴也可出现相同反馈。
- DayCalendar 在保护拒绝调整且 revert 后重新应用当前事件列表。手势结束时 usePlanning 只清除先前的 Saved，保留失败和冲突。新写入按实际响应报告。未修改数据库事务、expected、指针保护或 Undo。未新增诊断接口。
- 原断言全部保留。range-race 增加事件观测、结果状态、延迟刷新与再次操作。resize-guard 检查已有成功提示的两条拒绝路径。before 8/11，3 个预期失败。after 10/11，新增用例错误地要求成功修改后 updatedAtMs 保持不变，修正为严格递增并核对其余字段。fixed 连同两项 UI 测试 13/13。原始 trace 和中间失败均保留。完整回归另见[验收记录](../acceptance/v0.1.0.md)。

## M5-R03 · 验收范围

[计划](../superpowers/plans/2026-12-13-dayflow.md)已分列矩阵、Renderer 离线、隔离安装升级和未完成的两项人工验证。M5.2 未完成。当前 Windows 11 Home x64 10.0.26300 未发现可用 Windows Sandbox、Hyper-V 管理命令或常用虚拟机工具与标准目录下的可用实例。作者也确认没有独立虚拟机。仅检查环境，未启用功能、修改安全策略或运行正式安装器。[原包 T10 操作](../acceptance/v0.1.0.md#t10)等待独立环境。

## 复审入口

运行 `npm.cmd run test:e2e -- tests/e2e/range-race.spec.ts tests/e2e/resize-guard.spec.ts tests/e2e/m5-ui.spec.ts`。查看 end-only 的冲突后状态、refresh arriving during retry 的中间快照与最终存储断言。control-5 和 control-6 为独立完整对照，原始失败见 09 和 14。诊断脚本的 commit 为调用工作树基线 d306582，rcdiag.spec.ts 运行对象为 4bb45dc 打包版。before、after 和 fixed 使用本地临时改动，正式结论使用干净克隆。归档清单与详细边界见[验收记录](../acceptance/v0.1.0.md)。

## M5-U01 开发复核附记 · 2026-12-16

干净克隆单元 19/19，Electron 开发版 105/105，Windows 打包版 105/105。6 项 U01 在两套中全部通过。打包专项 56/56，单独计数，不与全套相加。 R01 的 db-review 子进程和 R02 的 end-only、刷新交错、保护拒绝反馈继续回归。未从本轮成功反推历史原因，未将 R02 归为已接受风险。R03 仍分别记录 25 项矩阵、Renderer 离线自动化、此前隔离 NSIS 实验及未完成的原包断网与作者周期。作者确认此前跨日期人工核验通过。本轮 U01 尚待作者复验和独立复审。

## 2026-12-16 · Final Stabilization

审查基线 [95dabf3](https://github.com/TLzmmmmmmmm/DayFlow/commit/95dabf34ef91a359db7eb0f3bacd04055b1d8ec4)。以下结论来自作者和 Independent Reviewer。此前的 Conditional Pass、失败日志及对照保留。

| 项目 | 本轮结论 |
| --- | --- |
| M5-U01 | Independent Review APPROVED，Project Owner Manual Acceptance PASSED。跨日期人工验收 PASSED |
| M5-R01 | 保留非阻塞风险。SQLite 测试子进程首次异常退出未定因，尚无数据损坏证据 |
| M5-R02 | 原间歇漏提交仍未定因，按复审建议保留，不扩大原问题调查。新增主体拖动交错复现另列 |
| M5-R03 | CLOSED。作者将真实周期和全新环境原版断网安装延期。正式覆盖升级留待获授权的部署阶段 |
| M5-R04 | Medium。Reviewer 确认 clearSaved 无法阻止较早 Task 成功回执在拒绝手势后重新显示 Saved。开发处理如下，待独立最终验证 |

### 修复前事实

使用 95dabf3 独立克隆和真实 Electron。在临时配置中调用生产 IPC 与 SQLite，延迟的是返回值，未模拟事务成功。before 的两项 T03 通过，以下五项失败。原始数据见工作区证据 before、bodyprobe、context，诊断测试和原始 Trace 均保留。

- Task 回执延迟，拒绝 Resize 或主体移动后，观察到 events:update 为零。释放回执后任务真实落库，界面均误显示 Saved。两个 Task 反序释放也复现。
- SQLite 触发器拒绝测试 Task 插入。回执返回真实错误，再次拒绝主体移动后，原存储错误被 Drop position changed 提示替换。任务表仍为空。
- 外部更新结束至 12:00。首次移动被拒，按住旧事件再移动两小时，松手前释放回读。时间轴显示 11:00–13:00，右侧和 SQLite 为 09:00–12:00。只出现第一次失败的更新请求。额外观测明确第二次 eventDragStop 后进入 eventLeave、eventReceive，未进入 eventDrop。原先新测试假设两次 eventDrop，依据实际回调改为检查完整顺序，同时保留数据库、双视图与请求次数断言。没有修改已有 M0–M5 正常断言。

### 开发处理与剩余风险

- 写入持有开始时的反馈序号，手势结束后旧序号仅丧失显示成功的资格。真实失败始终处理，错误信息优先于手势提示。正常后续移动仍按其结果显示 Saved。提交顺序、数据回填、pendingWrites 加减及 Undo 路径保留。
- 当前界面只有一个时间网格。FullCalendar 6.1.22 在接收上下文改变时可能走转移分支。撤回未授权的临时转入并应用受控事件，普通 drop 保护拒绝后也同步当前列表。无需写库或增加 IPC。未来升级 FullCalendar 要复核此事件序列。
- T03 的上、下边缘测试在异常时另存 extension-failure.json，含时间序列、视图、反馈、IPC 结果与只读数据库快照，随后重新抛出原错。进程已退出时可能只能保留 Playwright 日志和 Trace。
- [当前复测记录](../acceptance/v0.1.0.md)单独列明实际被测提交与控制实验。此前 M5-R01、R02 的原因均未由这些结果确定。当前 M5 未获最终批准。

## Final RC · 2026-12-16 · 作者转达的审查决定

复审基线 `c21a10fe70da1890c70a4270f91630ef1bcb009b`。Reviewer 独立对照新旧 Hook，验证延迟确认、逆序返回、错误保留及正常重拖，后续接受 V01 专项调查结论。R01、R02 原始间歇性漏提交、[V01](../reviews/M5-V01.md) 为 Accepted Risk，原始原因仍未确定。R02 主体拖动冲突、R03、R04 CLOSED。U01 和部署回滚预案 APPROVED。真实使用周期和全新 Windows 原包断网安装由作者延期，后者须在对外分发前执行。正式断网覆盖升级 PENDING，未获执行授权。

作者确认 Tasks 状态文字最终对齐通过。冻结应用 `5e1f4d6cea001bcda6a4fd93f62b495390f4fadd`。本轮构建与自动化属于开发者验证，最终交付差异尚待核验，M5 作者正式批准 PENDING。保留此前全部条件通过与失败记录。

## 最终批准 · 作者转达

**2026-12-16 · M5 Approved / Completed**　Implementation COMPLETED，Developer Verification PASSED，Independent Review、Independent Final Verification、Project Owner Approval 均为 APPROVED。Learning DEFERRED BY PROJECT OWNER。独立最终核验提交 `c40a3769117566bf793605c77d68ff0e327e1427`，批准应用源码 `5e1f4d6cea001bcda6a4fd93f62b495390f4fadd`。仅授权本机离线覆盖，执行结果另记。未授权公开分发或启动 M6。

R01、R02 历史间歇问题及 V01 保留 Accepted Risk，原始原因未定。R02 主体拖动冲突、R03、R04 CLOSED。U01 APPROVED。真实使用周期和对外分发前的全新 Windows 断网安装仍由作者延期。
