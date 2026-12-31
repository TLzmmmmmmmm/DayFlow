# DayFlow · v0.1.6

Windows 本地日计划工具。**v0.1.6 已获批准并部署**。从桌面或开始菜单的 DayFlow 打开。开发分支的 Clear History 仅在独立的 DayFlow v0.1.7 Preview 中验收，使用合成数据。

勾选后，任务自动排到未完成任务下方。取消勾选后按当前手动顺序归位。只能在同组拖动排序，不能跨组拖动。顺延箭头位于 Repeat 左侧，删除按钮在最右侧。

[操作与验收样例](docs/acceptance/v0.1.6.md) · [实现报告](docs/reports/v0.1.6.md) · [证据索引](docs/acceptance/evidence-manifest.json)

[R2 导入与复制样例](docs/acceptance/v0.1.4-R2.md) · R3 仅调整弹窗标题和放弃草稿确认框。默认选择 Keep editing。

## Clear History（开发预览）

打开桌面 **DayFlow v0.1.7 Preview**，核对标题为开发预览。点击 Manage Series 上方的 Clear History，选择 Before 日期。默认今天，不能选未来。核对数量后点击 Delete History，最后点击 Delete 永久删除。Cancel 或 Esc 取消，不提供撤销、回收站或自动备份。

删除截止日零点前或恰好在零点结束的事件，以及当前计划日早于截止日的任务，不区分完成状态。跨过零点的事件完整保留。已顺延至当天或之后的任务保留。重复安排的已清除部分不会因延长截止日期而恢复。之后仍可新增过去的记录。

开发版使用 Schema 6，正式 v0.1.6 使用 Schema 5。不要将开发版指向正式用户目录。旧版无法打开升级后的数据库，回退必须恢复升级前一致备份。见[人工验收清单](docs/acceptance/clear-history.md)和[实施报告](docs/reports/phase-b-4.3.md)。

## Manage Series

左下角的 Manage Series 分组列出仍有效的重复事件和任务。管理列表按今天显示规则，搜索也能找到未来名称。删除前请核对类型、时段或首次计划日及同名标识。Schema 4 升级前已脱离系列且没有来源记录的普通事件，删除系列后仍会独立保留。时间轴空白处单击默认创建 60 分钟事件，可跨午夜。右栏新增仍为 30 分钟。

## 编辑系列与重复任务

事件和任务启用重复后，可在 Repeat ends 输入 YYYY-MM-DD 或用日历按钮选日，留空表示永久重复。截止日包括当天，跨日事件保留完整时长。已有常规实例点 End date 单独调整，先保存或放弃其他编辑。在 Manage Series 点击系列主体可以修改截止日。符合条件的系列可延长或清空截止日，原规则将重新生效。

点击垃圾桶并确认会永久终止该系列。今天、过去和所有已完成实例保留。明天起未完成的实例及能确认归属的未完成单次修改会取消。跨日事件按实际开始日判断。此操作无法撤销。

事件可多选 Mo–Su，Only once 清空星期。将普通事件转为重复时，若所选星期不含原开始日，原事件仍保留。截止日不能早于首次匹配的开始日期。[历史 R7 样例](docs/acceptance/v0.1.4-R7.md)记录了边界用例。Stop repeating 需确认，保留历史、已完成项和独立例外。

打开常规重复事件，默认只改本次。选择 This and following events 后可以调整标题、备注、钟点、时长和星期。后续范围按原开始日确定，跨日片段也遵循这个日期。拖动和调整边缘仍只改本次。

在 Schedule 或 Tasks 的任务添加框点循环图标，选星期或 Every day，Apply 后按 Enter。未启用重复时 Enter 仍创建普通任务。在今天或未来日期悬停或聚焦普通任务时点 Repeat 可转为系列，所选星期须包含该任务的计划日。仅重复任务行显示高亮循环标志。点重复任务名称或图标打开编辑器。只有普通未完成任务自动顺延。手动混排只对当前日期生效。

事件和任务只有从今天起、处于有效范围内的常规实例才提供后续编辑。实际改动后选择 This and following 并保存，如果有更晚生效的规则，默认聚焦 Until next change。该选项保留下一规则及其后的变更。All following 只替换当前有效的后续规则，保留停止日期与隐藏段。取消后草稿仍在。保全实例只能单次编辑，即使已经取消完成。没有改动时保存直接关闭。

v0.1.6 首次启动会将 Schema 4 增量升级至 Schema 5。升级前请备份完整用户目录。不要用旧程序打开升级后的库。

## Quick Input

在 Schedule 离开输入框后按 Ctrl+K，直接粘贴覆盖预填日期。每个日期下写至少一条事件，按 Ctrl+Enter 或 Import。以下两条分别持续 2 和 55 小时。

```text
2027-01-05
23:00-01:00+1 Night train

2027-01-06
09:00-16:00+2 Field study
```

每批最多 100 条。只新增普通事件。无冲突时直接写入。遇到冲突，可先对任意独立冲突选择 Skip 或 Create anyway。依赖前项的行会标明行号。改选时按原顺序重算，保留仍有效的决定。已存在或已接受的同名同起止条目会自动去重。前项跳过时，下一条相同输入仍参与比较。导入保持查看日期。Back 可返回原文。

## Copy Planning Context（界面显示 Copy Context）

Schedule 和 Tasks 均可用。先选 AI Planning、Google Calendar 或 AI Analysis，再核对日期、数量和 Notes，最后点击 Copy。Planning 可单独保存或清空多行偏好，只有保存内容随规划文本复制。Google Calendar 仅含日程，勾选 Notes 后备注可能被外部服务写入描述。Analysis 使用当前目标快照。

Quick Input 内的 Import Schedule 只展开面板，Copy prompt 仅复制读取外部日历的英文指令和选择日期。DayFlow 不自动读取剪贴板，不联网调用外部服务。粘贴给其他工具前请核对内容及授权。外部日历读取和写入结果需自行核实。

## 安排一天

1. 在左侧月历选日期。Tasks → Week plan 按周一到周日列出计划。选择日期，在 Add a task 输入标题并按 Enter。中文选词结束再提交。可改名、勾选、拖动排序或删除。Open schedule 返回选中日期。
2. Schedule 右侧 To do list 与 Tasks 是同一份无时间清单。单击空白时段、拖出区间或点右栏 Schedule 的加号创建事件。填写标题与起止时间，按需写 Notes，点击 Save。时间轴与右栏显示同一个事件。待办、事件与目标步骤即使同名也相互独立。
3. 整体拖动按 15 分钟吸附，拖动上下边缘分别调整起止。其他事件不会自动顺延。双击任一视图编辑，悬停带备注的条目查看预览。短事件空间不足时用编辑器精确调时。用 − / + 缩放时间轴。Fit day 恢复约 08:00–22:00，滚动可看凌晨。遇时间冲突先核对最新显示再拖动。
4. Tasks → Goals 添加目标和步骤。每一步权重相等，空目标为 0%。勾选后两页同步。Delete goal 需确认并删除其步骤。应用无业务撤销或重做。输入框内 Ctrl+Z/Y 和 Delete 编辑文字。普通任务可直接删除，重复任务删除本次需确认。选中事件并离开输入框后 Delete 删除事件，Esc 关闭编辑框。
5. 每天固定 24 小时，换区不改变输入。事件可超过一天，跨日时间按查看日标记偏移，悬停可看完整日期。右栏勾选变绿，取消恢复原色。右栏三块独立滚动。点时间轴事件，可定位对应日程行。
6. 过去未完成的普通待办自动追加到当地今天。悬停或聚焦浅紫箭头查看原计划日。今天跨日跟随，浏览其他日期保留选择。等待 Saved 再关闭。

![v0.1.0 历史合成目标与进度](docs/acceptance/M5/key/goals.png)

## 数据保护与恢复

旧版保留库为 `%APPDATA%\DayFlow\dayflow.sqlite`。当前正式库位于同一目录的 dayflow-v2.sqlite。所有数据本地保存，没有应用层加密、云端同步或自动备份。Preview、正式版和测试数据各自独立。不要在两个版本中同时打开同一个目录。

1. 备份前关闭目标版本并确认进程退出。复制整个对应数据目录到私有的新目录，保留同名 -wal、-shm 等伴随文件。不要将数据库上传 Git 或附在公开反馈中。重要备份另存到独立介质。
2. 只用同版本程序在独立副本验证恢复，核对实际数据目录、日期、顺序、备注和进度。历史隔离包中名为 `DayFlow Preview.exe` 的程序固定使用 App 目录旁的 UserData。
3. 若无法启动，先核对目标目录、可用空间、写入权限和版本。不要删除或重建未知数据库。遇到保存失败，保留草稿，核对原记录再重试。遇到 Reload 提示先重新读取，避免重复提交。
4. 恢复前关闭所有相关进程，把现有目录另存，保留故障现场。仅将已验证副本整体恢复到对应版本目录，避免混用不同时间的数据库和 WAL。重开后复核。异常升级应停止使用并保留版本号、错误和两份副本，先在副本验证旧版本兼容性。

## 开发和验证

开发验证环境为 Windows x64、Node.js 26.13.1、npm 11.20.0。首次安装工具链需要网络。使用项目锁文件，开发服务器通过 `npm.cmd run dev` 启动。生产构建直接加载本地文件。首次准备环境时先运行 `npm.cmd ci`，它会重建依赖。源码 E2E 前确认未设置 DAYFLOW_TEST_EXE。

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run dist:win
$env:DAYFLOW_TEST_EXE = (Resolve-Path '.\release\win-unpacked\DayFlow.exe').Path
try {
  npm.cmd run test:e2e
} finally {
  Remove-Item Env:DAYFLOW_TEST_EXE
}
npm.cmd audit --omit=dev
npm.cmd audit
git diff --check
```

使用干净检出和隔离数据执行交付验证，按[证据规范](docs/evidence-management.md)归档输出。Electron 测试使用临时配置。独立仓储测试会启动 Electron 子进程。测试需要可交互桌面，避免同时使用鼠标。打包采用 electron-builder NSIS，使用 better-sqlite3 自带的 x64 模块。应用构建输出位于 `out`，Windows 打包产物位于 `release`。

### 本地依赖维护

- `npm run deps:audit` 默认离线。核对精确版本、锁文件来源和完整性字段、实际安装、重复版本、脚本和原生模块。校验字段格式不等于重新验证下载内容，交付前还要用隔离检出执行 npm ci。首次源码 E2E 前执行 `npm exec --offline -- install-electron` 准备运行时。该脚本本身可能访问 Electron 官方下载站点。
- `npm run deps:audit -- online` 显式运行全树与生产 npm audit、npm outdated --all 和直接依赖的 npm view。向公共 npm registry 查询包名、版本和依赖元数据，可能使用 npm 审计回退请求。不要在包含私有依赖的项目使用。不上传源码、用户数据库或日志。脚本不会安装、升级、修改锁文件或长期运行。
- `npm run deps:release` 在联网检查上增加 Windows 运行文件检查并要求人工复核 Electron 内置组件、官方公告、ASAR、原生加载及遗留风险。退出 0 为当前检查完成且无须处置，离线结果不代表安全通过。1 为 REVIEW，发布模式即使没有 npm 告警也须人工核对。2 为 BLOCKED 或 UNVERIFIED。先看 summary.json 中的具体原因，不能用生产审计结果单独放行。
- `npm run deps:test` 运行工具专项。每次审计在用户主目录 DayFlowDependencyAudits 下单独生成 inventory.json、私有原始报告和脱敏 summary.json。仅分享经复核的摘要。详见 [B-4.2-R1 报告](docs/reports/phase-b-4.2-r1.md)。
- 联网审计只在子进程中隔离 NODE_ENV 和 npm 范围变量。查看 full-scope.json、production-scope.json 及对应的 *-roots.json，确认全量包含开发依赖、生产排除开发依赖。工具以相同参数执行 npm ls 与 audit，按 info 阈值核对退出码与逐级告警数。范围或报告无法验证时按 UNVERIFIED 处理，先排查环境和原始输出。

已知限制包括未签名、极短事件和额外鼠标输入下的拖动风险（见[拖动调查](docs/reports/v0.1.6-R2.md)）、开发工具链安全警告和物理断网安装待验。不提供 AI Agent、原生日历连接、Insights 或专注统计。参见[历史 M5 实现报告](docs/reports/M5.md)、[规格](DayFlow_Development_Spec.md)和[计划](docs/superpowers/plans/2026-12-13-dayflow.md)。

[后续路线](futureDev.md) · [工作区管理](docs/workspace-management.md)
