# DayFlow B-4.1 性能工具

在仓库根目录使用 Node 26、现有锁定依赖、Windows x64 和独立交互桌面。所有数据库由工具新建，无指定数据库入口。结果目录为 `%USERPROFILE%/DayFlowB41`，raw 下每次写入独立 JSONL。run-* 目录保存合成库和临时 Profile，不纳入清理白名单。请保留失败现场。测试本地当天应保持一致，避免跨越真实午夜。基准不改变系统设置。

## 数据库与业务差分

```powershell
$env:B41_SEED='417'
node tools/perf/db.mjs all
node tools/perf/db.mjs a03
node tools/perf/db.mjs scale y5
node tools/perf/equivalence.mjs
```

仅直接数据库计时可设置 B41_DATE（本轮 2026-12-30）。数据库对照可在当前提交先设置 `$env:B41_REFERENCE='1'` 再运行 db.mjs，通过只读 git show 加载 2de1c95 的 src。运行界面前在新的 PowerShell 会话中开始，避免继承 B41_DATE、B41_REFERENCE、ELECTRON_RENDERER_URL 和 DAYFLOW_TEST_EXE。差分命令自动启动独立进程，分别加载批准基线与当前实现，固定测试进程的审计时间、随机颜色选择，归一化新建独立事件和新任务的随机 UUID。校验结果中的身份、排序、时间、完成状态、规则、来源、保护记录、冲突、重开数据库及完整性。

规模 initial、y1、y3、y5、y10、max、dense、backlog 由 fixture.mjs 定义。LCG 生成时间和历史系列起始日，ID 按类型及序号固定。普通记录从后天向历史分布，每日 10 个事件、15 个任务，部分任务保留之前的 originalDate。已过期普通任务已完成，另有积压场景。历史系列一半 Event、一半 Task，每种按截止、停止、删除循环。Stop 和正常截止共用 stop 字段，模拟的修订号不同。每类另加 3 个当前、1 个未来根，生成两次修改、排除、提前完成、固定跨日、旧版无 pin 保全和独立事件。桌面测试将活跃事件设置为第 15 天零时截止，确保第 30 天以后的导入无冲突。每批选择不同空日期，检查回执和重启后总行数。各轮累计保留成功写入。500 条由连续五次 100 条覆盖，另测单次超限和冲突拒绝。

A03 隔离矩阵按每类各 N 个根造数，无当天输出。db.mjs 独立运行首次和 30 个后续样本，然后用驱动方法计数并 EXPLAIN QUERY PLAN。iterate 逐次计入 next，实际查询计数按驱动语句执行，未将 SQLite 内部相关子查询当成新调用。rows 是返回到 JS 的行数。residualMs 包含插桩和 JS 处理，执行包含驱动解码。事务包装器本身的 BEGIN 和 COMMIT 不在 prepare 包装中。不要将这些数解释为物理读次数。

## Windows 界面

仅用新的 before、after 输出目录。已经存在的包应保留。两次构建分别在独立的基线和最终源码检出目录中运行，基准工具从最终仓库运行。

```powershell
npm run build
# 在基线检出目录使用 before，在最终检出目录使用 after
$label='after'
$dest="$HOME\DayFlowB41\$label"
if (Test-Path -LiteralPath $dest) { throw '请保留已有包，在新的隔离测试账户复现' }
node_modules\.bin\electron-builder.cmd --win dir --x64 --publish never "--config.directories.output=$dest"
```

```powershell
node tools/perf/desktop.mjs source y5 bench 5
foreach ($v in 'before','after') {
  foreach ($s in 'initial','y1','y3','y5','y10','max') {
    $n=if ($s -in 'initial','max') { 2 } else { 30 }
    node tools/perf/desktop.mjs $v $s bench $n
    if ($n -eq 30) { node tools/perf/desktop.mjs $v $s confirm 30 }
  }
  foreach ($k in 0,10,100,500,1000,5000) {
    $n=if ($k -ge 1000) { 3 } else { 30 }
    node tools/perf/desktop.mjs $v $k matrix $n
  }
  node tools/perf/desktop.mjs $v y5 soak 30
}
node tools/perf/desktop.mjs after y5 paths
node tools/perf/desktop.mjs after dense density 5
```

bench 记录首次新进程和两次重启，后两次使用写入后的同一 Profile。启动含自动化连接与检查开销，不清系统缓存。日期切换逐帧校验日期、可交互输入、任务、议程和时间轴 ID 集合，再等两帧。Manage Series 检查八个可点击条目。导入从点击至回执、同窗口后续 IPC 屏障和双帧校验。页面内 performance.now 计时，外部 Playwright 调度不计入交互。confirm 仅在隔离页面暂时观察 usePlanning.save 绑定 catch 的 IPC Promise，记录点击至成功响应，确认勾选后重新查库。matrix 使用 deleted_on 根。两者在隔离主进程记录调用处理器至返回 Promise 的同步部分。paths 按产品月导航逐月走到目标月份，再点目标日，分别计时。

soak 按墙钟至少 30 分钟且至少 500 个往返，参数 30 为最低循环数。为遮挡状态下持续渲染，仅本轮关闭该测试窗口的后台节流。每五轮混合管理列表、编辑器、保存、删除、移动、调整时长、勾选、排序、缩放、切页和 focus。内存统计按此应用进程树工作集求和，可能重复共享页。采样读主进程 heap、Timeout、resume 订阅、CDP JSHeapUsedSize 和 Memory.getDOMCounters，不强制 GC。

## 结果

```powershell
node tools/perf/report.mjs BEFORE.jsonl AFTER.jsonl
node tools/perf/report.mjs RUN.jsonl
```

将示例文件名替换为 raw 下的实际文件名。report.mjs 检查日期、种子、机器主要参数、业务摘要与样本量，报告 Median、最近秩 P95、至少 100 个样本的 P99、最大值和 P95 相对改善百分比。不同循环次数的 soak 分别汇总。保留 i=-1 的预热和所有异常样本，预热不参加分位统计。不要发送私有原始日志或 Profile。
