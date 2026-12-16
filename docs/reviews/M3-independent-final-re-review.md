# DayFlow M3 Independent Final Re-review

Reviewed Commit:
ffdefe924bf45e688643b1e33a082d34aa16229a

Status: CONDITIONAL PASS

## 1. 已确认通过

- M3-R01–R05 保持 CLOSED。
- M2-R03、M2-R05 保持 CLOSED。
- R06 原始日期切换失败路径修复通过。
- R07 测试增强通过。
- 40 份详细时序已独立重新统计。
- 200 次手柄按下、180 次有效调整、
  20 次整体移动、200 次 IPC 更新均与记录一致。
- 最终 50 条记录及双视图核对无差异。

无需重新设计整体架构。

## 2. M3-R06 — Remaining initial snapshot bypass

Independent Reviewer 在最新 usePlanning 源码中
复现了以下遗漏路径：

1. 应用冷启动。
2. 首次完整读取失败，data 为 undefined。
3. 通过 New Goal 创建目标。
4. Goal 写入成功，后续完整读取仍失败。
5. save() 使用 previous ?? emptySnapshot 创建临时快照。
6. visible 因日期相同而成立。
7. checklist.ready 变成 true。
8. Task 从未成功读取，却已经允许新增。

问题位置：

src/renderer/hooks/usePlanning.ts
L73–76、L92、L124–128

要求：

- 区分完整读取成功的 Snapshot 与局部写入确认数据。
- Goal 写入不得导致未加载的 Task 列表进入 Ready。
- 不得将未知任务列表视为已加载的空列表。
- 可以使用 fullyLoaded 标记或独立 loadedDay 状态。
- 保留已成功加载日期的现有写入确认机制。
- 保留 Goal 写入确认，不得丢失已保存目标。
- 增加冷启动首次读取失败、Goal 写入成功、
  后续读取持续失败及 Reload 恢复的真实 IPC 测试。
- 使用已有任务的临时数据库验证不会隐藏原记录。
- Schedule 和 Tasks 均需验证。

## 3. M3-R07 — Incorrect persisted resize result

本次独立复审核实 baseline-drag 中存在另一类风险。

原始事件 14:00–15:30。

向下拖动开始边缘 90 分钟，预期无效区间被拒绝，
实际 FullCalendar 返回 11:15–15:30，
随后 IPC 和 SQLite 保存了错误时间，
Timeline 和 Schedule 均显示 11:15–15:30。

证据目录：

docs/acceptance/M3/re-review/baseline-drag/
drag-preview-drag-and-resize-both-ends-at-1421-repeat5/

请将以下两类风险分开处理：

A. 手柄调整未产生提交。
B. 手柄调整产生错误时间且实际保存。

A 可以在证据充分时作为非阻塞风险保留。
B 需要进一步定位或提供可靠的风险控制。

重点调查：

- FullCalendar 布局及滚动变化。
- Resize 期间组件重挂载。
- 鼠标位置、目标时间槽和最终回调之间的关系。
- 无效调整为何产生其他合法时间。
- 并行 Electron 自动化操作的影响。
- 正常人工交互是否具有相同风险。

如果能够证明属于自动化环境干扰，
可以仅修正测试环境并记录证据。

如果正常业务交互存在错误提交风险，
增加可靠的提交保护及 revert 机制。

不要仅通过增加重复次数关闭问题。
不要通过弱化断言、盲目等待或自动重试解决。
不要未经验证引入简单鼠标方向限制，
必须考虑滚动、缩放、DST 和跨日事件。

## 4. 验证与交付

- 保留既有全部回归及历史失败证据。
- 补充 R06 和 R07 专项测试。
- 重新执行标准完整验证套件。
- 保留实际被测 SHA、最终远端 SHA。
- 更新 Implementation Report 和 Acceptance Record。
- 更新独立 Preview，保护现有用户数据库。
- 不修改 Windows 安全设置。
- 不覆盖安装 M3 正式版。
- 不合并 main。
- 不创建 m3-approved。
- 不启动 M4。

完成后提交 Independent Final Verification。
