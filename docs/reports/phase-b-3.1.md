# Phase B-3.1 · 自动化测试工作区

## 开发前只读调查

批准基线 072c15c569f154dba41156263eb349d9d4118004，ac9fa9a 单独登记上阶段批准。历史 Resize 间歇性失败仍属已知风险。调查对象包括 Playwright 配置、E2E 和 DB 入口、工作区及证据规范、Backlog、Manifest 和上一阶段合成测试目录的文件元数据与空索引格式。未读取个人库。

1. 原 Playwright 默认单 Worker，超时 30 秒，list 报告。历史正式轮通过 --output 放在仓库外，以轮次、用例、Profile 分层。尝试目录还存有 JSON、JSONL、PNG、Trace ZIP 和错误上下文。重复使用同一输出根可能被 Playwright 清空。
2. window.ts 传入 --user-data-dir，并核对 userData 和 sessionData。源码加载 out/main，解包版用 DAYFLOW_TEST_EXE。大多数测试在 finally 关闭 Electron，重启会复用 Profile。instance 还启动重复进程和模拟异常退出。db-review 和 store 直接启动 Electron 脚本，原编译目录共享。legacy 预放 V1 文件，不能假定目录初始为空。
3. 旧版已有 --disable-gpu-shader-disk-cache。对上一阶段 full 中 274 个合成 Profile 只读统计，JS 和 Wasm 共 548 对 Chromium simple cache 空索引。每对 index 24 字节、index-dir/the-real-index 48 字节，具有特定头、版本、空条目计数与 CRC。重新启动可再生性需在新建隔离样本中再验证。Cache 下可能仅有空目录，GPUPersistentCache 实见 cache.db、cache.db-wal、cache.journal，即使零字节也必须保留。
4. 日志、输入、SQLite 伴随文件、窗口和命中轨迹、图形状态、会话、页面缓存可能参与复现。既有截图与 Trace 由用例选择，关闭后才发生的 teardown 失败不能保证有截图。Playwright 的 Electron 轨迹不保证有完整 DOM。
5. 默认无重试。并行、重跑、跨进程共享以及异常退出时，文件夹名、PID 或最后一次结果都不能证明归属或结束。工作进程失联、数据库未关闭和提前删除缓存会破坏证据。
6. 手工登记分散，难以同时核对首次失败、共享依赖、进程树、文件变化和重复执行。旧 Evidence Manifest 的双份归档和历史目录均保持原位。
7. 选择在独立运行器等待整个 Playwright 进程树退出后，先完成全部尝试的证据索引与校验，再决定清理。测试中、单次 teardown 或单个 Worker 退出时不清理。异常中断只读报告。

范围限 B02、B01 和 Q7。Q4–Q6 只记录批准决策，未执行历史清理。

## 实施顺序与授权

B02 提交 07cfe16fced7791b1ce56019d875648d4de3d774。B01 与冻结回归源码提交 6e199c43eade21a7e5646eb99703dc32d14cc47a。独立审批记录先于两者。应用、版本 0.1.6、Schema 5 和依赖版本保持原样。未改既有断言。开发命令见[工作区规范](../workspace-management.md)，私有文件定位见[证据规范](../evidence-management.md)。

- Q1 仅允许删除成功尝试中已核验的可再生缓存。Q2 允许排除故障关联后处理，本实现保守保留全部失败 Profile。Q3 中断只读盘点并等待单独批准。Q7 只增加开发工具。
- Q4 长期保留最近两版正式安装器。Q5 永久保留既有正式验收证据并自动核验。Q6 自动生成重复构建、历史安装器与 Preview 候选清单，发布时统一审批。这三项留待 B-3.2，本阶段未执行。
- 受管入口生成随机 UUID，运行目录只新建一次。监督进程先把等待中的启动器加入 Windows Job，再放行 Playwright。未请求 kill-on-close。只有工作进程退出且该 Job 内活动进程归零才进入后处理。自建数据库测试的编译目录按运行和 Worker 隔离，保留在忽略的 test-results/store 树以使用仓库依赖。
- Playwright Reporter 用运行 ID、Test ID、retry、repeatEachIndex 的 JSON 数组计算 SHA-256，按事件 UUID 分文件，串联 Worker、并行序号、源码位置、结果与复现参数。每次 Electron 启动另有 UUID，实际 userData 与 sessionData 经既有断言核对，记录卷号、文件 ID、创建时间、PID 和退出状态。诊断尽量记录屏幕缩放、窗口、页面尺寸、控制台和错误。仅有可用材料才列为已采集，未请求视频。测试输入见对应提交的用例及 fixture。
- 每次保存完整清理前文件清单和 SHA-256，核对失败材料、共享依赖、完成状态及进程。重试保留每次结果。异常退出、无登记、路径不符、预置 Profile、直接 DB 启动等跳过。Worker 崩溃、缺少结束记录等情况整轮保护。已生成的索引仍可定位失败，未封存时查原始 ledger、日志与输出目录。任何旧记录均无执行权限。
- 核对 Code Cache 精确目录结构、空 electron-preload 和两组 v9 二进制空索引，含固定头、长度、空条目字段及 CRC。其他布局、GPU、Dawn、Shader、网络和持久缓存均不放行。拒绝 UNC、相对越界、别名、嵌套、重解析点、硬链接、额外数据流和未知文件。逐层打开不跟随重解析点的目录句柄并禁止删除共享。预检后再次比对封存内容。每组同时独占打开四个文件，复核卷、身份、时间、内容、链接数与目录清单，再按句柄设置删除标记，不删除任何目录。
- 逐组写入并刷新 begin 和 done 日志。失败停止，清理状态和 Playwright 退出码单独保留。完成后按实际授权差集复算全清单，回执覆盖索引、封印、计划、执行日志和报告。崩溃可能发生于标记或落盘之间，不能将四文件操作当作原子事务。中断时以现场清单为准，禁止自动补删。
- 安全假设为可信本地仓库、依赖、解释器、用户配置和隔离根。无法证明任意外部程序是否曾读取共享文件，Job 只计自身进程树。独占失败、路径或清单异常均保留。收据检测意外损坏，不提供对恶意本地管理员的防篡改保证。

## 开发轮与负对照

下列日志名对应私有归档 runs 下的同名文件，现场以日志中 Run ID 关联 managed 目录。专项不计入全套。

| 轮次 | 实际结果与处理 |
|---|---|
| build-base、retention | 基线构建成功。跨启动持久化 1/1，首次哈希误将访问时间变化判为修改。保留 review，零删除。随后仅比较稳定身份、创建和写入时间、长度及内容哈希 |
| retry、retry2 | npm 转发含管道符的筛选表达式失败，未获得用例结果。改用 Node 直接传参，两项重试成功，共 3 次失败和 2 次通过 |
| failure | 六种预期失败均出现，包含 teardown、超时、异常退出、启动失败、Worker 崩溃和模拟图形问题。整轮保留 |
| db、db2、db3 | 首次发现阶段 Worker 编号未设置，未执行。隔离编译到仓库外导致 Electron 找不到 better-sqlite3，7/10。改为仓库忽略区分运行与 Worker 编译，双 Worker 10/10 |
| regen | 双 Worker 两轮重复共 4/4，空目录骨架启动后重建两对 24 与 48 字节索引 |
| negative | 独立差集断言故意收到缺失 protected.db 的合成清单，按预期非零退出并报告 protected loss。未实际删除受保护文件 |
| first、dry、again | 单次成功 1/1，删除 4 个索引。跨启动 dry-run 1/1，候选 4，删除 0。新运行 1/1，删除 4。对结束 ID 两次 clean 均验证成功且零删除 |
| parallel | 三 Worker、同名重复三轮 6/6。3 个预置 Profile 跳过，其余共清理 12 个索引 |
| flaky | 两项分别第 2、3 次通过。首次及连续失败共 3 次，150 个保护文件、3,692,130 字节。仅通过的两个独立 Profile 清理 8 个索引 |
| fail | 六种预期失败，Worker 异常退出导致整轮 review，零删除。独立 oracle 复核该轮及 flaky 共 9 次失败的错误和材料，图形故障另核截图、输入、Trace、SQLite、日志和缓存 |
| safety | 15 项中 13 通过、1 错误、1 跳过。同前缀伪路径触发磁盘查询早于授权校验，已提前校验根目录和 ID |
| safety2、safety3 | 两轮各 16 项，15 通过、1 跳过。真实 Junction、硬链接、备用流、文件锁、活动 Electron、内容和目录替换、移走文件、未知与数据库文件、共享和未登记目录、损坏记录、模拟权限错误和归档失败、中断与差集负对照。系统拒绝创建真实符号链接，未调整权限。另验证了模拟重解析属性拒绝，无法替代真实符号链接实测 |

首批 dry、first、parallel、flaky、fail、again 六轮共 19 个 dayflow-v2.sqlite，Schema 5、完整性 ok、外键零行。按清理前后清单独立核对，受保护内容未变化。未对私人库或旧环境执行测试。

## 冻结回归

Windows x64，Electron 45.7.0，Playwright 1.66.0。TypeScript、ESLint、构建成功。Vitest 17 个文件、69/69。源码与解包回归顺序运行，默认单 Worker，无 Playwright 重试。解包命令 electron-builder --win --dir --x64 --publish never，另指定独立输出目录。DayFlow.exe SHA-256 为 d00e5092925e64f8e18c5c62c15e5b80f6f7589d10a5cb234eb7b1b9e096a452，app.asar 为 8dc46e68758c2158e0f1e5b54a244de9c2ffa755f7ad7e7cbcefb1eb118c072b。未签名或安装。

完整源码 full 首轮 **283/283**。其中 A05 25、既有 rollover 8、B1 12、B1-R1 16、instance 2、B21 几何 16、系列 17、drag-r2 14。覆盖重启、顺序、数据库和历史交互专项。历史 Resize 间歇性问题没有被标为已解决。274 个 dayflow-v2.sqlite 均为 Schema 5，独立 integrity_check 均为 ok，foreign_key_check 零行。清理前后的哈希差集等于授权删除清单。跳过直接数据库入口 10 个、布局不匹配 3 个、模拟异常退出 1 个、已有目录 1 个。直接 DB 入口没有 ElectronApplication 回调，报告中的 opened、exit 或 PID 缺失提示表示未获得完整清理凭据，实际测试结果另看用例状态。

Windows 解包 package 首轮 **148/148**。筛选参数为 `a05.spec rollover.spec cold.spec b1.spec b1-r1.spec persistence.spec mixed-groups.spec native-db.spec store.spec refresh-review.spec range-race.spec b21-geometry.spec b21-series.spec drag-r2.spec instance.spec resize-guard.spec`。其中 store 直接调用开发 Electron DB 脚本，其余按既有窗口入口使用独立解包版。跳过 1 个 DB 入口、1 个异常退出和 3 个额外缓存布局。另查 148 个 dayflow-v2.sqlite，Schema 5、完整性 ok、外键零行，文件差集与授权清单一致。

冻结后补测如下。

- reopen 对已清理的 again 现场做隔离副本重启。首次严格目录断言失败，原结果保留。forensic 对副本只读验证，4 个目标均重建，头、零条目及 CRC 正确。SQLite 跨启动值仍为 42，完整性 ok，外键零行，原现场哈希未变。副本中 electron-preload 多出 2,260 字节的 .cache 文件，故不符合再次清理条件，未放宽布局断言。
- faults 使用五个全新 Electron 合成通过用例。清理写入 begin 后监督进程自行异常退出 71，保留不完整日志。另四轮注入封存失败、核验失败、另一进程独占文件、拒绝设置删除标记，各轮应用测试退出 0，后处理独立报错为 review。五轮均零删除，每轮只读盘点前后 50 个被索引文件一致。未强制终止其他进程。未实际关机。
- final-parallel 双 Worker 重名重复 4/4。final-retry 两项均最终通过，3 次失败尝试全部保留。final-fail 六次预期失败，退出 1，整轮保留。frozen-oracle 对 9 个失败逐项复核。三轮新增 14 个数据库通过同样检查。连同首批 19、源码 274、解包 148，共 455 个受管合成库通过独立检查，另有上述副本。无非预期数据库删除，未发现越界写入。

## 空间与耗时实测

只统计 Code Cache 的逻辑文件长度，未将含数据库的其他缓存计入收益。保护字节为索引中受保护尝试关联文件及共用日志等去重后的大小，并非全部保留文件。删除目录均为 0。秒数取监督进程内部计时，测试时间包括启动及等待退出。清理含规划和前后核验，总耗时另含首次证据索引与封存，不含先前扫描和外部归档。

| 轮次 | 清理前 → 后 B | 逻辑删除 B | 保护 B | 卷可用变化 B | 测试 / 清理 / 总秒 |
|---|---:|---:|---:|---:|---:|
| dry | 144 → 144 | 0 | 0 | -4,096 | 3.002 / 0.043 / 3.091 |
| again | 144 → 0 | 144 | 0 | -4,096 | 3.099 / 0.050 / 3.196 |
| full | 46,236 → 7,500 | 38,736 | 10,179,619 | -1,097,728 | 651.458 / 10.173 / 671.370 |
| package | 27,540 → 6,804 | 20,736 | 3,593,248 | -1,544,192 | 340.362 / 5.481 / 350.921 |
| final-parallel | 576 → 288 | 288 | 0 | -110,592 | 3.335 / 0.156 / 3.648 |
| final-retry | 720 → 432 | 288 | 3,692,144 | +3,809,280 | 7.760 / 0.191 / 8.148 |
| final-fail | 720 → 720 | 0 | 3,108,558 | 未进入清理 | 9.140 / 未执行 / 9.331 |

源码和解包清理各占总时间约 1.5% 和 1.6%。两轮逻辑删除 59,472 B，未观察到卷净释放。卷可用空间同时受日志、元数据和其他活动影响，不将正负变化归因于删除。只累计 full、package 和后三个 final 轮次，核验后的索引载荷由 148,934,180 B 增至 210,205,348 B，再增至 218,843,245 B，尚未计入索引本身及双份归档。样本的缓存收益很小，保留现场仍会持续占用空间。未扩大清理范围。

## 私有证据

[Manifest](../acceptance/evidence-manifest.json) 新增 DayFlow-B31-6e199c4.zip。23 个受管运行按 ID 定位，另含开发日志、Windows 边界结果、故障注入和审计脚本。共 5,229 个文件及 index.json，原始材料 95,138,805 B，ZIP 75,053,274 B。SHA-256 为 6bcf98856b6ada38f0d91beb58416bf44170479582badcf83b3f69c24bcafd23。两份分别通过 CRC、独立解压、文件集合和逐成员哈希核验。两份在同一磁盘，仍有整盘故障风险。Profile 和数据库仅保留在隔离现场，未进入 ZIP 或 Git。开发阶段日志中的 HEAD 可能尚未包含当时工作树变更，冻结回归以 6e199c4 为准。

## 交付状态

历史 Preview、安装器、部署备份和验收证据原样保留。未操作正式环境及个人库，未创建新 Preview、合并 main、创建 Tag 或启动 B-3.2。首次 Independent Review 为 CONDITIONAL PASS。两项 P2 修复及冻结验证见 [B-3.1-R1](phase-b-3.1-r1.md)。
