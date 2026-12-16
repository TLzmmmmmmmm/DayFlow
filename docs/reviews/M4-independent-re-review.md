# DayFlow M4 — Independent Re-review Findings

## 2026-12-16 · Approved / Completed

批准基线 `1be925ef7bee412e702b3ac0264d5a2c7ac89319`。Project Owner 确认最终差异独立核验、人工验收、Goal 删除弹窗与证据归档通过。Implementation COMPLETED，Developer Verification 和 Manual Acceptance PASSED，Independent Review、Independent Final Re-review、Evidence Management Review 和 Author Approval 均为 APPROVED。Learning 为 DEFERRED BY PROJECT OWNER。

M4-R01–R05 CLOSED，M4-U01–U07 全部通过。M3-R07-A 保持 Accepted Risk，M3-R07-B 保持 CLOSED。保留原始 Conditional Pass、各轮失败与修复证据、工具链和部署技术债及同盘备份风险。最终批准仅追加归档文档，历史结论按当时状态保留。

ChatGPT Independent Reviewer 已完成本轮独立复审。

审查基线：
0f6875f62c91c0d1a7d1717cbaf9bcdc378ccee9

最终结论：CONDITIONAL PASS

## 1. 已关闭项目

- M4-R01 CLOSED
- M4-R02 CLOSED
- M4-R03 CLOSED
- M4-R04 CLOSED
- M4-U01–U04 技术复审通过，等待 Project Owner 人工复验
- M3-R07-A 保持 Accepted Risk
- M3-R07-B 保持 CLOSED

请保留上述修复及全部回归测试。

## 2. 新增 M4-R05 — High Priority

过期日历状态可能覆盖已经提交的事件时间。

涉及文件：

- src/renderer/hooks/usePlanning.ts
- src/renderer/components/DayCalendar.tsx
- src/renderer/components/resize-guard.ts
- src/main/db/event-repository.ts
- tests/e2e/editor-race.spec.ts

当前编辑器通过 patch + expected 实现字段级并发保护，
但 onRangeChange 仍然直接调用：

`api['events:update'](id, {startAtMs, endAtMs})`

未提供原始时间 expected。

现有 matchesDrop / matchesRelease 能检查指针位置、
FullCalendar 回调和 Renderer 快照之间的一致性，
但无法检查 SQLite 当前记录是否已经变化。

### 复现路径

1. 创建 09:00–11:00 事件。
2. 拖动至 14:00–16:00。
3. 延迟 Undo 后的数据库回读。
4. 执行 Undo，确认 SQLite 已恢复为 09:00–11:00。
5. Renderer 仍显示 14:00–16:00。
6. 在刷新完成前，将下边缘调整至 16:30。
7. 检查最终 SQLite、Timeline 和 Schedule。

Independent Reviewer 使用实际 Hook、Repository、
Undo、拖动保护代码及模拟 IPC、内存 SQLite，
已经复现错误写入 14:00–16:30。

请先通过真实 Electron E2E 复现并保留失败证据。

## 3. 修复要求

优先复用现有 expected 字段冲突检查机制。

主体移动和上下边缘调整均应携带操作所依据的原始
startAtMs、endAtMs。

必须在数据库写入事务内检查原始时间，
禁止仅依赖 Renderer 最新状态。

发生时间冲突时：

- 不允许覆盖最新数据库记录。
- 正确回退并刷新 Timeline 和 Schedule。
- 提供适用于拖动场景的冲突提示。
- 不显示要求复制编辑器草稿的错误提示。
- 不占用或破坏 Undo 历史。
- 允许用户刷新后正常重新操作。

不得因为无关的标题、备注或分类修改，
无条件拒绝合法的时间调整。

请同时考虑连续快速拖动的处理方式，
避免引入正常操作被错误拒绝或旧回调覆盖新状态的问题。

## 4. 必须补充的回归测试

- Undo 已提交但回读延迟，随后整体拖动。
- Undo 已提交但回读延迟，随后调整上边缘。
- Undo 已提交但回读延迟，随后调整下边缘。
- 外部数据库连接修改时间后，使用旧界面拖动。
- 其他操作只修改标题、备注或分类后正常拖动。
- 连续快速移动及 Resize。
- 冲突后重新拖动成功。
- 冲突不消耗 Undo 历史。
- 冲突后重启，数据库时间保持正确。
- M4-R04 异常指针位移保护继续有效。

保留现有全部回归测试，不得弱化断言。

## 5. 交付要求

完成修复后：

1. 更新 Independent Re-review 记录。
2. 保留修复前失败证据及修复后通过证据。
3. 运行完整自动化测试和 Windows 打包版测试。
4. 执行相关并发与拖动专项回归。
5. 更新 M4 Preview，保护现有数据。
6. 更新 Implementation Report 和 Acceptance Record。
7. 推送 GitHub 开发分支。
8. 提供实际被测 SHA、最终交付 SHA 和完整 Diff。

限制：

- 不进行无关重构。
- 不擅自增加新的产品功能。
- 不修改已批准的 M3 正式版。
- 不合并 main。
- 不创建 m4-approved。
- 不启动 M5。
- 不代替 Project Owner 填写人工验收结果。

完成后等待 Independent Final Re-review。

---

## 2026-12-16 开发侧追加

上文保留独立复审原始结论。随后作者明确确认此前前端问题均已修复，U01–U04 人工复验通过。新增 U05–U07 见[作者反馈更新](M4-owner-manual-findings.md)。R05 已实现修复，详见[验收记录](../acceptance/M4.md)和[实现报告](../reports/M4.md)。本轮状态维持 CONDITIONAL PASS，尚未获得 Independent Final Re-review 或作者最终批准。
