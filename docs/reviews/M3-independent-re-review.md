# DayFlow M3 Independent Re-review

Review Commit:
07d44bf9fec6cb9b24c75873606a55750f83c38e

Independent Review Status: CONDITIONAL PASS

## 1. 首轮问题关闭

以下问题已通过独立复审：

- M3-R01 CLOSED
- M3-R02 CLOSED
- M3-R03 CLOSED
- M3-R04 CLOSED
- M3-R05 CLOSED

关联历史问题 M2-R03、M2-R05 可以关闭。

保留以上修复及全部回归测试。

## 2. M3-R06 — Date transition and failed initial read

Severity: Major / Blocking

Independent Reviewer 使用实际 usePlanning、latestOnly、
PlanningService 和 SQLite 适配层复现：

1. 成功加载日期 A。
2. 切换至日期 B。
3. B 首次读取失败，内部 Snapshot 仍属于 A。
4. 在 B 新增任务，SQLite 写入成功。
5. taskSaved 因 task.planDate !== data.day 丢弃确认。
6. 后续读取失败，已保存任务在 UI 中不可见。
7. 用户重新新增，Reload 后出现两条记录。

实际结果：

    visible 0 stored 1
    visible 0 stored 2
    after reload [ 'New', 'New' ]

修复要求：

- 明确区分当前日期已加载、首次加载中、首次加载失败。
- 未加载当前日期时不得静默丢弃成功写入确认。
- 推荐在当前日期没有有效 Snapshot 时暂时禁止任务新增，
  并提供明确的加载或 Reload 提示。
- 也可以采用可靠的按日期 Snapshot 管理方案。
- 不得污染其他日期的数据。
- 保留已有同日写入确认和读取失败保护。
- 不得引入自动重复提交。
- Schedule、Tasks 两个页面均需覆盖。

测试至少包含：

1. Date A loaded -> Date B delayed read.
2. Date A loaded -> Date B failed initial read.
3. 尝试在 B 未加载时新增。
4. 数据读取恢复后检查 UI 和 SQLite 记录数量。
5. 连续切换日期并让旧读取最后返回。
6. 已加载日期成功写入后读取失败的既有回归。

优先使用真实 Electron IPC 与测试页面读取控制。

## 3. M3-R07 — Intermittent event resize failure

Severity: Major / Investigation Required

已核实三次失败：

- 09:30–11:00 实际 09:00–11:00
- 14:00–15:30 实际 14:00–16:00
- 10:00–11:00 实际 10:00–12:00

第三次失败发生于时间轴本身。

请调查：

- tests/e2e/drag.ts
- tests/e2e/drag-preview.spec.ts
- DayCalendar.tsx
- usePlanning.ts
- M3-R02 修复后新增的状态提交与完整刷新时序

要求：

1. 确认 mouse down 实际命中 resize handle。
2. 确认拖动确实开始。
3. 记录 FullCalendar resize 事件是否触发。
4. 核对 IPC 调用次数和参数。
5. 核对数据库最终时间。
6. 核对时间轴和右侧 Schedule。
7. 保留失败 trace、截图及必要时序记录。
8. 正式应用不得暴露测试或故障注入接口。

如果确认是测试自动化问题，仅修复测试。

如果确认是业务问题，修复业务逻辑并补充稳定回归。

不得通过以下方式关闭：

- 删除失败测试。
- 弱化断言。
- 仅增加超时时间。
- 仅依靠重试直到通过。
- 未经证据直接认定测试环境问题。

建议修复后对两个窗口尺寸、上下边缘、连续移动、
重叠事件等关键场景重复至少 10 轮。

## 4. 最终验证

- 保留首轮所有回归测试。
- 保留原始失败证据。
- npm ci
- TypeScript
- ESLint
- Unit Tests
- Production Build
- Electron E2E
- Packaged Preview E2E
- Persistence regression
- Resize repeated regression
- npm audit --omit=dev
- git diff --check

## 5. 交付要求

- 保存本次 Independent Re-review 原始结论。
- 更新 M3 Implementation Report 和 Acceptance Record。
- 提供 R06、R07 的根因、修复方案及验证证据。
- 提供实际被测 SHA 与最终远端 SHA。
- 更新桌面 Preview，保护已有用户数据。
- 不修改 Windows 安全设置。
- 不覆盖 M2 正式版。
- 不合并 main。
- 不建立 m3-approved。
- 不开始 M4。
- 完成后等待 Independent Final Re-review。

当前维持 CONDITIONAL PASS。
