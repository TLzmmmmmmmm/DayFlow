# Phase B-2.1 拖动可靠性实施记录

B-1 的 Independent Review 和 Project Owner Approval 已在 36cfd13 记录。批准基线为 `6fe2065c6748d762f701eaae75f34adfbfb4f6dc`。分支 `codex/v0.1.7-engineering`，冻结被测提交 `ef620c4fad5bc23603840e865b1c5c21230e5877`。版本 0.1.6，Schema 5。Independent Review 为 APPROVED WITH KNOWN RISKS，Project Owner Acceptance 为 PASSED，Project Owner Approval 为 APPROVED。批准基线 bfd4e7c。A02、B08 均为 CLOSED。B09 为 ACCEPTED LIMITATION，保持现有交互。B12 为 ACCEPTED RISK，保留诊断能力。未触碰正式安装、个人数据库、main 或标签，未进入 B-2.2。

## A02 · 已复现的应用缺陷

第一次移动重复实例时，series.ts 在事务内排除原实例，插入独立事件并用 event_origins 关联系列与原始起点。旧版 DayCalendar 只投影时间，第二次操作仍可能携带系列身份。隔离 Electron 基线的三种轨迹如下。

| 首次 events:series 回执到达时点 | 原行为 |
|---|---|
| 第二次按下后、移动前 | identity-changed，第二次未提交 |
| 第二次移动中 | context-replaced，FullCalendar 触发 eventReceive |
| 第二次松开时或之后 | 继续向 events:series 提交旧实例，EVENT_CONFLICT。六次连续移动发出六次系列请求 |

按下前释放及切换不同系列在基线已通过。测试在执行真实 IPC 处理器并读取 SQLite 后才扣住回执。首次失败用隔离库触发器中止插入，基线仍会发出第二次系列请求。

修复局限于 DayCalendar.tsx 和 usePlanning.ts。按下时保存该事件未结束的请求。仅对依赖拆分结果的操作保留按下时的日历上下文，直到 FullCalendar 的 Stop 回调。普通点击另行释放。后续预览立即展示，以首次成功结果返回的独立 ID 关联日历临时身份，后续回执必须保持同一身份且时间与上一次预览一致。仅最后一项清理预览。选中动作发生在用户提交时，延迟派发不会重选其他操作之前的事件。

依赖请求沿用 events:update 与前次确认的起止时间。event-repository.ts 仍在写事务内检查预期范围。首次失败终止依赖链，外部改时或删除仍拒绝。未修改 resize-guard.ts、主进程、IPC 协议、存储结构、单实例或依赖。无等待 Saved 的门槛，无固定冷却时间，无标题或相邻时刻匹配。

17 个场景覆盖五个回执时点、六次移动、两种移动与 Resize 顺序、Resize 中回执、不同系列、跨日、已完成实例、首次回滚、外部改时与删除、快速松开及未来例外。检查下一周实例、排除状态、独立记录、来源、颜色、Notes、完成状态与重启。未来例外在重启后经过 ends:read 与 ends:delete 删除，核验关联和未来实例均消失。松开时点由捕获阶段的 mouseup 请求释放，跨进程实际调度顺序以轨迹为准。

## B08 · 自动化判定缺口

原 16 步交替序列两个目标均可回到起点。负对照在合成库使用 BEFORE UPDATE 触发器拒绝两次反向操作。两次真实请求均失败，终点检查通过，逐步断言在 saved step 1 失败。生产应用没有用于此对照的开关。

保留原随机抓取算法和种子 116。新增 17 步交替、17 步同目标和两步反向序列，前两者分别净移 30、60 分钟。每组结束核对全部步骤，组内不等待 Saved。gestures.jsonl 包含序号、ID、原时间、期望位移、释放前镜像、松开坐标、命中、应用决策、IPC 参数、结果、错误和处理器返回后只读连接查得的行。最后核对时间轴、右栏、数据库、重启。观察器增加了测试开销，不用于推断生产延迟。

## B09 · 实测可操作边界

实测选中卡片高度，单位 CSS px。普通与重复结果一致。DPI 为 CDP 模拟比例，未修改 Windows。末列是 23:55–次日 00:05 当天的可见片段。

| 窗口 / 比例 / 缩放 | 1 分 | 5 分 | 10 分 | 15 分 | 20 分 | 30 分 | 末 5 分 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1050×760 / 1.25 / −2 | 0 | 1 | 3 | 6 | 8 | 13 | 0 |
| 1421×941 / 1 / Fit day | 0 | 3 | 7 | 12 | 16 | 22 | 3 |
| 1200×810 / 1.5 / +3 | 0 | 6 | 14 | 21 | 25 | 41 | 6 |
| 1421×941 / 1.25 / +7 | 2 | 20 | 38 | 60 | 81 | 125 | 20 |

矩阵 80 个组合中 72 个可命中，8 个实测零高度，未向邻近卡片发送点击。+7 的 1 分钟卡片可拖动，但上下手柄高度均为 0。Fit day 的 5 分钟卡片也没有可用手柄。现有交互保持不变。可用右栏编辑时间。候选方案一是给短片段增加最小可视高度，需要另外处理相邻卡片遮挡。方案二是仅选中后提供卡片外的独立手柄，需要评估与相邻事件的命中冲突。Owner 已决定维持现有交互。

另测 09:10–09:40、09:07–10:23、22:30–次日 01:00、跨日尾段、1556 分钟事件、部分滚动裁剪、自动滚动与上下 Resize。抓取点轮换上、中、下和格边界，按实际命中选点。主体以 15 分钟位移保留偏移和完整时长，09:07–10:23 下移一格为 09:22–10:38。初版测试将跨午夜记录的全长当作可见时长，并在上手柄靠近滚动区边缘时继续向外拖。已改为检查可见分钟数和允许不可命中的明确组合，独立 Resize 前将目标移回可操作区，保留原时间断言。

## B12 · 历史风险仍开放

仅隔离测试页在手势期间记录 pointer 和 mouse 的按下、移动、松开、取消、button、buttons、可用的 pointerId、时间、焦点、坐标、滚动量、格高、镜像、FullCalendar 生命周期和 DayFlow 校验。测试在该窗口内用 sendInputEvent 注入无按键移动。预期 +60 分钟，注入后实际镜像分别为 +45 和 +15 分钟，均为 delta-mismatch，显示错误且没有 events:update。正常、快速松开、合法滚动和保存回执触发刷新均有对照。原有无按键额外移动断言保留。

历史 [R2 打包版](v0.1.6-R2.md) 7 条及[正式安装专项](v0.1.6.md) 30 条额外移动无法由本次合成输入归因。保留原始现场及诊断能力，不归因于用户，不屏蔽设备，不改系统设置，未在正式环境复现。


## 验证与证据

Windows x64 10.0.26300，Pacific Standard Time，Node 26.13.1，npm 11.20.0，Electron 45.7.0，FullCalendar 6.1.22，Playwright 1.66.0，better-sqlite3 13.2.0。Windows 包由 electron-builder --win --dir --x64 --publish never 生成，不签名、不安装。EXE SHA-256 为 207aebe90f347d351ff9ec0088edcd28912a4e64e681f15a39a35fe5c519f05c，app.asar 为 5d408e9d4390ec36a3a1647921dc515610d0821d7f3c7105ddaaca2d1e7f279d。

各轮独立，专项与完整套件有重叠，不累加。前三轮使用批准基线的应用代码及开发中的测试，first、second 为开发中构建。其余回归使用冻结提交。

| 轮次 | 通过 / 总数 | 结果说明 |
|---|---:|---|
| red-series | 2/14 | 原版仅 before、other 通过。其余 12 项保留首次失败轨迹 |
| red-pair | 0/1 | 预期失败。终点正确，两个保存结果均为 false |
| geometry-base | 23/27 | 缩小下跨午夜可见长度判断 2 项、上手柄测试位置 2 项失败 |
| first | 40/42 | 修正测试坐标后 B09 通过。pressed 和 moving 仍失败，mouseup 后 eventsSet 早于 eventDragStop |
| second | 17/17 | 保留上下文至 Stop，增加 future、fast、resize-moving |
| 冻结工程检查 | 通过 | TypeScript、ESLint、Unit 16 文件 53 项、Build、Windows 解包构建均通过 |
| full | 258/258 | 完整源码 E2E，8.5 分钟 |
| package | 136/136 | Windows x64 解包专项，4.7 分钟 |
| stress 第 1 轮 | 17/17 | 源码 A02 延迟回执 |
| stress 第 2 轮 | 17/17 | 独立目录重复全部场景 |
| Preview | 2/2 | 直接启动与带专用路径重启，确认版本、锁、路径和样例 |

源码和打包版均覆盖 R2、M4-R05、M5-R02 冲突刷新、Resize、跨日、Manage Series 删除保护、B-1 与 R1、单实例。SQLite 快照要求 integrity_check 为 ok 且 foreign_key_check 零行。两版分别复算 B08 的 52 步，A02 的 19 个依赖请求各有两个预期外部冲突。六次移动累计位移依次 +30、+60、+75、+45、+60、+105 分钟。两轮 stress 的 38 个依赖请求合计 4 个预期冲突。复算保存的 gestures.jsonl 和 r2.jsonl，未观察到合成注入之外的无按键移动。结论限于采集窗口。

### 复验

1. 用冻结提交执行 npm run typecheck、npm run lint、npm test 和 npm run build。源码轮不设置 DAYFLOW_TEST_EXE。每轮为 npm run test:e2e -- --output=<全新独立路径> 分配唯一目录。压力轮追加 b21-series.spec --repeat-each=2。
2. 负对照用批准基线构建应用并配合冻结测试。运行 b21-series.spec，复现原始 14 项时排除新增的 future、fast 和 resize-moving。B08 仅在专门的负对照进程内设置 DAYFLOW_B08_CONTROL=1，运行 drag-r2.spec -g opposites。保留预期失败，正常回归移除此变量。
3. Windows 解包轮将 DAYFLOW_TEST_EXE 指向独立构建的 win-unpacked/DayFlow.exe。过滤参数为 b21 drag-r2.spec drag-preview.spec resize- range-race.spec cross-day.spec manage series.spec b1.spec b1-r1.spec instance.spec stabilization.spec db-review.spec native-db.spec store.spec。完整命令、PID、隔离路径和首败见各轮私有日志。
4. 直接启动 %USERPROFILE%/DayFlowPreview/B21-ef620c4/App/DayFlow Preview.exe。userData 与 sessionData 均为 App 旁的 UserData。未建快捷方式。哈希与解包版一致。样例从 2026-12-29 起每日重复，含 09:07–10:23 Morning workshop、12:00–13:15 Reading、14:00–14:05 Check-in 和 22:30–次日 01:00 Night shift。请 Owner 连续移动同一实例，交替移动和 Resize，核对右栏、重启、次日、颜色及备注，并评估短事件命中与拖动手感。Preview 未注入延迟或采集输入。人工验收已通过。

### 私有归档

[Evidence Manifest](../acceptance/evidence-manifest.json) 追加 Phase B-2.1。DayFlow-B21-ef620c4.zip 共 748 个文件及 index.json，SHA-256 为 356fbda6d8e08fe398dba15751479f63fc7af5e356d0f17bef634a4a7c0ca17b。两份同盘副本已独立解压，CRC、集合、源与解压成员 SHA-256 一致，不能防范整盘故障。按 baseline、development、tested 与 runs 定位首败、截图、Trace、轨迹、版本、命令、复算与 Preview 脚本。程序、数据库及 Chromium Profile 未入 ZIP。原始现场未清理，未上传日志或私人数据。
