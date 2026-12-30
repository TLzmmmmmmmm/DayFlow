# Phase B-2.2 自动顺延失败恢复

本轮仅处理 A05。B-2.1 批准基线为 `bfd4e7cda7034ed2e754df3c6abfd519bb82c08a`。本地和 GitHub 工程分支一致后，先以 bd3cafa 记录上一阶段的审查、验收与批准结论。B10、B11 均为 DEFERRED BY PROJECT OWNER，保留历史失败，未调查或修改业务逻辑。B09 保留现有交互，B12 保留诊断。

冻结提交为 `69c6195b213732d9d1eff60bbe6265ce1cb14555`，分支 codex/v0.1.7-engineering，版本 0.1.6，Schema 5。首次 Independent Review 为 CONDITIONAL PASS。原 A05 重试策略通过独立逻辑验证，B22-R01 的负对照和定向修复见 [R1 实施记录](phase-b-2.2-r1.md)。未修改 main、标签、正式安装、个人库、备份、Settings、历史 Preview 或依赖。未启动 B-3。

## 负对照

在隔离 Electron 中将渲染进程时钟停在本地 2036-12-21 23:59:59，并独立设置测试主进程日期。通过真实业务接口创建两个普通未完成任务 One、Two，一个已完成任务 Done，一个每周日重复的任务 Weekly。仅测试进程安装 IPC 观察器，未改动系统时钟或正式应用。

1. **失败后错误切日**。在更新 Two 前用 SQLite 触发器中止事务。顺延 One 的更改也被回滚。基线的 useRollover 在失败后把 previous 更新为今天，仍保留 follow。撤销触发器后，下一秒界面切到 12 月 22 日，右栏为空，只有一次失败请求，两个任务仍在 21 日。另三项在 1 秒到期前发送 focus、resume，观察到提前发出的第二次请求。
2. **回执丢失后列表不恢复**。预先浏览 22 日，在真实事务返回 moved=2 后令处理器抛错。单次重新聚焦时下一次返回 moved=0，错误消失但仍显示零条顺延标记。连续唤醒还可使原版处理器实际执行三次，移动数依次为 2、0、0。两次实验分开保留。

## 修复

- 新增 rollover.ts 管理每轮状态。原有每秒定时器检查本地日期及暂缓的工作。空闲且日期未变时不访问数据库。每次收到失败结果后才启动一次性计时器。等待期间、正在写入或刷新时，重复唤醒不再排队。第四次失败后停止自动尝试。手动 Retry 只在耗尽状态生效，第一次点击即锁定新一轮。
- useRollover.ts 仍调用无日期参数的 tasks:rollover。主进程每次在 service.write 内获取本地日期。沿用已有普通未完成任务筛选、排序、originalDate、事务和幂等保护。没有修改主进程、仓储、协议或表结构。
- 顺延成功后，若仍在此前的今天，则随日期切换触发常规读取。浏览其他日期时保留当前位置并主动读取，包括 moved=0。若操作中再次跨日，重新按实际日期处理。保留编辑、失败标题草稿、输入法、弹窗、按键拖动和保存保护。若读取期间开始编辑，暂缓应用快照，空闲后仅重新读取。组件卸载或页面退出时清除计时器，迟到回执不能重启恢复。
- 正常成功无通知。自动恢复期间已加载的列表显示 “Could not carry over unfinished tasks. Retrying…”。四次失败后显示 “Could not carry over unfinished tasks. Please retry.” 和 Retry。已提交后的读取失败走既有读取错误和 Reload，不消耗写入重试次数。重试状态只保存在当前运行会话，重启按原冷启动规则检查。

## 验证方法

采用 Playwright 可控时钟和独立 Electron Profile，任务表更新通过真实 SQLite 执行。在没有其他用户操作阻塞的情况下，跨日首次请求为第 0 秒，连续失败后的后续请求为第 1、4、14 秒。各等待期结束前 1 毫秒验证请求数未增加。另将第一次失败回执扣住 4.321 秒，确认等待期从收到失败时开始。忙碌时到期的动作推迟至下一次空闲检查。测试中的多日唤醒由跨日时钟跳转与 Electron powerMonitor 的 resume 事件模拟，未让电脑实际休眠。

| 范围 | 检查 |
|---|---|
| 成功和重试上限 | 首次成功与连续失败 1 至 4 次。成功后推进 16 秒无追加请求，耗尽后推进 30 秒并触发唤醒仍只有 4 次。连续 10 次点击 Retry 只新增一次请求 |
| 保护操作 | 真实 Event 拖动跨午夜后保存 09:30–11:00。Quick Input 打开时不顺延。中文合成输入及未提交草稿保持，提交后顺延。原有重命名、按下控件及任务拖动断言保留 |
| 日期和数据 | 恢复期间从 22 日跳至 25 日。此前浏览 18 日或 29 日时保留所选日期。断言普通任务 ID、顺序、originalDate、重复实例及完成记录，关闭重启后逐条比较 |
| IPC 和读取 | 丢失回执后首次移动 2 条，再次移动 0 条，列表恢复且数据不变。写入成功后单独令 goals:list 失败，20 秒后仍只有一次写入，Reload 仅恢复读取 |
| 清理 | 挂起请求、退避期间停止、页面退出、重复焦点及手动触发。单元测试检查计时器数量为零，延迟回执不再写入或读回 |

## 逐轮结果

专项和全量覆盖重叠，分别列示。前三轮为批准基线的应用及开发中的测试。first、expanded、held 为开发工作区验证。完整回归与解包专项基于冻结提交。

| 轮次 | 通过 / 总数 | 记录 |
|---|---:|---|
| base-midnight | 1/5 | 无失败对照通过，另四项分别出现未重试或提前请求 |
| base-loss | 0/1 | 丢失响应并连续唤醒，预期 2 次，实际 3 次 |
| base-single | 0/1 | 单次唤醒成功后仍显示 0 个顺延标记，预期 2 个 |
| first | 19/19 | 首批 7 项 A05 加既有 rollover 和 cold |
| expanded | 14/14 | 加入多日唤醒、浏览日期、刷新失败、拖动、弹窗和输入法 |
| 定向单元测试 | 4/4 | 调度、释放、退出、延后读回 |
| held | 16/16 | 增加回执延迟与页面退出 |
| 开发 ESLint | 首次失败 | 扫入上一阶段被 Git 忽略的临时 Preview 验证脚本，14 条错误。核对其与原归档源文件 SHA-256 一致后，工作区临时副本加 .txt 后缀并复核内容不变。未改规则、历史包或 Preview。保存了单文件复现日志 |
| 冻结检查 | 通过 | TypeScript、ESLint、单元测试 17 文件 57 项、Build、Windows x64 解包构建 |

| full | 271/274 | 源码完整首轮 9.2 分钟。A05 16/16。其余三项首败见下文 |
| package | 87/87 | Windows x64 相关专项 2.5 分钟，包含 A05、既有顺延、冷启动、B-1/R1、持久化、刷新和 M4-R05 |
| full-recheck | 273/274 | 同一冻结提交全套复测 9.9 分钟。A05 16/16，首轮三项均通过，另有一项上边缘 Resize 失败 |
| targeted | 5/5、5/5、5/5 | 两个方向的 extension、单实例焦点、M4-R05 单端点、M3-R07 错格。原有用例各重复 3 次，均通过，不能排除间歇风险 |

### 首轮源码失败

- 第 229 项 instance.spec.ts 第 57 行，第二个隔离窗口没有在 5 秒内报告获得焦点，发生在发出重复启动请求之前。保留双方 Profile 的独立路径记录和 Trace。
- 第 244 项 range-race.spec.ts 第 118 行，外部修改一个端点后未观察到预期的 Save failed。退出后只读核验，数据库保留外部修改后的 10:00–11:00。断言早于用例内 record 调用，缺少该次完整的输入至提交轨迹，无法判定漏提示原因。
- 第 253 项 resize-guard.spec.ts 第 62 行，预期一个 eventResize，实际零个。guard.json 有 35 条 buttons=0 的 mousemove，其中一条在预设干扰格 45，之后还有一条位于第 86 格，最终在第 62 格松开。未发出 events:update。时间轴、右栏和 SQLite 保持 14:00–15:30。额外输入源未明，沿用 B12 的已接受风险，未修改校验。
- 三项首败保留 error-context.md 和 Trace，Resize 另有截图及 JSON。只读核验三项涉及的隔离库完整性和外键均正常。未据此推断三项有共同原因，也未将失败归因于人工输入。原断言和应用逻辑保持冻结。

### 第二轮源码失败

第 224 项 extension.spec.ts 期望将 09:00–11:00 延长为 08:30–11:00。extension-failure.json 显示按下在第 36 格，滚动位置从 425 到 422，pointerup 位于第 34 格，mouseup 位于第 33 格。FullCalendar 返回 −30 分钟，整数鼠标松开格对应 −45 分钟，与原校验拒绝写入的条件一致。观察到零次更新，数据库保留原时间。该次未发现 buttons=0 的额外移动，不能与首轮 Resize 简单归为同一原因。两轮源码均非全绿，保留这些未定风险供审查，不在 A05 内改动。

### 环境与复验

Windows x64 10.0.26300，Pacific Standard Time，Node 26.13.1，npm 11.20.0，Electron 45.7.0，Playwright 1.66.0，better-sqlite3 13.2.0。独立核验使用 SQLite 3.54.1。Windows 解包目录为 dist/b22-69c6195/win-unpacked，未签名、未安装。

| 构建文件 | SHA-256 |
|---|---|
| DayFlow.exe | 9de8ef0432b8b4c7c7ec31a2e0da2bb86b966f729a071d718a05072c96559c7e |
| resources/app.asar | 5f687fc36a95a177bdd8971ac46072128758951cb8ba781a890dc5cab6aca9d7 |

1. 对冻结提交执行 npm run typecheck、npm run lint、npm test、npm run build。单测专项执行 npm test -- rollover。
2. 新建私有输出目录。源码轮确保未设置 DAYFLOW_TEST_EXE，按轮分别执行 npm run test:e2e -- a05.spec --output=<新目录> 或去掉 a05.spec 运行完整套件。使用 tests/e2e/window.ts 校验两个运行路径并记录 PID。负对照用批准基线应用构建配合冻结测试，筛选 midnight failures 和 lost IPC，使用独立合成库。
3. 以 electron-builder --win --dir --x64 --publish never 生成独立目录。仅在打包测试进程把 DAYFLOW_TEST_EXE 指向解包版可执行文件，使用过滤参数 `a05.spec rollover.spec cold.spec b1.spec b1-r1.spec persistence.spec mixed-groups.spec native-db.spec store.spec refresh-review.spec range-race.spec`。原始日志保留每轮实际命令。
4. 每次 A05 记录时在测试进程中执行 integrity_check 和 foreign_key_check。退出后按专用轮次和用例路径使用只读连接，逐行核对 tasks 与最后一次 a05.jsonl，检查原日期、完成状态、顺序、重复系列数量、Schema 和重试时点。沙箱首次未能打开 WAL 模式库，授权后按原只读模式完成检查。

### 证据与审查

held、full、package、full-recheck 各 16 个 A05 隔离库，共 64 个，独立检查均为 Schema 5、integrity_check 返回 ok、foreign_key_check 零行。两个丢失回执场景均观察到 2、0 的移动数，界面恢复两条任务。

[Evidence Manifest](../acceptance/evidence-manifest.json) 追加 DayFlow-B22-69c6195.zip。875 个原始成员另加 index.json，SHA-256 为 54483549255c68de6768e2e97caf892eaa8b1d7d3ba7468c84e05e8bf6951a9b。两份同盘副本分别验证 CRC、独立解压、文件集合、源文件及解压结果 SHA-256，无法防范整盘故障。通过 baseline、development、tested、runs 索引定位负对照、首败、复测、a05.jsonl、检查脚本及命令。未归档运行库、Profile 或程序包。原始日志、Trace 和路径保留在本机，未提交到 Git。

建议独立审查重点核对重试间隔、耗尽与手动恢复、丢失回执后的无移动刷新，以及两轮全量未同时全绿的风险。未代填人工批准。
