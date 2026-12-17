# M5 独立审查入口

当前被冻结的稳定性修复等待 Independent Final Verification。95dabf3 为本轮审查基线，U01 已批准。先核对[本轮专项调查](M5-independent-review.md)、[验收记录](../acceptance/v0.1.0.md)、[部署预案](../reports/M5-deployment.md)与[私有证据索引](../acceptance/evidence-manifest.json)。以下其余历史审查步骤按各自版本执行。

```powershell
git diff --check m4-approved HEAD
git diff m4-approved HEAD -- src package.json package-lock.json electron-builder.yml tests
git diff d3f4a0d190166b4534913c18764b80cbdce9628c e039e2a7eeb4619474dcc7068372866cdbe3d50a -- tests
git diff 21352ef 8973a303a9279b1a0d50b7054100a0faf297b112 -- src tests
git diff 95dabf3 8e41740492c1908aabf45f6e90a80242cdf94bce -- src tests
git diff --exit-code 8e41740492c1908aabf45f6e90a80242cdf94bce HEAD -- src tests build package.json package-lock.json electron-builder.yml
```

1. 对比 d306582 与 d3f4a0d 的界面和拖动反馈修复，版本、图标、依赖打包规则和测试增量可解释。锁文件只改根版本。按 README 在独立克隆执行，避免把含私人信息的原始日志加入 Git。
2. 在获准的本机按[规范](../evidence-management.md)检查主包、备份、索引和各文件哈希。首轮 ZIP 以 tested、workspace 和 lab 分组。M3 的隔离构建以 lab-meta-M3 中源码 SHA 为准，原始 lab-ci-M3 和 lab-build-M3 日志的 commit 字段为调用脚本所在的 M5 HEAD。隔离身份在测试副本修改，仅用于升级实验。临时预检有未提交测试，不能代替干净克隆。
3. 审核命令编号 00–15、16-contents、18-version 及首轮 20–29。分开评估初跑和对照。关注 R04-view 打印通过后异常退出，以及从外部改结束时间至 12:00 后，用户再次调整开始边缘的路径。不得凭一次复测通过认定风险消失。
4. 从冻结源码运行 `npm.cmd run test:e2e -- tests/e2e/db-review.spec.ts -g R04-view`。验证缺视图时拒绝打开、保留结构和记录。运行 `npm.cmd run test:e2e -- tests/e2e/range-race.spec.ts -g end-only`，确认旧操作被拒绝，重试得到 09:30–12:00，撤销回 09:00–12:00。需要打包版时按 README 指定 DAYFLOW_TEST_EXE。诊断副本只增加手势和 IPC 观测，见首轮 ZIP 内 probe-source.ts。本轮补跑 m5-ui、resize-guard 和 range-race 全文件，检查两份 ZIP，区分诊断副本、中间失败和干净构建。
5. 区分原版 NSIS、隔离身份安装与 win-unpacked。试用无需安装。未获许可不要用正式安装器覆盖日常程序。断网安装、真实中文选词、实际一轮计划、独立复审结论和作者批准须单独记录。不要向公共仓库上传私有 ZIP、数据库或真实截图。

## M5-U01 增补审查

固定应用提交 8973a30，核对 21352ef 之后仅有 Renderer、专项测试及文档变化。按 README 构建后运行 `npm.cmd run test:e2e -- tests/e2e/offscreen.spec.ts`，再以 DAYFLOW_TEST_EXE 指向同一候选的 win-unpacked/DayFlow.exe 重跑。优先检查 CalendarEdges 的 measure、reveal、press/release、取消监听与日期键，以及 Schedule 的单击定位。核对右栏、网格选中、当前日期和 Undo。保留 25 项矩阵和早先 M5-R01、R02 的未定因限制，原包断网测试按验收页执行。

## 最终验证

- 核对 run 08、13-packaged、15-focus 中的 stabilization、extension、range-race、offscreen、db-review、persistence。按 README 配置后执行 `npm.cmd run test:e2e -- tests/e2e/stabilization.spec.ts tests/e2e/extension.spec.ts`。保持 America/Los_Angeles。使用临时测试目录，禁止操作日常数据库。
- 对照工作区 before、context 和正式构建的 initial、held、confirmed、retry、undo、final、external、conflict。检查拒绝时零更新、合法重试一次更新、真实失败不丢失和第二个手势的回调顺序。
- 独立确认 R04 与主体移动交错。R01 和 R02 历史原因保持未定，R03 CLOSED。真实周期与全新环境断网安装由作者延期，正式覆盖升级仍需明确授权。
