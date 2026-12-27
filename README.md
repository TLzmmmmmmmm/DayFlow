# DayFlow · v0.1.5 Preview

**独立预览，等待独立复审与作者验收。** 正式基线为 v0.1.4。从桌面 DayFlow v0.1.5 Preview 打开。不要运行安装器，不要把预览程序指向正式目录。

勾选后，任务自动排到未完成任务下方。取消勾选后按当前手动顺序归位。两组分别拖动排序。顺延箭头位于 Repeat 左侧，删除按钮在最右侧。

[操作与验收样例](docs/acceptance/v0.1.5.md) · [实现报告](docs/reports/v0.1.5.md) · [证据索引](docs/acceptance/evidence-manifest.json)

[R2 导入与复制样例](docs/acceptance/v0.1.4-R2.md) · R3 仅调整弹窗标题和放弃草稿确认框。默认选择 Keep editing。

## 编辑系列与重复任务

事件和任务启用重复后，可在 Repeat ends 输入 YYYY-MM-DD 或用日历按钮选日，留空表示永久重复。截止日包括当天，跨日事件保留完整时长。已有常规实例点 End date 单独调整，先保存或放弃其他编辑。左下角 Series ends 可以找回已停止或没有常规实例的系列。延长或清空会恢复原规则，包括符合条件的历史日期。独立例外和删除记录仍保留。

[历史 R7 样例](docs/acceptance/v0.1.4-R7.md) 仅在原 R7 Preview 中复验，可从 Series ends 打开 Wednesday only。首次计划日是 2027-01-26（周二），仅周三重复，最早允许结束于 1 月 27 日。Wednesday workshop 事件使用相同的星期示例。修改后再恢复到 2 月 3 日即可继续复验。

三段式样例建议查看 2027-01-06。打开 Gym，默认只改本次。选择 This and following events 后可以调整标题、备注、钟点、时长和星期。后续范围按原开始日确定，跨日片段也遵循这个日期。拖动和调整边缘仍只改本次。

在 Schedule 或 Tasks 的添加框点循环图标，选星期或 Every day，Apply 后按 Enter。未启用重复时 Enter 仍创建普通任务。悬停或聚焦普通任务时点 Repeat 可转为系列。仅重复任务行显示高亮循环标志。点重复任务名称或图标选择本次或后续范围。只有普通未完成任务自动顺延。手动混排只对当前日期生效。

实际改动后选择 This and following 并保存，如果有更晚生效的规则，默认聚焦 Until next change。该选项保留下一规则及其后的变更。All following 只替换当前有效的后续规则，保留停止日期与隐藏段。取消后草稿仍在。保全实例只能单次编辑，即使已经取消完成。没有改动时保存直接关闭。

v0.1.5 沿用 Schema 4。请只打开独立 Preview，不要用旧程序打开升级后的库。正式版和 R3 均保留原有目录。

## Quick Input

在 Schedule 按 Ctrl+K，直接粘贴覆盖预填日期。每个日期下写至少一条事件，按 Ctrl+Enter 或 Import。以下两条分别持续 2 和 55 小时。

```text
2027-01-05
23:00-01:00+1 Night train

2027-01-06
09:00-16:00+2 Field study
```

每批最多 100 条。只新增普通事件。无冲突时直接写入。遇到冲突，可先对任意独立冲突选择 Skip 或 Create anyway。依赖前项的行会标明行号。改选时按原顺序重算，保留仍有效的决定。已存在或已接受的同名同起止条目会自动去重。前项跳过时，下一条相同输入仍参与比较。导入保持查看日期。Back 可返回原文。

## Copy Context

Schedule 和 Tasks 均可用。先选 AI Planning、Google Calendar 或 AI Analysis，再核对日期、数量和 Notes，最后点击 Copy。Planning 可单独保存或清空多行偏好，只有保存内容随规划文本复制。Google Calendar 仅含日程，勾选 Notes 后备注可能被外部服务写入描述。Analysis 使用当前目标快照。

Quick Input 内的 Import Schedule 只展开面板，Copy prompt 仅复制读取外部日历的英文指令和选择日期。DayFlow 不读取剪贴板，不联网调用外部服务。粘贴给其他工具前请核对内容及授权。外部日历读取和写入结果需自行核实。

## v0.1.3 历史记录

Windows 本地日计划工具。正式入口为 DayFlow。原地升级保留个人数据，在 dayflow-v2.sqlite 内增量升级至 Schema 3。

[正式批准记录](docs/reports/v0.1.3-approval.md) · [构建与回归](docs/reports/v0.1.3-R2.md) · [验收](docs/acceptance/v0.1.3.md) · [路线](futureDev.md)

隔离 Preview 使用单独的 UserData，请勿复制或指向个人数据库。

![三组独立滚动列表](docs/acceptance/v0.1.3/key/lists-1050.png)

## v0.1.3 R2 历史复验

在 2027 年 1 月 6 日查看 Lab 与 Night train。跨日时间以查看日为基准，悬停显示完整日期。Reading 已设置未来停止范围，可从更早的实例再次停止。详见[样例和复验步骤](docs/acceptance/v0.1.3.md)。首轮 Preview 与其数据独立保留。

## 每周重复

在时间和 Notes 之间选择 Mo–Su，可以多选。Only once 清空星期。修改普通事件时，如果当天不在所选星期内，原事件会保留。修改重复实例只会将本次转为独立事件，勾选完成不会脱离系列。Stop repeating 需要确认，历史、已完成项和独立修改均保留。


## 安排一天

1. 在左侧月历选日期。Tasks → Week plan 按周一到周日列出计划。选择日期，在 Add a task 输入标题并按 Enter。中文选词结束再提交。可改名、勾选、拖动排序或删除。Open schedule 返回选中日期。
2. Schedule 右侧 To do list 与 Tasks 是同一份无时间清单。单击空白时段、拖出区间或点右栏 Schedule 的加号创建事件。填写标题与起止时间，按需写 Notes，点击 Save。时间轴与右栏显示同一个事件。待办、事件与目标步骤即使同名也相互独立。
3. 整体拖动按 15 分钟吸附，拖动上下边缘分别调整起止。其他事件不会自动顺延。双击任一视图编辑，悬停带备注的条目查看预览。短事件空间不足时用编辑器精确调时。Fit day 恢复约 08:00–22:00，滚动可看凌晨。遇时间冲突先核对最新显示再拖动。
4. Tasks → Goals 添加目标和步骤。每一步权重相等，空目标为 0%。勾选后两页同步。Delete goal 需确认并删除其步骤。应用无业务撤销或重做。输入框内 Ctrl+Z/Y 和 Delete 编辑文字。任务、步骤、事件直接删除。选中事件并离开输入框后 Delete 删除事件，Esc 关闭编辑框。
5. 每天固定 24 小时，换区不改变输入。事件可超过一天。右栏勾选变绿，取消恢复原色。右栏三块独立滚动。点时间轴事件，可定位对应日程行。
6. 过去未完成的待办自动追加到当地今天。悬停或聚焦浅紫箭头查看原计划日。今天跨日跟随，浏览其他日期保留选择。等待 Saved 再关闭。

![v0.1.0 历史合成目标与进度](docs/acceptance/M5/key/goals.png)

## 数据保护与恢复

旧版保留库为 `%APPDATA%\DayFlow\dayflow.sqlite`。当前正式库位于同一目录的 dayflow-v2.sqlite。所有数据本地保存，没有应用层加密、云端同步或自动跨设备备份。Preview、正式版和测试数据各自独立。不要在两个版本中同时打开同一个目录。

1. 备份前关闭目标版本并确认进程退出。复制整个对应数据目录到私有的新目录，保留同名 -wal、-shm 等伴随文件。不要将数据库上传 Git 或附在公开反馈中。重要备份另存到独立介质。
2. 只用同版本程序在独立副本验证恢复，核对实际数据目录、日期、顺序、备注和进度。重命名的 Preview 固定使用同级 App 目录旁的 UserData，不能靠修改启动参数重定向。
3. 若无法启动，先核对目标目录、可用空间、写入权限和版本。不要删除或重建未知数据库。遇到保存失败，保留草稿，核对原记录再重试。遇到 Reload 提示先重新读取，避免重复提交。
4. 恢复前关闭所有相关进程，把现有目录另存，保留故障现场。仅将已验证副本整体恢复到对应版本目录，避免混用不同时间的数据库和 WAL。重开后复核。异常升级应停止使用并保留版本号、错误和两份副本，先在副本验证旧版本兼容性。

## 开发和验证

验证环境为 Windows x64、Node.js 26.13.1、npm 11.20.0、America/Los_Angeles。首次安装工具链需要网络。使用项目锁文件，开发服务器通过 `npm.cmd run dev` 启动。生产构建直接加载本地文件。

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

在仓库外的独立干净克隆执行交付验证，按[证据规范](docs/evidence-management.md)归档输出。Electron 测试使用临时配置。独立仓储测试会启动 Electron 子进程。测试需要可交互桌面，避免同时使用鼠标。打包采用 electron-builder NSIS，使用 better-sqlite3 自带的 x64 模块。构建输出位于 release。

已知限制包括未签名、拖动偶发偏差（R04 根因待查）、开发工具链安全警告和物理断网安装待验。M5 时未交付的导入与文本复制现见本页顶部。当前仍不提供联网 AI、外部日历连接、Insights 或专注统计。参见[历史 M5 实现报告](docs/reports/M5.md)、[规格](DayFlow_Development_Spec.md)和[计划](docs/superpowers/plans/2026-12-13-dayflow.md)。
