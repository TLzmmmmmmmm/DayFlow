# DayFlow · v0.1.0 Windows 候选版

DayFlow 是本地单用户日计划工具。先在 Tasks 安排一周的待办，再在 Schedule 为当天的工作分配时间。界面使用英文，标题和备注支持中文。无需账号或开发服务器。候选包等待独立复审与作者验收，尚未发布。

![隔离环境中的一天，全部为合成内容](docs/acceptance/M5/key/day.png)

## 先选择入口

- 本轮试用请打开桌面 **DayFlow M5 Preview**。隔离目录为 `%LOCALAPPDATA%\DayFlowPreview\M5\UserData`。开始菜单 **DayFlow** 仍是日常正式版。不要从 win-unpacked 直接启动，缺少隔离参数会使用正式目录。
- [人工清单](docs/acceptance/M5/Manual-Acceptance.html) 在本机浏览器打开。请记录匿名操作体验，避免输入私人任务、用户名或路径。另见 [25 项验收矩阵](docs/acceptance/v0.1.0.md)。
- Windows 11 x64 安装文件为 `DayFlow Setup 0.1.0.exe`。它与正式版共用安装身份，在现有账户运行可能覆盖旧版。仅在全新独立 Windows 环境或作者明确批准升级后安装。先关闭应用并验证备份，再用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 比对验收记录。未签名，若系统拦截请保留错误并停止，不调整安全策略。安装后从开始菜单启动 DayFlow。
- 安装、运行与升级的实测边界以验收记录为准。原包物理断网安装仍待验证。

## 安排一天

1. 在左侧月历选日期。Tasks → Week plan 按周一到周日列出计划。选择日期，在 Add a task 输入标题并按 Enter。中文选词结束再提交。可改名、勾选、拖动排序或删除。Open schedule 返回选中日期。
2. Schedule 右侧 To do list 与 Tasks 是同一份无时间清单。单击空白时段、拖出区间或点右栏 Schedule 的加号创建事件。填写标题与起止时间，按需选分类、写 Notes，点击 Save。时间轴与右栏显示同一个事件。待办、事件与目标步骤即使同名也相互独立。
3. 整体拖动按 15 分钟吸附，拖动上下边缘分别调整起止。其他事件不会自动顺延。双击任一视图编辑，悬停带备注的条目查看预览。短事件空间不足时用编辑器精确调时。Fit day 恢复约 07:00–24:00，滚动可看凌晨。遇时间冲突先核对最新显示再拖动。
4. Tasks → Goals 添加目标和步骤。每一步权重相等，空目标为 0%。勾选后两页同步。Delete goal 需确认并删除其步骤。跨页 Undo 或 Ctrl+Z 在当前会话撤销，重启清空历史。在输入框内 Ctrl+Z 和 Delete 编辑文字。选中事件并离开输入框后 Delete 删除事件，Esc 关闭编辑框。
5. 等待 Saved，再关闭并重开核对。夏令时不存在的时间需重新输入，重复小时在编辑器选择 UTC 偏移。重复时段网格主体移动采用第一次出现的时间。无法准确表达的区间使用单独行。遇到拖动未提交请核对右栏，再用编辑器设置时间。

![合成目标与进度](docs/acceptance/M5/key/goals.png)

## 数据保护与恢复

正式版数据库为 `%APPDATA%\DayFlow\dayflow.sqlite`。所有数据本地保存，没有应用层加密、云端同步或自动跨设备备份。Preview、正式版和测试数据各自独立。不要在两个版本中同时打开同一个目录。

1. 备份前关闭目标版本并确认进程退出。复制整个对应数据目录到私有的新目录，保留同名 -wal、-shm 等伴随文件。不要将数据库上传 Git 或附在公开反馈中。重要备份另存到独立介质。
2. 先用备份的**副本**验证。在独立目录通过 `& "$env:LOCALAPPDATA\Programs\dayflow\DayFlow.exe" "--user-data-dir=D:\DayFlowRestoreCheck"` 打开已复制到该目录的数据（替换为实际目录）。核对日期、待办顺序、事件、备注、步骤和进度。不要对唯一备份进行写入。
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

已知限制包括未签名、外部指针输入导致拖动漏提交、开发工具链安全警告和物理断网安装待验。Insights、Settings、AI、冲突提示及时间统计不属于本次交付。参见[实现报告](docs/reports/M5.md)、[规格](DayFlow_Development_Spec.md)和[计划](docs/superpowers/plans/2026-12-13-dayflow.md)。
