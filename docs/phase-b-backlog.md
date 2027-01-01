# Phase B 工程改进清单

**Phase B 已关闭 · 2026-12-31**。v0.1.7 已原位部署，Schema 6 迁移及重启核验通过。以下按阶段保留历史决策。B12 继续由 Owner 延期，构建链 tar 风险保留。见[正式发布报告](reports/v0.1.7.md)。等待 Owner 最终确认。

## Phase B-1 · 数据完整性与单实例

Owner 已批准开发。实现与验证见[实施记录](reports/phase-b-1.md)，首次独立审查结论为 CONDITIONAL PASS。R1 已修复标题重试快照和 Step 连续修改后删除问题，Independent Review 和 Project Owner Approval 均为 APPROVED，批准基线为 6fe2065。开发基线为 v0.1.6、Schema 5，Phase B 完成后统一发布 v0.1.7。

| 编号 | 当前范围 | 状态 |
|---|---|---|
| B1-01 | 按 UserData 获取单实例锁，复用已有窗口，隔离 Preview 和自动化环境 | 已批准 |
| B1-02 | 普通 Event、Task、Goal、Step 事务内过期写入保护，顺延、删除、冲突草稿与快速操作验证 | 已批准 |

本阶段保留升级与恢复管理规范。Owner 已排除日常自动备份、轮换、备份设置、完整 Settings、自动云端及异盘备份。以下 B05、B13 仅描述恢复验证及授权保存建议。测试启动参数仅用于降低本轮缓存积累，未实施 B01 自动清理。

## Phase B-2.1 · 拖动可靠性

基于 6fe2065，开发分支 codex/v0.1.7-engineering。见[实施记录与复验步骤](reports/phase-b-2.1.md)。Independent Review 为 APPROVED WITH KNOWN RISKS，Project Owner Acceptance 为 PASSED，Project Owner Approval 为 APPROVED。批准基线 bfd4e7c。

| 编号 | 本轮结论 | 剩余事项 |
|---|---|---|
| A02 · CLOSED | 已复现重复实例脱离系列时的连续操作丢失。按事务结果交接身份，保留原有时间冲突检查 | 人工验收已通过 |
| B08 · P1 · CLOSED | 增加逐步预览、请求、结果、持久化检查。两次反向动作同时未保存的负对照被识别 | 保留原 16 步节奏、非零净位移与固定种子回归 |
| B09 · P1 · ACCEPTED LIMITATION | 已测短事件、分钟偏移、跨日裁剪与自动滚动。零高度片段无法直接抓取 | 保持现有交互 |
| B12 · P1 · DEFERRED BY PROJECT OWNER | 隔离测试增加输入与日历生命周期轨迹，单格和多格错位均被拒绝 | 历史额外输入根因未明。保留现场与诊断，禁止采集私人输入或屏蔽设备。Electron 45.8.3 #56397 仅为未来线索 |

## Phase B-2.2 · 自动顺延失败恢复

批准基线 bfd4e7c。仅处理 A05，冻结被测提交 69c6195。见[实施报告与负对照](reports/phase-b-2.2.md)。首次 Independent Review 为 CONDITIONAL PASS。新增问题见 [R1 实施记录](reports/phase-b-2.2-r1.md)。Independent Review 为 APPROVED WITH KNOWN RISKS，Project Owner Approval 为 APPROVED。批准基线 072c15c，历史 Resize 间歇性失败仍为已知风险。未发布。

| 编号 | 实施结果 | 状态 |
|---|---|---|
| A05 | 自动顺延失败后依次等待 1、3、10 秒，最多四次。耗尽后仅由 Retry 开启新一轮。成功后刷新，即使 moved 为 0。读取失败保留独立 Reload | 原重试策略通过独立逻辑验证 |
| B22-R01 | 区分环境唤醒与历史任务保存。保留当前事务可能未覆盖的新请求，合并补充顺延，沿用重试与手动恢复限制 | 已批准，保留已知风险 |

## Phase B-3.1 · 自动化测试工作区

基于 072c15c，先单独登记 B-2.2-R1 批准，再实施 B02 和 B01。首次 Independent Review 为 CONDITIONAL PASS。R1 已批准，Independent Review 为 APPROVED WITH KNOWN RISKS，Project Owner Approval 为 APPROVED。批准基线 01c602d4fc5744528e10be56f74e390bbfb19090。见[报告](reports/phase-b-3.1.md)和 [R1 复验](reports/phase-b-3.1-r1.md)及[命令和边界](workspace-management.md)。v0.1.6 和 Schema 5 不变。仅为开发工具。B10、B11 仍为 DEFERRED BY PROJECT OWNER，历史 Resize 失败尚未解决。

Q1 仅放行本轮成功且证据已核验的空索引。Q2 未排除故障依赖时保护整个失败 Profile。Q3 中断仅报告，另行审批。Q7 不增加产品入口。Q4 保留最近两版正式安装器、Q5 永久保留既有正式验收证据并自动核验、Q6 对重复构建、历史安装器及 Preview 自动列候选并在发布时统一审批，均已批准，仅记录，留待 B-3.2。其余候选沿用原审批边界。

### B-3.1-R1

保留 B09、B12 历史输入及拖动风险。真实符号链接验证受权限限制，空索引清理收益有限。

- B31-R01 · P2 · CLOSED。按尝试登记 Playwright 输出目录。仅关联已验证的目录和清单内文件，保留启动前失败材料，按集合统计保护数量与大小。
- B31-R02 · P2 · CLOSED。核对整轮退出码、Reporter 清单、重试序列和最终预期结果。无法解释的矛盾整轮保护。独立成功 Profile 仍按原规则处理。
- B-3.2 调查事项。分析测试工作区整体空间增长，分别核算 Profile、数据库及伴随文件、诊断、索引、编译结果、保留现场及归档的增长来源。当前空索引收益很小。此处仅登记调查，未启动 B-3.2，未扩大白名单或授权历史清理。

## B01 — Automated Test Profile Cleanup · P1

已实施。受管运行结束后仅处理内容和身份均匹配的 JS 与 Wasm 空索引，其他缓存保留。

- 问题与原因：历史图形缓存曾累计约 48 GiB。重复运行和重试创建独立 Profile，缺少统一的结束与中断处置。
- 建议：按运行标识登记根目录和进程，正常退出后识别可再生缓存。先执行 B02 的保留判断。
- 验收：模拟成功、失败、重试、强制中断和目录联接。只有成功且确认无依赖的缓存进入候选，跨根路径、活动目录和数据库零误选。
- 风险：进程仍在写入，图形故障可能依赖缓存状态。

## B02 — Failure Artifact Retention · P1

已实施。独立运行和尝试索引先于清理，首次失败独立保留。

- 问题与原因：首败与重试输出分散，按最后结果留存会丢失首败。
- 建议：每次尝试独立记录提交、环境、日志、可用 Trace、截图、输入和复现步骤，缺失项注明原因。
- 验收：失败后重试成功，两次结果均可定位。隔离恢复首败材料可校验，公开摘要不含私密内容。
- 风险：截图、日志和 Profile 可能包含个人数据。

## Phase B-3.2 · 发布工作区及历史证据

基线 01c602d，先以 fb3daad 独立登记 B-3.1-R1 批准。按 B04、B07、B03 顺序实施，只读盘点与审批清单见[报告](reports/phase-b-3.2.md)。首次 Independent Review 为 CONDITIONAL PASS，空间决策仍待 Owner。旧阶段未实施的措辞描述当时状态。Q4、Q5、Q6 已纳入只读管理，Q7 保持开发工具边界。未获得任何历史清理授权。

- B04 已实现目录身份去重、分类与差分。B-3.1-R1 转入的增长调查已完成，增长样本仅两组，继续观测。
- B07 已核对全部已登记主副本和恢复样本，保留历史格式与路径映射，新增证据只追加。
- B03 按部署身份和恢复依赖分级，两个重复解包目录仅供审批，当前执行量为零。未启动 B-4。

### B-3.2-R1 · 已通过复审

- B32-R01 已按根、完整文件集、目录和文件身份绑定候选，独立核算见[复审报告](reports/phase-b-3.2-r1.md)。无删除授权。
- B32-R02 已检查固定基线以来的 Git 父子边，无法证明只追加时阻断候选。未启动 B-4。

## B03 — Release Workspace Cleanup · P2

- 问题与原因：多轮同名安装器和解包目录并存，仅凭版本号无法识别批准包。
- 建议：按完整哈希和发布身份生成候选表，关联部署与恢复记录。
- 验收：用同名异哈希样例验证，当前批准包、未保护资料及活动目录永不入选。缺少恢复验证时阻止移除。
- 风险：误选唯一回退资源或跨越工作树边界。

## B04 — Workspace Size Audit · P2

- 问题与原因：重复引用、嵌套路径及硬链接会夸大可释放空间。
- 建议：按已登记根和文件身份去重，分别输出逻辑字节、自由空间变化、跳过项和原因。
- 验收：嵌套、硬链接、循环联接和拒绝访问样例计数正确，无重复、无越界、无写操作。
- 风险：并发写入及文件系统分配会影响前后比较。

## B05 — Backup and Recovery Validation · P1

- 问题与原因：同盘备份共享故障点，仅校验主库可能漏掉 WAL 中的提交。
- 建议：记录一致快照、介质与程序版本，隔离恢复整套文件并比较结构和业务摘要。
- 验收：非空 WAL 用例恢复已提交状态，完整性正常且无外键错误。损坏、缺件、错配快照均阻止继续，正式库无写入。
- 风险：恢复工具误连正式数据，旧版本无法读取新结构。

## B06 — Dependency Maintenance · P2

- 问题与原因：Electron 与 SQLite 原生模块存在运行时兼容约束，开发依赖告警与生产风险可能混淆。
- 建议：分开评估生产和开发依赖，按兼容组在独立变更中升级，保留锁文件回退点。
- 验收：干净安装、类型检查、静态检查、单元、源码及打包回归和 SQLite 启动验证通过。未解决告警逐项说明。
- 风险：原生模块加载失败或打包行为变化。

## B07 — Historical Evidence Management · P2

- 问题与原因：目录迁移后旧 source 可能不存在，补修包与首版的测试范围不同。
- 建议：按构建、批准快照和修订维护只追加索引，私有保存旧路径映射。
- 验收：对照 [Manifest](acceptance/evidence-manifest.json) 核验两份归档与成员，抽查旧路径恢复。篡改成员、缺包或重复索引均报错，原件不变。
- 风险：错误关联构建，或把内部路径带入公开索引。

## v0.1.6 后续建议（未排期）

B10、B11 保留历史失败，未解决。本阶段不调查、不修改相关业务逻辑。

| 编号 | 问题及建议 | 验收标准与风险 |
|---|---|---|
| B10 · P2 · DEFERRED BY PROJECT OWNER | M2-R01 偶发任务顺序差异。采集勾选、提交、导航与重载快照 | 区分异步刷新与持久顺序错误，不放宽 ID 和排列断言 |
| B11 · P2 · DEFERRED BY PROJECT OWNER | Tooltip 偶发超时。记录悬停、失焦、滚动和 DOM 重挂时点 | 可区分取消和漏显，保持既有延迟与断言 |
| B13 · P1 | 同盘副本无法抵御磁盘故障。扩展 B05，在经授权的异盘保存受保护的恢复材料 | 核实不同物理介质并定期演练配套恢复，避免私人资料外泄 |

### B-3.2-R1 批准记录

基线 2de1c95a5f25f710ae5ef71f2658cd838d9b3d86，Independent Review APPROVED WITH KNOWN RISKS，Project Owner APPROVED。B32-R01、B32-R02 均关闭。两个重复解包目录保留至 v0.1.7 正式发布统一审批。正式版 v0.1.6，Schema 5。

## Phase B-4.1 · 性能与扩展性

- A03 已完成测量和局部查询优化，等待 Independent Review。见[实施报告](reports/phase-b-4.1.md)和[基准使用说明](../tools/perf/README.md)。保留完整历史，Schema 5、索引和 v0.1.6 不变。
- 普通日期达到目标。500 个普通事件及 500 个普通任务集中在单日时仍有可见等待。登记为后续评估项，未扩大本轮改动。
- Owner Q7 C 决定将手动清理历史业务数据列为 B-4.3 候选。仅登记，未实现，未授权删除。未启动 B-4.2 或 B-4.3。

### B-4.1 正式批准

批准基线 fba82cd15bb2f15145ba186d3a54dd32f5189a7f。Independent Review APPROVED WITH KNOWN RISKS，Project Owner APPROVED。A03 CLOSED。保留极端单日密度延迟、超长期内存增长未排除、B09 和 B12 历史输入及拖动风险、冷启动及极限样本限制、同盘 Evidence 风险。B10、B11 继续延期。正式版本 v0.1.6，Schema 5。

## Phase B-4.2 · B06 依赖维护

已完成基线审计、ESLint 间接依赖安全补丁组、独立本地审计工具和双环境验证。Independent Review 为 CONDITIONAL PASS。见[实施报告](reports/phase-b-4.2.md)与[逐项评估](reports/phase-b-4.2-advisories.md)。

### Phase B-4.2-R1 · 等待 Independent Re-review

B42-R01 隔离并验证两种审计范围，B42-R02 拒绝自相矛盾的报告。保留 Electron 45.8.3。打包版窗口焦点及四项间歇失败均有通过记录，两轮均未单轮全绿，提交复审。Owner 保留 tar 构建链风险，v0.1.7 发布前复查上游及运行时。B12 延期，未启动 B-4.3。见[本轮报告](reports/phase-b-4.2-r1.md)。

### B-4.2-R1 正式批准

基线 e6dea51e4acde64c7f7c24813d08a1c16c8bec52。Independent Review APPROVED WITH KNOWN RISKS，Project Owner APPROVED。B42-R01、B42-R02 CLOSED。保留 Electron 45.8.3、better-sqlite3 13.2.0、应用 0.1.6。构建链风险、打包版间歇失败记录继续保留，B12 DEFERRED BY PROJECT OWNER。

## Phase B-4.3 · Clear History

Owner 已批准[最小 Schema 6 方案](reports/phase-b-4.3-schema.md)。两类系列各增加可空清理边界。已实现按实际结束或计划日期预览、二次确认、原子删除及冲突重验。独立合成 Preview 已通过[人工验收](acceptance/clear-history.md)并在部署后清理。见[实施报告](reports/phase-b-4.3.md)。

### B-4.3 正式批准 · v0.1.7 发布授权

开发提交 5fe292588bd628f1c33e9845f65cba78cf9e23fb，原 main bf082c6a1f8e2acc366d26c04c39f3a8a8ae2bb9。Independent Review APPROVED WITH KNOWN RISKS，Project Owner Acceptance PASSED，Project Owner Approval APPROVED。Q1–Q7 均选 A。授权在验证备份、恢复与隔离迁移后原位升级。保留既有风险，不启动后续开发。
