# DayFlow M1 — Independent Review Findings

**Reviewer:** ChatGPT

**Review baseline:** `m0-approved` / `6457340`

**Reviewed commit:** `2120a1ac92e5bf474dae095e043614f535f4bdac`

**Review status:** Conditional Pass

**Review method:** Static Code Review, Test Review, Dependency Comparison, Screenshot Review

## M1-R01 — Shared State Lifecycle

- **Severity:** Medium
- **Blocking M1:** No
- **Resolution deadline:** M2 页面切换功能实现时
- **Location:** `src/renderer/pages/Schedule.tsx` L8–22；`src/renderer/hooks/usePlanning.ts` L6–19

**Finding：** 当前 `usePlanning()` 由 Schedule 页面持有。M1 只有一个可操作页面，因此目前没有问题。但 M2 引入 Tasks 页面后，如果页面切换导致 Schedule 被 Unmount，其内部事件状态将被销毁，重新进入 Schedule 时可能恢复初始数据。

**Recommendation：** 将跨页面共享的业务状态提升至 App 或具有足够长生命周期的共享状态层。现阶段不要求引入 Redux。

**Acceptance Criteria：**

- 修改 Schedule 中的事件时间。
- 切换至 Tasks 页面。
- 返回 Schedule 页面。
- 之前修改的事件保持不变。
- Tasks、Schedule 和共享右栏的数据保持一致。
- 添加对应回归测试。

**Initial status:** Deferred to M2

---

## M1-R02 — Production Dependency on Test Fixtures

- **Severity:** Low
- **Blocking M1:** No，建议本次收尾修复
- **Resolution deadline:** 最迟 M2
- **Location:** `src/renderer/hooks/usePlanning.ts` L3

**Finding：** 生产代码直接引用测试目录：

```typescript
import { sampleDay } from '../../../tests/fixtures/day'
```

这违反了合理的依赖方向。虽然目前构建可以正常完成，但未来删除或重新组织测试文件时，可能意外破坏应用。

**Recommendation：** 将应用所需的示例数据生成函数移至 `src/renderer/data/`、`src/shared/` 或其他合理的生产源码目录，由生产代码和测试分别引用。

**Acceptance Criteria：**

- 生产代码不再依赖 `tests/` 目录。
- 保留六条示例事件及原有时间。
- 原有单元测试、E2E 测试和 Production Build 继续通过。
- 不维护两份容易产生差异的示例数据。

**Initial status:** Open

---

## M1-R03 — Insufficient DST Verification

- **Severity:** Medium
- **Blocking M1:** 部分阻塞
- **Resolution deadline:** 基础 DST 验证在 M1 批准前完成；极端歧义时间交互在正式时间编辑功能阶段处理
- **Location:** `tests/e2e/date.spec.ts` L27–58；`src/renderer/components/DayCalendar.tsx` L28–36

**Finding：** 当前 DST E2E 测试根据测试机器的本地时区动态生成预期结束时间：

```typescript
const start = new Date(date + 'T01:00:00')
const end = new Date(
  start.getTime() + 7200000
).toTimeString().slice(0, 5)
```

如果测试环境不采用美国夏令时，测试可能通过，却没有真正覆盖 DST 切换。

另外，当前 E2E 主要比较格式化后的时间字符串，缺少对实际 UTC 时间戳及持续时间的直接验证。

**Recommendation：** 明确控制或断言测试使用 `America/Los_Angeles`，使用独立确定的预期结果，验证实际时间戳。

**M1 Acceptance Criteria：**

- 2026-03-08 春季 DST 切换：两小时事件移至 01:00 后，结束于 04:00。
- 2026-11-01 秋季 DST 切换：明确使用第一次 01:00，即 PDT UTC−07:00，两小时事件结束于 02:00 PST UTC−08:00。
- 两种情况下，实际持续时间均为 7200000ms。
- 保留实际时区和测试执行结果。

**Deferred Acceptance Criteria：**

- 正确处理秋季重复出现的 01:30。
- 正确处理春季不存在的 02:30。
- 不应在用户不知情的情况下改变其时间选择意图。

**Initial status:** Open / Partially Blocking

---

## M1-R04 — Calendar Remount on Zoom or Resize

- **Severity:** Low
- **Blocking M1:** No
- **Resolution deadline:** M4 前评估
- **Location:** `src/renderer/components/DayCalendar.tsx` L38–43

**Finding：** FullCalendar 使用以下 key：

```tsx
<FullCalendar key={date + ':' + hour} />
```

缩放或窗口尺寸变化导致 hour 改变时，FullCalendar 可能被卸载并重新创建。

这种方式能够简化重新布局，但可能导致滚动位置重置、临时交互状态丢失及不必要的重新渲染开销。

当前业务事件保存在外层，因此没有证据表明此机制会直接导致事件数据丢失。

**Recommendation：** 未来区分 Fit day 主动重置视图与普通缩放、窗口调整时的视野保留行为。在确认实际用户体验问题后再决定是否优化。

**Acceptance Criteria：**

- 缩放不改变事件时间。
- 普通窗口调整不丢失事件。
- Fit day 继续正确恢复默认视野。
- 评估滚动位置保留及组件重建开销。
- 不因优化引入新的布局和交互回归。

**Initial status:** Deferred

---

## M1-R05 — Short Event Readability at Extreme Zoom Levels

- **Severity:** Low–Medium
- **Blocking M1:** No
- **Resolution deadline:** M4 前
- **Location:** `src/renderer/components/DayCalendar.tsx` L38–50；`src/renderer/styles.css` L164–179

**Finding：** 当前最小小时高度为 26px，因此一个 15 分钟事件的理论高度最低只有 6.5px，而短事件字体大小为 11px。

这可能导致极端缩放下事件标题溢出、裁切或无法正常阅读。

现有测试验证了默认场景下的短事件，但未充分覆盖最小缩放、窄窗口和复杂重叠等组合场景。

该问题来自静态代码分析及尺寸计算，尚未通过实际 Electron 操作独立复现。

**Recommendation：** 增加组合场景测试，必要时调整短事件展示策略。不应简单增加所有事件的最低高度，否则可能重新引入相邻事件被错误识别为重叠的问题。

**Acceptance Criteria：**

- 测试 15 分钟短事件在最小缩放、默认缩放和窄窗口下的表现。
- 测试短事件与相邻事件、重叠事件的布局。
- 事件具备可访问的完整信息展示方式。
- 视觉样式不影响实际时间区间及冲突判断。

**Initial status:** Deferred / Requires Reproduction

---

## M1-R06 — Incomplete Runtime Validation

- **Severity:** Low
- **Blocking M1:** No
- **Resolution deadline:** M3 数据层与 IPC 实现时
- **Location:** `src/renderer/hooks/usePlanning.ts` L10–16

**Finding：** 当前时间更新函数仅检查：

```typescript
if (!(startAtMs < endAtMs)) return
```

该检查可以拒绝零时长、负时长和部分非法数字，但没有完整验证时间戳是否为有限数字、事件 ID 是否存在，以及其他数据约束。

M1 中参数主要来自 FullCalendar，因此当前风险有限。未来引入 IPC、数据库、用户编辑和 AI 输入后，不能仅依靠此检查。

**Recommendation：** 在正式业务数据层和信任边界增加 Runtime Validation，必要时使用项目计划中的 Zod Schema。

**Acceptance Criteria：**

- 拒绝 NaN、Infinity 等非法时间戳。
- 拒绝零时长及负时长事件。
- 正确处理不存在的事件 ID。
- 验证必要的 Schema 字段。
- 非法操作不修改现有数据。
- IPC 和数据库写入入口独立执行必要校验。
- 增加对应异常输入测试。

**Initial status:** Deferred to M3

---

## M1-R07 — Requirement Traceability and Specification Inconsistency

- **Severity:** Medium
- **Blocking M1:** Yes
- **Resolution deadline:** M1 正式批准前
- **Location:** `DayFlow_Development_Spec.md`；`docs/superpowers/plans/2026-12-13-dayflow.md`

**Finding：** GitHub 中的开发规格与最新实施计划存在版本差异：

| 内容 | 旧版 Spec | 最新 Plan |
|---|---|---|
| 默认时间轴视野 | 当前时间附近 | 约 07:00–24:00 |
| M2 | SQLite、IPC、CRUD | 周计划与目标 |
| M3 | 编辑器与撤销 | 持久化与撤销 |
| 验收编号 | 旧版验收用例 | 引用 T17、T18、T21 等新版编号 |

此外，独立审查时未能从 GitHub 取得计划引用的 `design/v3/Schedule.png`。

这不是业务逻辑缺陷，但会影响需求可追溯性和未来开发的一致性。

**Recommendation：** 确认正式开发规格版本，将最新规格、实施计划和验收编号同步。保留历史决策，不得为了使现有代码通过验收而擅自降低产品要求。

**Acceptance Criteria：**

- 明确唯一有效的最新开发规格。
- Milestone 定义与 Implementation Plan 一致。
- 所有引用的验收编号均具有对应需求和预期行为。
- 提供原始设计图用于视觉审查。
- 更新相关文档并提交至 GitHub。

**Initial status:** Open / Blocking

---

## Findings Summary

| ID | Severity | M1 Blocking | Resolution Deadline |
|---|---|---|---|
| M1-R01 | Medium | No | M2 |
| M1-R02 | Low | No | M1 收尾或 M2 |
| M1-R03 | Medium | Partial | 基础验证 M1，极端歧义后续 |
| M1-R04 | Low | No | M4 前评估 |
| M1-R05 | Low–Medium | No | M4 前 |
| M1-R06 | Low | No | M3 |
| M1-R07 | Medium | Yes | M1 批准前 |

## 最终复审与作者批准 · 2026-12-14

**Review Decision: APPROVED** · M1 Approved / Completed

独立 Reviewer 最终批准的提交为 [5389e3c06ef52109a252cbd80085414a7db79196](https://github.com/TLzmmmmmmmm/DayFlow/commit/5389e3c06ef52109a252cbd80085414a7db79196)。审查时已核对 GitHub SHA。干净环境实际被测提交 cce458e 至该提交之间的应用源码、测试、依赖及构建配置一致。后续 c711825 仅补充文档和原始设计资产。最终归档以 m1-approved 标签定位。

Reviewer 核对了源码、测试、Git 差异、原始设计图、六张截图和原始执行日志，确认 7 项单测、10 项 Electron E2E（含 M0 回归）通过。Reviewer 未独立运行 Windows 程序。R02 示例迁移、R03 基础 DST 固定 UTC 端点与持续时间及双视图同步、R07 规格和编号追溯通过。当前无阻塞项。

作者接受交付与非阻塞风险。R01 转 M2.1，R03 的重复及缺失本地时间转 M4，R04 与 R05 在 M4 前评估和复现，R06 转 M3。见[复审明细](M1-independent-re-review.md)和[M0 技术债](../acceptance/M0.md#最终复核)。
