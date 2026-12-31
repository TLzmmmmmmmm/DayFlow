# DayFlow 验收证据管理

M4 合并前开始执行，M5 及后续阶段沿用。每次发布先冻结被测源码，再记录验证，最后单独提交文档。测试覆盖、原有断言、失败调查和人工批准要求不变。

## 仓库边界

- Git 保留应用、测试源码、必要 fixtures、配置、锁文件、规格、计划、实现报告、历次审查、验收记录、人工清单、结果摘要和 [Evidence Manifest](acceptance/evidence-manifest.json)。
- 新阶段的少量关键图放在 `docs/acceptance/M<n>/key/`。优先展示可复现失败、修复对照和关键交互。只使用隔离的合成数据，提交前人工检查截图、路径和元数据。已有关键图沿用原路径。
- 测试直接输出到仓库外。归档完整 stdout、stderr、退出码、版本和时区、重复轮次、故障和成功、鼠标轨迹、IPC 与 SQLite 诊断、Trace ZIP、批量截图及中间构建记录。不要把用户截图、业务数据库、凭据或安装包混入。原始日志可能带本机路径，保持私有，外发先获授权并另行脱敏。
- 摘要列出实际被测 SHA、运行环境、通过/失败/未测数量、失败原因和未决风险、复现步骤、关键图、归档索引。专项不与全套累加。不得用复测覆盖历史失败，不得代填人工验收。

## B-3.1 失败材料定位

通过私有日志中的 Managed run 或 workspace scan 定位 Run ID。run.json 和 finished.json 记录提交、环境、执行参数和起止结果。ledger 保存 Playwright 尝试、窗口和进程记录。按 index.json 中 attempts 的 test、retry、repeat、worker 与 id 查找 end.errors、reproduce、files、missing、protected 和对应输出目录。合成输入可以来自被测提交中的用例、fixture 或单独输入文件。未录制视频、启动失败、窗口提前关闭及 Worker 崩溃时按实际材料核对，不能推断已有截图或完整 Trace。

先以 workspace verify 加 Run ID 校验本地现场。index.json 为清理前内容与哈希，seal.json 固定索引，plan.json、cleanup.jsonl、report.json 与 receipt.json 记录一次清理及复核。重试成功不替换前次记录。任何未确定的失败依赖均保留。校验失败和中断保留现场，只读盘点。哈希用于检测损坏，不能对抗具有本机写权限的整体重签。

归档按运行分层保留日志、尝试索引、用例附件和可用轨迹。数据库与 Chromium Profile 留在原受管现场，按索引核验，不进入 Git 或常规 ZIP。Q5 已批准永久保留既有正式验收证据并自动核验，本阶段未实施历史档案自动处理。

## B-3.2 历史核验

现有正式验收证据永久保留。命令和私有目录见[工作区规范](workspace-management.md)。发布时必须先完成双份归档及完整验证，再进入候选审批。普通 E2E 启动不触发任何历史核验。

- quick 适合开发。比对批准基线与 HEAD 中的历史前缀、阶段及提交、独立文件身份、归档长度与整包 SHA-256，检查索引、成员清单和资源上限。B-3.2 起追加的归档即使在 quick 下也逐成员核验。由于仍需读取两份 ZIP，快速模式也有磁盘开销。
- full 在此基础上逐成员流式核验两份 CRC 和 SHA-256。restore 再为每份抽取一个成员，独立生成文件名并复算哈希，核对 U01 的迁移对象及 Git 文本。两者都不以历史 source 路径作为提取目标。verification.json 给出每条身份和错误，catalog.json 是私有成员清单。review 是 Git 历史中归档首次登记提交，不代表补签人工批准。首版、修订、部署分别查验。
- 支持裸数组、files 包装和历史 workspace、approvedCommit、applicationCommit、snapshotCommit 等字段。历史成员数不含 index.json。每份普通归档上限为 2 GiB，中央目录与索引各 32 MiB，至多 20,000 项，单项 512 MiB，展开合计 2 GiB，超过 1 MiB 的成员限制压缩比。超限需人工评估，禁止绕开检查。Phase 0 的 RunMaterials 单独按已验证的 41 个对象读取。
- 失败时查看 CLI 退出码和本轮私有 error.json 或 verification.json。先保护两份原件、映射及 Git 历史，分别复查另一副本和批准记录。缺少磁盘、路径权限、对应提交或快照身份时先补齐调查。工具不覆盖、重建或移除历史材料。新增记录须保持旧数组前缀和原索引，归档入库前另做双份独立完整解压比对。

## 查找和恢复

[清单](acceptance/evidence-manifest.json) 中的 archiveLocation 分别相对于 locationBase 和 backupBase。先在 Windows 展开环境变量，再拼接相对路径。两份均在本机不同目录，尚无跨盘容灾。路径与 Git、安装目录、业务数据库分离。校验 ZIP 的 SHA-256 后在短路径临时目录解压，不要覆盖工作树。

按 ZIP 内 `index.json` 的 source（归档时的来源路径）查 member（实际条目），逐项比对 bytes 与 sha256。验收页标出的归档路径以 `docs/acceptance/` 为前缀。原文件数不含索引。tested 和 release 以实际被测提交分组，跨版本对照按程序来源区分。workspace 只代表当时的 HEAD，含未提交操作，不能当作干净构建。context 记录跨版本摘要和备份检查，checklist 为人工清单。包名后缀可能对应构建或归档快照。以清单中的完整提交和角色为准。

M4 轨迹复算在解压后的 `M4/tested/de04da8353e880b64dbd19afc39f839e40818162/` 下执行 `python docs/acceptance/M4/de04da8/recount.py`，时区为 America/Los_Angeles。M3 包仅含 M4 分支补录的正式部署证据，已批准的历史材料保持原位。

## 每轮归档和移除门槛

1. 按阶段及完整 SHA 分组，工作区运行另标基准和差异。新建不可覆盖的 ZIP 和逐文件索引，记录路径、字节数与 SHA-256。清单追加档名、位置、日期、文件数、大小、摘要、完整性结果及 ZIP SHA-256，保留旧条目。
2. 校验 CRC，独立解压，逐个比较原始文件与解压文件的 SHA-256 及文件集合。验证备份哈希与可读性，优先采用独立介质。任何缺失、重复、损坏或身份不明都暂停移除。
3. 先更新链接并检查清单可定位每份原件。仅在有授权、两个副本核实、源文件未变时按明确路径移除冗余产物。检查 staged diff、忽略规则、原有测试、锁文件及历史标签。禁止改写历史、强推、删除唯一副本。普通删除只缩小当前检出内容，历史对象仍在。

## 版本号阶段

M5 后使用 docs/acceptance/vX.Y.Z.md、docs/acceptance/vX.Y.Z/key/ 和 docs/reports/vX.Y.Z.md。保留旧阶段路径。归档区分源码、打包、开发工作区和失败复现，按被测提交记录。人工未测项单列。

## U01 历史路径映射

v0.1.5 首版和 U01 分开保留。U01 包名后缀对应 applicationCommit，snapshotCommit 对应批准快照。44 个原始成员另加 index.json。41 个运行材料按 source 查私有历史测试归档索引，再按 SHA-256 读取对应对象。其余 3 个脚本将历史开发目录前缀去掉，在批准快照的 `tests/e2e/` 查找 mixed-groups.spec.ts、task-groups.spec.ts、shared-list.spec.ts。核对源码文本时可统一换行，归档成员的字节和哈希始终按原文核验。无需重建旧工作树。

工作区保留期限及清理前提见[工作区管理规范](workspace-management.md)。

## B-3.2-R1 历史连续性

固定锚点为 `01c602d4fc5744528e10be56f74e390bbfb19090`。核验完整 Git 历史，逐条比较锚点之后所有可达提交与每个父提交，包括合并的侧支。已登记数组必须保持为有序前缀。并行追加前先串行协调，无法同时保持各父版本前缀时停止候选判断并人工复核。缺失历史、浅克隆、重复归档或中途丢失后恢复均无法通过。保留原历史，禁止改动锚点或重写记录。

工作树可以在 HEAD 之后追加多条新记录。先核验双份原件及全部成员，检查 continuity.pending，再提交并复核 pending 为零。发生异常保留 error.json 和原件。
