# DayFlow · v0.1.3-R2 Preview

Windows 本地日计划工具。正式版仍为 v0.1.2。请从桌面 **DayFlow v0.1.3-R2 Preview** 打开隔离预览，勿启动安装包或未重命名的打包程序。

应用与样例位于 `%LOCALAPPDATA%\DayFlowPreview\v0.1.3-R2\` 下的 App 和 UserData。Schema 3 继续使用 dayflow-v2.sqlite。请勿复制或指向个人数据库。Q59 空库方案仅用于上一次升级。

[实现与升级报告](docs/reports/v0.1.3-R2.md) · [验收与样例](docs/acceptance/v0.1.3.md) · [路线](futureDev.md) · [v0.1.2 历史](docs/acceptance/v0.1.2.md)

![三组独立滚动列表](docs/acceptance/v0.1.3/key/lists-1050.png)

## R2 复验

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

已知限制包括未签名、外部指针输入导致拖动漏提交、开发工具链安全警告和物理断网安装待验。Insights、Settings、AI、导入冲突提示及专注统计不属于本次交付。参见[历史 M5 实现报告](docs/reports/M5.md)、[规格](DayFlow_Development_Spec.md)和[计划](docs/superpowers/plans/2026-12-13-dayflow.md)。
