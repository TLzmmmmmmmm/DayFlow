# DayFlow M3 Independent Review — Conditional Pass

Independent Reviewer 已完成 M3 首轮审查。

Review Baseline: 32b0713e37eb8410146e0789f6efdb8d0ab70d27

Reviewed Commit: 98a4a683ad15e3b3f9a4a4f3d6ecb343a093bb11

Review Status: CONDITIONAL PASS

请继续在 codex/m3-persistence 分支进行修复。

## 1. 必须解决的 Reviewer Findings

### M3-R01 — Stale task reorder

当前 tasks.reorder 只校验任务成员完整性，未检查原顺序是否已被其他操作修改。

复现场景：

- 初始 A B C D
- 操作一提交 B A C D
- 操作二基于旧顺序提交 A B D C
- 第一次排序被静默覆盖

要求：

- 采用事务内原顺序校验、排序版本控制或单项移动命令。
- 过期请求不得静默覆盖已提交的排序。
- 同时保留跨日期、重复 ID、缺少 ID 的拒绝机制。
- 保证排序事务原子性及单次 Undo。
- 增加成员相同但顺序已变化的回归测试。
- 验证快速连续排序和独立数据库连接场景。

关联历史问题 M2-R03。

### M3-R02 — Pending state and cancelled refresh

当前 usePlanning.save 在 refresh 被取消或失败时仍然结束，TitleField 和 Completion 会在 finally 中清空 pending，可能重新显示旧数据库快照。

要求：

- 明确区分写入成功、读取成功、读取取消、读取失败。
- 确保已确认提交的数据不会因无关请求恢复为旧显示。
- 保留旧响应保护、失败恢复和快速连续编辑。
- 覆盖 Task、Goal、Goal Step、Completion。
- 增加可控延迟和读取失败测试。

至少覆盖：

1. Rename followed immediately by completion.
2. Completion followed by unrelated write.
3. Superseded refresh followed by delayed refresh.
4. Successful write followed by failed read.
5. Rapid rename back to original value.
6. Undo and failed-write recovery.

关联历史问题 M2-R05。

### M3-R03 — Undo ordering conflict

复现场景：

- 初始 A0 B1 C2 D3
- Session A 删除 D
- Session B 创建 E，获得 sort_order 3
- Session A Undo
- D 和 E 同时拥有 sort_order 3

要求：

- 处理 Task 和 Goal Step 的排序位置冲突。
- 不允许撤销破坏其他连接已提交的数据。
- 允许安全拒绝冲突并保留 Undo 栈顶，或通过事务安全恢复完整顺序。
- 不得引入部分恢复。
- 增加两个独立数据库连接的测试。
- 验证解除冲突后仍可正确重试。
- 保留已有外部 Goal Step 防级联删除保护。

## 2. 建议同时解决的非阻塞问题

### M3-R04 — Existing database schema validation

user_version = 1 时缺少已有数据库结构验证。

建议增加必要的表、视图和关键字段检查。
验证缺少 goal_progress 或关键表时能够安全失败。
不得自动删除或重建已有用户数据库。

### M3-R05 — No-op event update

events.update(id, {}) 或提交相同业务字段会修改 updated_at_ms 并占用 Undo 历史。

无实际业务变化时应保持 updated_at_ms 不变，不生成额外撤销记录。

## 3. 验证要求

- 为各项问题建立独立回归测试。
- 尽可能保留修复前失败、修复后通过的证据。
- npm ci
- TypeScript
- ESLint
- Unit Tests
- Production Build
- Electron E2E
- Packaged Preview E2E
- 数据持久化专项回归
- npm audit --omit=dev
- git diff --check

不得删除已有回归测试或弱化已有断言。

## 4. 交付要求

- 保存原始 Independent Reviewer Findings。
- 更新 M3 Implementation Report。
- 更新 M3 Acceptance Record。
- 提供各问题的根因、修复方案、测试及剩余风险。
- 提供实际被测 SHA 和最终远端 SHA。
- 更新独立 M3 Preview，保留数据隔离。
- 保护已有 Preview 和正式版用户数据。
- 不得修改 Windows 安全设置。
- 不得覆盖安装 M3 至正式版。
- 不得合并 main。
- 不得建立 m3-approved 标签。
- 不得启动 M4。
- 完成后等待 Independent Re-review。

当前状态保持 CONDITIONAL PASS。

## 开发方跟进 · 2026-12-15

以上为原始审查。R01–R05 已在 30a545d 修复并由开发方复测，详见[实现报告](../reports/M3.md)和[验收证据](../acceptance/M3.md)。独立复审尚未完成，审查结论维持 CONDITIONAL PASS。

## 2026-12-15 · 独立复审状态

[独立复审原文](M3-independent-re-review.md)确认首轮五项已关闭。新增 R06 与 R07，结论仍为 CONDITIONAL PASS。
