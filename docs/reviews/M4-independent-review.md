# DayFlow M4 Independent Code Review

## 2026-12-16 · Approved / Completed

批准基线 `1be925ef7bee412e702b3ac0264d5a2c7ac89319`。Project Owner 确认最终差异独立核验、人工验收、Goal 删除弹窗与证据归档通过。Implementation COMPLETED，Developer Verification 和 Manual Acceptance PASSED，Independent Review、Independent Final Re-review、Evidence Management Review 和 Author Approval 均为 APPROVED。Learning 为 DEFERRED BY PROJECT OWNER。

M4-R01–R05 CLOSED，M4-U01–U07 全部通过。M3-R07-A 保持 Accepted Risk，M3-R07-B 保持 CLOSED。保留原始 Conditional Pass、各轮失败与修复证据、工具链和部署技术债及同盘备份风险。最终批准仅追加归档文档，历史结论按当时状态保留。

Independent Review Decision: CONDITIONAL PASS

Review Baseline:
e0433b5f6dd3da3c9fb0eb11ecc2980ba86a2aea

Tested Source Commit:
de04da8353e880b64dbd19afc39f839e40818162

Reviewed Commit:
6152b31537c9ad42f9a9b629475c532160199a3a

Branch:
codex/m4-event-editor

请继续在当前 M4 开发分支完成以下专项修复。

## 1. M4-R01 — Stale editor overwrites committed event fields

Severity: Major / Blocking

Independent Reviewer 已使用实际 EventEditor.submit、
usePlanning、Events Repository、Undo 和 SQLite
适配层复现。

复现过程：

1. 创建 Old，09:00–11:00。
2. 拖动至14:00–16:00。
3. SQLite 已提交，延迟 IPC 返回确认。
4. React 尚持有旧时间，立即打开编辑器。
5. 编辑器以09:00–11:00初始化。
6. 前一次拖动确认到达。
7. 用户仅将标题修改为 New 并保存。
8. 完整事件草稿覆盖最新数据库时间。

实际结果：

Old 14:00–16:00
Editor seed 09:00–11:00
New 09:00–11:00
Undo -> Old 14:00–16:00
Undo -> Old 09:00–11:00

预期：

仅修改标题后应得到 New 14:00–16:00。

涉及文件：

- src/renderer/pages/Schedule.tsx
- src/renderer/components/EventEditor.tsx
- src/renderer/hooks/usePlanning.ts
- src/main/db/event-repository.ts

修复要求：

- 编辑已有事件时仅提交实际修改的业务字段。
- 创建新事件时仍提交完整合法 Draft。
- 优先复用 M3 已有 Partial Update 及完整实体校验。
- 处理同一事件 Drag、Resize、Undo、Update 尚未确认时打开编辑器的情况。
- 防止过期编辑器快照覆盖已提交的数据。
- 保留用户正在编辑的草稿，不得通过无条件重置 State 或重新挂载编辑器解决。
- 如需要，引入合理的冲突检测或等待写入确认。
- 时间字段仍需满足完整事件的合法性要求。
- 保留写入失败、草稿恢复、焦点和 Undo 语义。

增加真实 Electron IPC 回归测试。

至少覆盖：

1. 已提交拖动，延迟确认，立即编辑标题。
2. 已提交 Resize，延迟确认，修改备注。
3. 编辑分类时旧时间更新确认到达。
4. Undo 回读延迟期间打开编辑器。
5. 外部连接修改事件时间，当前编辑器仅修改标题。
6. 同一事件快速连续编辑。
7. 保存失败、重试和连续 Undo。
8. 重启后核对最终时间、标题、分类、备注及 ID。

优先保留修复前失败及修复后成功的证据。

## 2. M4-R02 — Stale validation messages

Severity: Minor / Non-blocking

实际 Preview 秋季 DST 截图显示：

用户已选择 UTC-08:00，结束时间为02:30，
但界面仍显示：

Choose a UTC offset for each repeated time.

请修复校验错误在输入纠正后的显示。

覆盖：

- 空标题。
- 非法开始结束时间。
- DST 不存在时间。
- 重复时间 Offset 选择。

区分表单校验错误和数据库写入错误。
不得误清除仍需用户处理的存储错误。

## 3. M4-R03 — DST fold interaction coverage

Severity: Minor / Additional Verification

补充 America/Los_Angeles 秋季重复小时验证：

2026-11-01

Start: 01:45 UTC-07:00
End:   01:15 UTC-08:00

实际持续时间30分钟。

检查：

- 合法 UTC 区间是否正确保存。
- Timeline 可见性与选中。
- Schedule 两个 Offset 的区分。
- 编辑标题不改变原始时间戳。
- 重启恢复。
- Delete 和 Undo。
- 拖动或 Resize 进入重复小时的行为。

如 FullCalendar 存在无法可靠表达的时间区间，
说明限制并提供合理且安全的交互处理。
不得静默改写用户选择的 UTC 时间。

## 4. M3-R07-A / M3-R07-B

Independent Reviewer 已读取80份详细时序及
四份失败 Playwright Trace。

独立统计：

- 394 handle down
- 394 resize start
- 394 resize stop
- 352 resize
- 39 event drop
- 391 update IPC
- 480 database / dual-view final comparisons

四次失败均伴随 buttons=0 额外鼠标移动。

三次调整未提交，一次业务数据正确但轨迹断言失败。
未发现错误时间实际落库。

决定：

M3-R07-A 保持 Accepted Non-blocking Risk。
M3-R07-B 保持 CLOSED。

不要求无止境增加重复次数。
保留现有 Resize Guard 和全部历史失败证据。
不得弱化测试或隐藏失败。

如果发现新的错误时间持久化问题，
立即重新评估其严重程度。

## 5. Validation

保留全部 M0–M4 有效回归测试。

至少执行：

- npm ci
- TypeScript
- ESLint
- Unit Tests
- Production Build
- Electron E2E
- Packaged Preview E2E
- Persistence Regression
- Event Editor Concurrency Regression
- Resize Guard Regression
- DST Regression
- Keyboard Regression
- npm audit --omit=dev
- git diff --check

真实 Windows 中文输入法保留作者人工验收。

## 6. Delivery

- 保存本次 Independent Reviewer Findings。
- 更新 M4 Implementation Report。
- 更新 M4 Acceptance Record。
- 提供各问题根因、修复、测试及剩余风险。
- 提供实际被测 SHA 和最终远端 SHA。
- 保留原始失败、复现、Trace 及修复后证据。
- 更新独立 M4 Preview。
- 备份并保护已有 M4 Preview 数据。
- 不修改 Windows 安全设置。
- 不覆盖 M3 正式版。
- 不合并 main。
- 不创建 m4-approved。
- 不启动 M5。

完成后等待 Independent Re-review。

当前保持 CONDITIONAL PASS。
