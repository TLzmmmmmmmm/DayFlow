# DayFlow 工作区管理规范

本规范适用于开发、验收和发布。除下述 B-3.1 已批准的受管测试空索引外，仍按人工授权流程执行。详见 [Phase B 工程改进清单](phase-b-backlog.md)。

## Git 与开发环境

- 唯一长期仓库为 `C:\DayFlow`，保留一套日常依赖。用锁文件重建依赖。正式标签长期保留，不移动、不覆盖。
- 创建临时 worktree 时登记用途、责任人、基线、路径和结束条件。阶段结束用 `git worktree list` 对照登记，逐个检查暂存和未暂存差异、未跟踪及忽略文件、分支与分离 HEAD 的独有提交、其他脚本引用和运行进程。
- 对独有提交保留可验证的引用或恢复包，对作者文件和独有素材做私有快照并校验。确认无依赖、工作树干净且有移除授权后，在主仓库使用 `git worktree remove <path>`。遇到拒绝先查原因，不强制移除。复查主仓库状态、引用及工作树清单。

## Preview 生命周期

默认只保留当前验收需要的 Preview。每个修订版分配独立程序目录、UserData 和会话目录，验证快捷方式和直接启动均不会连接正式库。记录构建 SHA、样例定义和启动方式。新版本批准后先保存必要证据、独有脚本和人工输入。用途不明的数据按私人资料保护。确认进程已退出、归档可恢复且没有活动依赖后，按授权分别处理入口和运行目录。

## 自动化测试

1. 每次运行在专用测试根下分配唯一目录，记录运行标识、提交、用例、进程、输出位置与结果。源码、打包版和重试分开。先核对实际 userData 与 sessionData，禁止指向正式、浏览器或系统共享目录。
2. 成功后等所有相关进程退出，核对缓存身份和文件清单，再处理可重建缓存。失败或重试保留首个失败和后续结果、日志、Trace、截图、脱敏输入、环境与复现步骤。图形缓存损坏或特定状态参与复现时单独保全。默认不长期保存整个 Chromium Profile。
3. 中断后标记未完成，下一轮先只读盘点残留，确认进程、归属、数据库伴随文件及现场价值。无结果不得当作成功。路径越界、联接、未识别内容、锁占用或清单变化均跳过并记录。不得只按扩展名或目录名删除。

### B-3.1 受管测试命令

Windows 本地卷，使用仓库 Node、已安装的依赖和 64 位 CPython 3.13+。可设置 DAYFLOW_PYTHON 指向解释器。默认检查 MSYS2 UCRT64 Python，再回退到 PATH 的 python。先运行 npm run build。下列命令在仓库根运行。

~~~powershell
npm run test:e2e
npm run workspace -- dry-run native-db.spec
npm run workspace -- clean native-db.spec
npm run workspace -- scan
npm run workspace -- interrupted
npm run workspace -- verify <RunID>
npm run workspace -- clean <RunID>
npm run workspace -- selftest
node tools/workspace.mts probe -g "flaky|twice" --retries=2
~~~

- 将尖括号整体替换为实际 32 位小写十六进制 Run ID。test:e2e 等同 workspace run，接受用例筛选、--workers、--repeat-each 和 --retries。clean 加用例筛选会启动全新运行。dry-run 同样会执行新测试、写入新证据，删除数始终为零。不要重用旧 --output 参数。DAYFLOW_TEST_EXE 只能指向隔离解包版，源码测试时不设置。
- scan、interrupted 和 verify 可限定 Run ID，省略时读受管根。scan 列报告，interrupted 盘点需检查的目录，verify 重算证据及收据。clean 加已结束 Run ID 只复核，不重放旧计划。未知或未完成运行无清理入口。selftest 产生专用合成边界样本，原样留下供复核。probe 使用独立配置，包含故意失败用例。直接调用 playwright 不启用管理，不产生可清理授权。
- 运行目录为 %USERPROFILE%/DayFlowTestRuns/<RunID>，独立于仓库和 Evidence。私有输出包含绝对路径。命令末行 JSON 便于采集，report.json 提供完整跳过原因与删除明细。testExit 只反映 Playwright，state 为 review 时另行检查 errors、skips、index.json 和 cleanup.jsonl。freeDelta 为观察期间卷可用空间差值，logicalBytes 为文件长度合计。
- 清理时先核对本轮注册、实际 Profile、尝试结果、进程树、共享依赖和证据哈希。仅当前监督进程有一次授权。文件清单、目录身份、内容或锁异常时跳过或中止。只允许自动处理符合[报告](reports/phase-b-3.1.md)全部条件的 4 个空索引，不删目录、数据库及其伴随文件、图形缓存、未知文件、历史目录、安装环境、Preview、个人资料或归档。
- 中断后保留原路径，运行 interrupted 查看文件数量、逻辑字节、可疑数据库与证据、可查询的 PID 和异常。进程状态可能未知或 PID 已复用，盘点遇到不安全对象会提前停止，计数仅为已读部分。检查最后一对 begin/done、回执及清单，未封存的现场先人工核实。未经 Owner 另行批准不得清理，复测分配新 ID。

## B-3.2 只读命令

从仓库根在 Windows 本地 NTFS 卷运行。使用与 B-3.1 相同的 Node 和 Python 配置，本轮实测 Python 3.14。运行器独立于 Playwright。默认输出到 %USERPROFILE%/DayFlowAudits 下的新 UUID 目录，不将该输出根纳入被审计集合。禁用历史删除、移动、改名与自动修复。合成专项只写本次独立目录。

~~~powershell
npm run release:audit -- size
npm run release:audit -- size runs
npm run release:audit -- size repo archive primary mirror
npm run release:audit -- compare <旧快照ID> <新快照ID>
npm run release:audit -- quick
npm run release:audit -- full
npm run release:audit -- restore
npm run release:audit -- candidates
npm run release:audit -- test
~~~

- size 省略参数时盘点全体，参数为已登记别名，另有 installed、personal、preview、deploy115、deploy116、recovery、lab、updater、labUpdater。只在已知临时根直接列举符合项目命名规则的条目。不得传任意系统或私人目录。compare 使用终端打印的两个 size 或 candidates 目录名，尖括号整体替换。应使用相同范围与分类版本，结果为新减旧。
- 每轮控制台末行及 public.json 为摘要。sizes.json 提供分类、物理去重、目录、运行样本及估算。private.json.gz 保存完整文件身份、跳过原因、登记与受控重复项。只读目录记录通过卷号与 NTFS 文件 ID 去重，分配长度为系统报告值，目录、文件系统开销、额外流、压缩与同时写入均可能影响真实占用。扫描不冻结工作区。遇到重解析点、卷变化和访问错误时检查跳过项，不能把部分盘点当作完整授权。
- candidates 重新全量盘点和验证 Evidence，另写 candidates.json。四类按文件分配，按逻辑字节去重汇总。KEEP 保留，BLOCKED 禁止，REVIEW 待查，CANDIDATE 仅提交审批。执行授权恒为 false。文件内容重复仅核对登记安装器、已知开发解包构建与受控归档材料，禁止为全盘查重读取个人库。
- 当前仅三组已登记的生成目录可进行精确树比对。保留其中最新一份。新版本、不同文件清单、独有数据、链接、活动程序、恢复不足等均不能自动成为候选。正式发布时重新生成清单，逐项比对候选及保留副本的路径、文件 ID、大小、哈希、锁、进程、快捷方式与回放依赖。旧清单失效或仍有疑问就暂停并重新审批。没有删除子命令。
- 当前保留 v0.1.6 与 v0.1.5-U01 的正式安装器。仅在 v0.1.7 正式批准并完成部署验证后，更新身份登记和目标为 v0.1.7 与 v0.1.6。独立回退依赖及唯一资源继续保护，不按数量淘汰。生成报告本身也占空间，避免无必要重复全扫。

## 正式发布

- 冻结构建提交、批准快照及安装器完整 SHA-256，核对已验收原包。同名同版本也须区分修订。已批准长期保留最新及上一正式版本安装器，自动化留待 B-3.2。历史程序源码、标签、部署记录及必要恢复材料独立保留。
- 升级前正常退出应用，备份安装信息、程序、完整用户目录与数据库侧文件。校验文件集合及哈希。隔离恢复并核对 SQLite 完整性、外键和业务摘要。涉及迁移时预演升级和失败回退。无法验证时暂停部署。
- 发布后复核程序身份、快捷方式、重启和持久化。对照发布前清单统计逻辑空间与磁盘可用空间变化，排除父子路径、硬链接和重复引用。核实恢复能力后再提报旧产物清单。

## 证据及备份

遵循[证据管理规范](evidence-management.md)。源码与原始证据分离。每次归档保留两份 ZIP、成员索引与 Manifest 记录。逐份验证文件集合、CRC、整包及成员 SHA-256，在独立目录恢复抽查。失败记录不得用成功复跑替换。禁止上传私人数据库、凭据、敏感日志、私人绝对路径或内部审计清单。

| 对象 | 最低保护与恢复检查 |
|---|---|
| Git 源码 | 核对提交、标签和远端，独有本地历史另存并验证恢复包 |
| 正式数据库 | 完整私有备份，主库和同一快照的 WAL、SHM 一起恢复。禁止自动删除未知来源数据库 |
| 测试证据 | 从 Manifest 定位双份归档，按构建恢复样例和失败现场 |
| 部署恢复资料 | 保存版本、安装登记、文件摘要及恢复步骤。先保留故障现场，再配套恢复程序和数据 |

同盘双份仍会同时受到磁盘故障影响。建议把个人数据与不可重建资料另存到受控的独立介质，并定期试恢复。

## B-3.2-R1 候选核对

只使用最新一次成功的 `npm run release:audit -- candidates` 独立报告。要求 failed 和 warnings 均为零，双份证据、部署依据、空闲检查通过。按登记根与准确路径核验完整树，逐项比对目录和文件身份、元数据、SHA-256、唯一成员数、逻辑字节和分配估算。禁止从分类汇总、目录前缀或旧报告反推成员。KEEP、BLOCKED、数据库与伴随文件不得转为候选。

候选 ID 同时绑定保留副本。任一目录、文件、Git、依赖或运行状态发生变化，旧清单立即失效，须重新审计。核查快捷方式、回放脚本、占用和恢复路径后另请 Owner 审批。报告只反映采样时点，无执行入口。
