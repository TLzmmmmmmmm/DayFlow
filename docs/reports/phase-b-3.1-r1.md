# Phase B-3.1-R1 · 启动前证据与整轮一致性

首次 Independent Review 为 CONDITIONAL PASS。本轮限 B31-R01、B31-R02。开发分支 codex/v0.1.7-engineering，审查基线 bbc9965818b1b021e0dfcc1d8accf81e05750039，本地与远端一致。被测源码 93fa084218781dde9c09d1df78f5768a2ac84c10。版本 0.1.6、Schema 5。

## 两项负对照

先新增测试，在未修改的基线运行器上执行。下列轮次按私有 runs 日志名定位，命令行中含竖线的筛选直接用 Node 传参。失败样本只使用隔离合成数据。

1. red-early 使用两个 Worker，两次重复，失败后重试一次。beforeEach 准备、fixture 初始化、测试主体在注册 Electron 前主动失败。12 次尝试无 launch。每次输出真实 Playwright Trace、错误上下文、合成输入、合成 1 像素 PNG 与对应的附件副本。该 PNG 专门验证截图归属，未声称采集到 Electron 窗口。共 36 个 Reporter 文件附件。基线仅索引到每次的两条登记，误报 Trace 和截图缺失。red01 的文件集合断言按预期失败。按原始文件复算，旧统计 27 个 / 64,717 B，应为 87 个 / 171,234 B，漏计 60 个 / 106,517 B。
2. red02 用内存合成原始记录，整轮 failed、退出 1、全部已登记尝试 passed，无全局错误。基线返回 interrupted=False 且无保护原因。另一个负对照在整轮 passed、退出 1 时同样未拦截。三个测试方法中两个失败，原始断言与日志保留。

## 修复

### B31-R01 · P2

- tests/managed.ts 在受管模式启用自动 fixture，依据 TestInfo.outputDir 和测试 ID、重试序号、重复序号、Worker 与运行 ID 登记输出。所有既有 E2E 用例改用同一测试入口。db-review 额外在 beforeAll 编译前登记。原用例断言、交互流程、Worker 数及重试策略不变。
- 仅在受管根内遍历，沿用不跟随重解析点的句柄检查，拒绝硬链接。附件字符串只与已核验清单中的本次输出做精确匹配，不用它构造访问请求。拒绝跨尝试、路径穿越、同前缀伪根、相对路径、UNC、备用流或共享目录。内联附件按实际内容保存在私有记录内。
- 按目录的完整路径组件关联未显式附加的输入与原始图像，按确切文件名加入 ledger 记录和启动日志。受保护尝试文件和公共日志取并集计数。无法证实归属时保存原件，记录 associationIssues、unassignedFiles 或运行级 issues，整轮进入 review。整轮保护时统计整个封存载荷。索引和后处理回执本身不计入封存前载荷。
- green-early 首次复测同参数、同预期失败。first01 和 dev-counts 独立核对每次文件集合、输入身份、附件、缺失原因、保护数与字节，均为 99 个 / 180,557 B。比基线应有数量多 12 个，来自新增的逐尝试输出登记。

### B31-R02 · P2

- Reporter 记录计划用例与结束时所有尝试的身份。逐次匹配 begin/end、Worker、身份摘要和结果，再按 Test ID 与重复序号分组检查重试序号连续性。使用每组最终实际状态与预期状态核对整轮结果，并比对 Playwright 子进程退出码。预期失败、意外通过、首败后通过和多次失败后通过分别判断。报告中的 passed / failed 为实际尝试状态计数，Playwright 汇总按最终期望结果计数。
- 缺少 Reporter、清单不全、Worker 崩溃、全局错误、退出码矛盾或整轮失败无可解释的最终失败时，监督进程在规划前停止并记录原因，清理入口另行检查。保持原始测试退出状态。合法失败只保护相关现场，独立的成功 Profile 仍可按原规则处理。
- first02 的三个结果测试方法通过。first-mixed 包含普通通过、明确失败和声明预期失败三项，退出 1。只删除独立成功目录内的四个空索引，两项失败材料均保留。expanded 增加路径隔离及清理入口拦截，五个方法通过。
- 开发首次类型检查发现 Reporter.onBegin 参数签名缺少 FullConfig，按本仓库 Playwright 类型修正后 first-typecheck、first-lint 均通过。

## 复验入口

~~~powershell
node tools/workspace.mts selftest
node tools/workspace.mts probe -g early --workers=2 --repeat-each=2 --retries=1
python -B tools/workspace/review_checks.py <RunID>
node tools/workspace.mts probe -g "pass|always|declared"
node tools/workspace.mts probe -g "flaky|twice" --retries=2
npm run test:e2e
~~~

将 RunID 替换为紧邻的 early 轮 ID，使用与运行器一致的 Windows Python。early 和含 always 的轮次故意返回 1。普通回归与故障注入分开运行。

## 冻结验证与原始失败

- TypeScript、ESLint、Build 均成功。Vitest 17 个文件共 69/69。Windows 安全及 R1 专项共 21 个方法，20 通过、1 跳过。真实符号链接因当前账户权限无法创建，未调整权限。真实 Junction、硬链接、独占锁、活动 Electron、重解析标志、共享目录、内容变化与中断保护等沿用既有检查。
- full 完整源码 E2E 首轮 **282/283**，退出 1。没有自动重试。唯一失败为 b21-geometry.spec.ts 第 56 项 B09 minute offsets 0 zoom 3。在模拟 DPI 1.5 下，09:07–10:23 事件等待预览 09:22–10:38 时定位器 5 秒内未找到镜像。手势记录中已经出现正确预览，随后在 pointerup 前有 10 条 buttons=0 的 pointermove 及对应 mousemove，预览消失。信号来源和因果关系未确定，保留 B12 风险。未更改拖动逻辑和原始断言。
- 该失败尝试在 full 的 index.json 中可按 ID 前缀 1e7e5184a6b4 定位。关联 49 个文件，包含截图、错误上下文、Trace、gestures.jsonl、测试数据库及 4 个 Code Cache 索引，只有视频标注未请求。清理清单与该组交集为空。整轮 12 个受保护尝试，去重后保护 286 个文件、11,213,898 B，原始登记独立重算一致。成功 Profile 合计删除 1,072 个空索引、38,592 逻辑字节，跳过 16 组，后处理完成没有把测试失败改判为通过。独立核对 274 个 Schema 5 合成数据库的 integrity_check 与 foreign_key_check 均正常。
- 解包版使用独立目录构建，未签名、未安装。DayFlow.exe 与 app.asar 的 SHA-256 均与 B-3.1 相同。筛选为 `a05.spec rollover.spec cold.spec b1.spec b1-r1.spec persistence.spec mixed-groups.spec native-db.spec store.spec refresh-review.spec range-race.spec b21-geometry.spec b21-series.spec drag-r2.spec instance.spec resize-guard.spec`。其中 store 沿用直接 DB 测试入口。
- package 首轮 **148/148**，退出 0。93 个受保护文件共 3,593,732 B，删除 576 个空索引、20,736 逻辑字节，5 组跳过。148 个 Schema 5 合成库均通过完整性与外键检查。B09 同一用例通过。
- b09 在源码环境按原断言独立复测，筛选 B09 minute offsets 0 zoom 3，--repeat-each=3，**3/3**。未改原始全套结果，未认定历史风险已解决。

### 冻结专项

每行单独分配新运行目录。早期失败和故意失败按测试设计核对，未计入全套通过数。下表保护统计为文件数和逻辑字节，最后一列为实际删除的空索引文件数。所有轮次删除目录数均为零。

| 日志 | 实际结果 | 保护文件 / B | 删除文件 |
|---|---|---:|---:|
| parallel | 三 Worker 同名重复 6/6，预置目录跳过 | 0 / 0 | 12 |
| early | 12 次启动前失败，6 次重试，36 个附件，文件集合及缺失判断通过 | 99 / 180,529 | 0 |
| mixed | 独立通过、明确失败、预期失败各一，退出 1 | 57 / 1,243,789 | 4 |
| expected | 通过与声明预期失败各一，整轮退出 0 | 7 / 8,271 | 4 |
| combined | 三次启动前失败与一次独立成功，退出 1 | 27 / 46,485 | 4 |
| retry | 两项分别第 2、3 次通过，全部三次失败材料保留 | 153 / 3,667,690 | 8 |
| failure | 六次预期故障，含 Worker 崩溃、超时、异常退出、启动和 teardown 失败，整轮 review | 254 / 3,084,657 | 0 |
| contradiction | 实际运行通过，在校验读取时模拟整轮 failed，报告退出矛盾及缺少最终意外失败，review | 51 / 307,865 | 0 |
| missing | 校验读取时模拟计划有未登记用例，报告清单不匹配，review | 51 / 307,868 | 0 |

contradiction 和 missing 仅在隔离实验中替换内存中的读取结果，原始 Reporter 文件和测试退出码 0 均保留。监测清理函数未被调用。独立逻辑测试另覆盖 suite failed 且子进程退出 1、所有用例通过的情形，排除了单靠退出码识别的可能。

faults 另建五次合成通过运行。清理开始后模拟监督进程中断，退出 71。封存失败、核验失败、跨进程独占锁、拒绝设置删除标记四轮保留测试退出 0 并分别报错。五轮均零删除，每次只读盘点前后 51 个载荷文件一致。

### 独立复算与边界

对 full、package、b09 与表中九轮共 12 轮，按原始登记重算尝试键、Worker、输出文件集合、附件、共享日志去重及保护数量与字节。核对清理后清单与原始 SHA-256，实际差集等于授权删除清单，未与保护集合相交。共核对 447 个 dayflow-v2.sqlite，Schema 5，完整性 ok，外键零行。未使用个人库。

缓存内容、路径和白名单检查不变，cache.py 只增加运行一致性条件。未改应用源码、业务行为、设置、版本、数据库结构和任何原测试断言。未修改正式安装、既有 Preview、历史证据和备份。未合并 main 或创建标签。整体空间增长分析已列为 B-3.2 调查事项，未启动该阶段。

## 私有归档与交付

[Evidence Manifest](../acceptance/evidence-manifest.json) 追加 DayFlow-B31R1-93fa084.zip。20 个受管运行，5,629 个证据文件及 index.json，原始文件 89,909,901 B，ZIP 69,620,458 B。SHA-256 为 397756a2c73f128a11a24149efe6f5b7455603629d4ab96840caa293388cff17。双份 CRC、独立解压、文件集合及逐文件哈希核验通过。两份在同一磁盘，仍有整盘故障风险。数据库与 Profile 保持在隔离现场。原始材料未上传 GitHub。等待 Independent Re-review。
