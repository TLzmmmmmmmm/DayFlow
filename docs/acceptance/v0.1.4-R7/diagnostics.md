# SQLite 子进程记录

全程使用测试目录。原始 JSON 在本地证据包，下面仅列合成测试里的结果，省略本机路径。

## 实际捕获的异常

应用补丁后首次扩展专项 test0 中，M3-R01 在两次连接关闭和所有断言完成后异常退出。父进程判失败并保留附件，未将 stdout 中的 passed 当成成功。

| 字段 | 值 |
|---|---|
| name | R01 |
| exitCode | 3221225477（0xC0000005） |
| signal | null |
| error | null |
| lastStage | [sqlite-stage] assertions passed and connections closed |
| stderr | Node 提示 NO_COLOR 与 FORCE_COLOR 同时设置，无 SQLite 报错 |

stdout 阶段依次为 connections ready、initial reorder committed、stale and invalid orders rejected、connections closed、assertions passed and connections closed。只能据此确定异常发生在最后一个标记之后，尚无证据指向具体原生模块。

## 修正及复测

子进程的正常路径将强制立即退出改为退出 ready 回调后调用 app.quit，同步写入阶段及结果。保留 15 秒超时和全部 SQL 断言。父进程要求 exitCode 为 0、没有信号或启动错误，且读到最终完成阶段。所有 db-review 用例均在各自输出目录留下 sqlite-child.json，异常还会附加到 Playwright 结果。

diag1 中 R01 连续 5 次退出 0，故意传入未知用例的 5 次均退出 1，signal 为 null，stderr 含 Unknown case，最后阶段为 connections closed。故障自检有独立测试名称和专门的预期结果，不参与正常用例的成功判断。没有人为发送系统信号，未验证非空 signal 的实际触发。

源码和打包版全量运行各 8 项正常 SQLite 子进程测试，16 份 JSON 均记录退出码 0、signal 为 null、最终断言及关闭标志。两次故障自检均按预期退出 1。db-review 在两套回归中都使用测试 Electron 和独立合成库，实际 R7 应用另由界面及 Preview 脚本验证。
