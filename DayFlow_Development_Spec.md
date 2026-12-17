# DayFlow — Schedule + Tasks 产品设计与开发文档

| 项目 | 说明 |
|---|---|
| 产品版本 | v0.1.0 MVP（方案 B），正式版 M2，开发分支 M3 持久化测试版 0.1.0-alpha.0 |
| 设计基准 | v3 已通过，三张 PNG 均为 1421 × 941 px |
| 日期 | 2026-12-13 制定，2026-12-14 同步实施计划 |
| 规格效力 | 本文件为当前唯一有效的产品规格。第 9 节对应实施计划，第 10 节定义验收编号。历史版本仅供追溯。 |
| 平台 | Windows 11，个人桌面应用 |
| 优先级 | P0：个人工具，服务于后续学习和求职 |
| 目标 | 从每周待办快速排出明天的日程，并在执行中灵活调整 |

**当前交付状态**　[独立复审记录](docs/reviews/M1-independent-re-review.md)

| 项目 | 状态 |
|---|---|
| M1 | Approved / Completed |
| M1 Implementation | COMPLETED |
| M1 Developer Verification | PASSED |
| M1 Independent Re-review | PASSED |
| M1 Learning | COMPLETED |
| M1 Author Approval | APPROVED · 2026-12-14 |
| M1 Merge | COMPLETED · fast-forward · m1-approved |
| M2 | Approved / Completed · 2026-12-15 |
| M2 Implementation | COMPLETED |
| M2 Developer Verification | PASSED |
| M2 Independent Review | APPROVED |
| M2 Manual Acceptance | PASSED |
| M2 Author Approval | APPROVED |
| M2 Learning | DEFERRED BY PROJECT OWNER |
| M3 | M3.1–M3.5 已实现，标准 Electron、正式打包与独立 Preview 均通过开发回归，历史启动阻塞已在本机解除。[验收记录](docs/acceptance/M3.md) · 2026-12-15 M3 Approved / Completed。独立审查及作者批准 APPROVED，人工验收 PASSED，阻塞项 0。Learning 为 DEFERRED BY PROJECT OWNER。 R07-A 进入 M4.2 跟踪。 |
| M4 | 2026-12-16 [Approved / Completed](docs/acceptance/M4.md)。[独立最终复审](docs/reviews/M4-independent-re-review.md)、人工验收及证据管理通过。Learning DEFERRED BY PROJECT OWNER。 |
| M5 | [v0.1.0 候选交付](docs/reports/M5.md) 功能冻结，等待最终独立验证及作者批准。[验收记录](docs/acceptance/v0.1.0.md) 中 U01 独立复审 APPROVED，人工与跨日期 PASSED，R03 CLOSED。未部署。 |

## 1. 背景与目标

最费时的操作是反复选择起止时间、填写不常用的字段，以及计划变化后逐条修改安排。DayFlow 允许先把当天要做的事情列出来，再根据个人判断安排时间。第一版在本地运行，无需账号和后台服务。

| 内容 | 在哪里查看和编辑 | 记录什么 |
|---|---|---|
| 待办事项 | Tasks 当天清单 ↔ 右侧 To do list | 同一份按天组织的清单，只有事项名称和勾选状态，无时间 |
| 日程事件 | 中央时间轴 ↔ 右侧 Schedule | 同一组事件，包含标题、开始和结束时间 |
| 目标 | Tasks 编辑 → 右侧 Goal 展示 | 目标、步骤及其完成状态，进度由应用计算 |

### 1.1 一周到一天的使用流程

1. **列待办。** 在 Tasks 选择周一至周日中的一天，连续输入事项名称。日期用于选择清单，每条事项都不需要填写时间或时长。
2. **排明天。** 通常在前一晚选择明天，点 `Open schedule` 进入同一天的 Schedule。对照右边的清单，在时间轴拖选时间段并输入事件名称。前一晚没安排时，早晨用同样流程排今天。
3. **随时调整。** 任务提前结束或超时，就拖动事件边缘调整时长。后续安排由用户按实际情况手动调整，应用不自动顺移。
4. **检查遗漏，更新目标。** 查看还有哪些待办未排入时间轴。完成目标中的一步后，在 Tasks 勾选对应步骤，Schedule 右栏同步显示最新进度。

成功标准是断网也能完成上述核心流程。记待办只需输入名称，新建事件只需拖选、输入标题、按 Enter。切换页面或重启后，清单、日程和目标进度均可恢复。

## 2. 范围与优先级

| ID | 功能 | 优先级 | 版本 |
|---|---|---|---|
| F01 | 单日完整时间轴、当前时间线、自由缩放及 Fit day | P0 | v0.1 |
| F02 | 今天、前后一天、小月历、跨周导航、保留选中日期 | P0 | v0.1 |
| F03 | 日程 CRUD、标题必填，分类和备注可选 | P0 | v0.1 |
| F04 | 点击或拖选创建、拖动主体、上下边缘双向调整时长，手动调整后续安排 | P0 | v0.1 |
| F05 | 本地 SQLite 持久化 | P0 | v0.1 |
| F06 | 快捷键、最近一次及会话内多次撤销 | P0 | v0.1 |
| F07 | Windows 安装包、离线运行、重启保留数据 | P0 | v0.1 |
| F08 | 文本快速录入、自然语言多事件草稿、确认后保存 | P1 | v0.1.1 |
| F09 | 冲突预警、当天已安排时长 | P1 | v0.1.1 |
| F10 | 语音转写、七天并排的时间轴、日程复制、重复日程、JSON 导入导出 | P2 | 后续 |
| F11 | Focus timer、白噪音、屏幕使用监测 | P3 | 暂不开发 |
| F12 | 账号、云同步、移动端、Google/Apple Calendar 集成 | P3 | 暂不开发 |
| F13 | Tasks 周计划与 To do list 共用每日清单，无时间字段，连续录入及编辑删除 | P0 | v0.1 |
| F14 | 时间轴和右侧 Schedule 双向同步所有事件 | P0 | v0.1 |
| F15 | 两处清单同步勾选和取消勾选 | P0 | v0.1 |
| F16 | 在 Tasks 编辑目标及等权步骤，手动勾选步骤，自动计算并同步 Goal 进度 | P0 | v0.1 |
| F17 | Insights 统计与复盘 | 后续 | 不计入 MVP |
| F18 | 根据用户选择的清单生成可编辑的建议排程 | 后续 | F08 之后 |

v0.1 独立可用。周计划在 Tasks 中按天列任务，F10 的七天时间轴另行考虑。三张图均已通过视觉评审，首版交付两个工作页面。导航中的 Insights、Settings 图标不额外承诺首版提供完整页面。P1 及后续功能不阻塞 MVP。

## 3. 产品交互

### 3.1 已通过的界面与通用规则

| 页面 | 设计稿 | 用途 |
|---|---|---|
| Schedule | [打开 v3 日程图](design/v3/Schedule.png) | MVP，每日排程和调整 |
| Tasks | [打开 v3 任务图](design/v3/Tasks.png) | MVP，周计划、任务管理和目标编辑 |
| Insights | [打开 v3 统计图](design/v3/Insights.png) | 后续版本，统计口径见 3.6 |

以 `design/v3/` 为准，旧图仅供追溯。参考画布从 1672 × 941 缩窄约 15%，高度不变。1421 × 941 是评审尺寸，窗口可以调整。缩窄时优先收紧留白和弹性列，保留文字、复选框和圆环的正常比例。图中的日期、任务、目标和数字均为示例，不写入新用户数据库。

**定稿后的需求修订。** v3 保留为视觉基准。下列细节以最新确认的规则为准，原图未重绘。

| 原图中的示例 | 实现时的调整 |
|---|---|
| Tasks 的 `Estimate`、`Scheduled`、新增行的时长入口和每天的小时合计 | 全部移除。保留周导航、日期、事项名称、勾选框和条目数 |
| To do list 中的 45m、30m 等时长，且只列出三项 | 移除时长，显示 Tasks 所选日的完整清单，内容多时可滚动 |
| 时间轴有 Lunch，右栏 Schedule 漏列 Lunch | 两处必须包含同一个 Lunch 事件 |
| Tasks 仅展示周计划，Goal 仅展示进度 | Tasks 增加目标与步骤编辑入口，Goal 展示按步骤计算的进度 |

- **视觉。** 深色简约风，深蓝黑背景，紫色选中态，细分隔线，彩色事件块。三页共用左栏、窗口控制和一致的文字层级。
- **语言。** 导航、按钮、日期、提示及错误信息用英文。任务、事件、目标、备注和自然语言输入保留用户的中英文原文。中文输入法组词时，Enter 选词不得误保存。
- **导航。** 左栏依次为 Schedule、Tasks、Insights，下方是周一开头的小月历，左下角为 Settings。同一选中日期贯穿小月历、周计划与时间轴。Today 回到本地今天。查看明天时不显示今天的当前时间线。

### 3.2 Tasks · 周计划与目标

#### 周计划

- 顶部用 `This week`、前后箭头和周日期范围导航。七个日期格按 Mon–Sun 排列，突出所选日。日期只决定正在查看哪一天的清单。
- 标题显示日期、事项数与 `Open schedule`。每行显示勾选框和名称。Tasks 清单及右侧 To do list 均不录入、不保存、不显示预计时长、开始时间、结束时间或排程时间。
- 底部 `Add a task…` 行只填名称。Enter 保存后聚焦下一条。支持修改、删除、勾选、取消勾选和拖动排序。任一处操作都修改同一条记录，另一处同步更新。
- 同一天两处展示全部相同事项，包括已经勾选的事项。切换日期后显示对应日期的清单。点击 `Open schedule` 保留所选日期。清单不会因创建同名事件而少一项。

#### 目标与步骤

在 Tasks 中创建和编辑目标，为每个目标添加、修改或移除完成步骤。完成实际工作后，由用户手动勾选对应步骤，也可以取消勾选。应用随即重算进度，Tasks 和 Schedule 的 Goal 卡片显示相同结果。

- 有 `n` 个步骤且 `n > 0` 时，每步权重为 `1/n`。进度为 `已完成步骤数 ÷ 总步骤数 × 100%`。不按工时加权，不要求用户输入百分比。
- 每次勾选、取消、增删步骤或撤销后，按当前步骤重新计数。中间计算保留原始计数，只在显示时取整，避免三个步骤全部完成时显示 99%。
- 建议尚无步骤时显示 `0%` 和 `Add step`。这是一条空状态显示建议，不计入已完成目标。
- 目标步骤的勾选是首版必需功能，独立于 F15 的普通待办勾选。单纯排入日程、经过计划结束时间或勾选普通待办，都不会替用户勾选目标步骤。

例如「发布个人项目」分成四个步骤，每步占 25%。

| 已完成的步骤 | 完成数 | 进度 |
|---|---|---|
| 尚未开始 | 0/4 | 0% |
| 功能 1 | 1/4 | 25% |
| 再完成功能 2 | 2/4 | 50% |
| 再完成优化前端设计 | 3/4 | 75% |
| 最后完成发布 | 4/4 | 100% |

**入口建议。** 在 Tasks 顶部提供 `Week plan` 和 `Goals` 切换，保留现有周计划的可用宽度。右栏 Goal 的加号和目标行可分别打开 Tasks 中的新建和编辑界面。该入口形式未在 v3 中展示。

### 3.3 Schedule · 单日排程

- **M5-U01 · 视口外事件（2026-12-16 作者批准 A + D，纳入 v0.1.0）。** 以当前日期实际网格与滚动视口为准。事件结束不晚于上边界计入 earlier，开始不早于下边界计入 later。部分可见不计。跨日取当日展示区间，重叠按不同 ID 分计，不重复统计镜像和重复小时专用行。
- 边缘使用水平居中的深紫半透明胶囊、细边框、浅紫 SVG 箭头与英文单复数。无对应事件时消失，不改变网格高度、默认范围或右栏布局。悬停约 400 ms 按时间显示最多五项分类色、时间和标题，超出显示 +N more。隐藏备注正文，离开、滚动、拖动、编辑或换日关闭，与 Notes 预览互斥。
- 单击提示定位该方向最近的隐藏事件，选中并同步两视图。右侧 Schedule 单击或键盘激活选中并定位，完整可见不滚动，部分可见尽量完整展示，过长优先起点。双击仍打开同一编辑器。支持平滑滚动和减少动态效果偏好。定位不写库、不改变日期、缩放或 Undo。
- 滚动、重排、重新挂载、换日、编辑、数据刷新、撤销及重启后自动重新计算。拖动、调时、框选期间暂停提示交互。取消过期定位，保留 M3-R07-B、M4-R04 和 M4-R05 保护。
- **顶部。** 前后一天、英文日期、`Today`、缩小、`Fit day`、放大。默认一屏约 07:00–24:00，可自由缩放、滚动到 00:00。Fit day 恢复默认视野，不改事件时间。整点显示标签，缩放后可显示半小时辅助线。
**M4 人工验收期间的作者批准修订（2026-12-15）**　见[原始反馈整理](docs/reviews/M4-owner-manual-findings.md)。以下要求补充原设计，人工复验仍待完成。

- U01 普通与短事件手柄同轴居中，水平偏差不超过 1 CSS px。有效高度不足以安全区分两端时，隐藏手柄并允许放大或双击编辑。不可改变事件真实区间。
- U02 复用 notes。非空时两处标题旁显示小型 SVG，极短块可隐藏图标。悬停约 400ms 显示标题、起止时间、分类和可换行的纯文本备注，长内容限高，双击查看全文。不得拦截交互，拖动、编辑和换日关闭。清空、撤销与重启保持同步。
- U03 右栏 Schedule、Goal 采用统一圆形、居中 SVG 加号，保留标签与键盘操作。
- U04 日程列表使用对称内边距、分类色条、右对齐时间及圆角高亮。悬停或选择不改变尺寸，长标题截断，备注标记和重复时间偏移可见，不改三模块顺序及宽度。
- 重复小时中无法用普通网格表达的区间，时间轴顶部单列真实起止偏移，可选中及双击。网格主体拖入按首次出现处理并展示规则，手柄调至歧义时间需在编辑器中指定偏移。

- **中央。** 事件块显示图标、标题和起止时间，左缘色条辅助辨认。主体可拖动，选中后显示上下手柄。相邻事件之间保留可见的深色空隙，由块内视觉留白实现。即使两个事件首尾相接，也不改时间、吸附位置或冲突计算。短事件优先展示标题，聚焦或选中后可查看完整时间。
- **右侧。** 自上而下三个独立模块，保留卡片间距。底部状态栏显示保存状态、操作提示和错误。

| 右栏模块 | 内容与操作 |
|---|---|
| To do list | 与 Tasks 共用所选日的完整清单。用加号输入名称，勾选框标记完成，无时间或时长。 |
| Schedule | 按开始时间展示与当天时间轴完全相同的全部事件，包含独立创建的日程。显示分类色、名称与时间。 |
| Goal | 展示目标名称、自动计算的进度百分比和进度条。目标与步骤统一在 Tasks 维护。 |

**事件同步。** 时间轴与右侧 Schedule 是同一组事件的两种视图。可从时间轴或右栏创建、编辑、删除事件。无论从哪个入口创建，包括后续 AI 草稿确认，两处都应立即更新，无需手动刷新。移动、调整时长、跨日修改、删除、撤销及写入失败回滚也须同步。未确认的草稿不进入正式事件列表。

**同步边界。** 在 To do list 新增「买菜」，Tasks 当天清单立即多一项，时间轴不变。若另建 17:00–17:30 的「买菜」事件，时间轴与右栏 Schedule 各显示该事件一次，两处待办清单仍只显示「买菜」和勾选框。修改或删除这个事件不改动清单，不按同名自动关联。例如 v3 的 6 个事件应在右栏 Schedule 全部列出，包括 Lunch。

### 3.4 创建、编辑与撤销

1. 点击空白位置：预填 30 分钟事件；拖选区间：预填选中时长。
2. 弹出紧凑编辑框，自动聚焦标题；可选分类、备注。
3. Enter 保存，Esc 取消；无需额外确认页。保存失败则保留编辑内容并显示原因。
4. 单击选中事件，双击编辑；Delete 删除已选事件；Ctrl+Z 撤销最近已提交的变更。
5. 拖动事件主体：开始与结束时间同时移动相同的时间量，保持原时长。
6. 拖动顶部只改变开始时间。向上延长，向下缩短。例如 09:00–11:00 可改为 08:30–11:00 或 09:30–11:00。
7. 拖动底部只改变结束时间。向下延长，向上缩短。例如 09:00–11:00 可改为 09:00–11:30 或 09:00–10:30。
8. 编辑框允许精确到分钟。拖动时两端不得相遇或交叉，非法区间不提交。改变一个事件不影响其他事件。例如学习提前半小时结束，11:00 的 LeetCode 仍保留原时间，是否提前由用户决定。
9. 移动和边缘拖拽在操作完成后提交一次更新，不每帧写数据库；保存失败则恢复原位置与时长。

| 快捷键 | 操作 |
|---|---|
| Ctrl+Z | 撤销最近一次成功提交的任务、日程、目标或步骤修改，同一次联动只撤销一次 |
| Delete | 删除选中的事件 |
| Enter / Esc | 编辑框保存 / 取消 |

不注册 Ctrl+N 或 Ctrl+K。时间轴和右栏 Schedule 复用事件编辑器，P1 再增加自然语言录入入口。输入框获得焦点时不得抢占文本编辑的 Delete、Ctrl+Z 等快捷键。撤销仅针对当前应用会话，重启不保证保留历史。批量创建作为一次撤销单元。

### 3.5 时间及冲突规则

- 默认按本地时区显示，当前开发测试环境为 America/Los_Angeles；数据库保存 UTC 时间戳。切换系统时区后按新的本地时区显示同一时刻，不保持原墙上时间（以后可增设固定时区）。
- 单日查询使用本地日期起点与次日本地日期起点转换得到的 UTC 范围，不直接加 24 小时；正确处理夏令时的 23/25 小时日。
- 普通事件必须满足 start < end。点击和拖选默认吸附 15 分钟；编辑可按分钟输入。
- 支持跨午夜事件：如 23:00–次日 01:00，应在两个日期分别显示对应片段，而非复制两条记录。
- 手动录入不存在的夏令时本地时间时提示重新选择；重复的本地时间须明确偏移量或提示用户，不能默默改变意图。
- 冲突定义为 `A.start < B.end && B.start < A.end`。首版允许重叠，并排显示以便选中。P1 补充冲突提示。不会因重叠自行移动或删除事件。
- 当天已安排时长：使用事件区间裁剪至当天后求并集长度，重叠只计一次；不是实际专注时间。

### 3.6 Insights · 后续版本

保留 Day、Week、Month 和日期范围切换。顶部展示 Scheduled time、Tasks completed、Completion rate。下方是每天的安排时长柱状图和分类占比环图。计划时间按区间并集计算，完成率来自任务勾选。没有实际计时数据时不展示专注时长。跨分类重叠如何分摊、零任务时完成率如何显示，留到该版本定义。

## 4. 技术选型

| 层 | 技术 | 原因 |
|---|---|---|
| Desktop | Electron | 复用已有 Web 开发经验，Windows 桌面支持 |
| UI | React + TypeScript + Vite | 快速实现响应式交互和类型约束 |
| Calendar | FullCalendar（与所选主版本匹配的 React / TimeGrid / Interaction 组件） | 复用成熟日历交互，避免自行实现拖拽布局 |
| Styling | CSS / Tailwind CSS（可选） | 优先交付，不引入复杂设计系统 |
| Local DB | SQLite + better-sqlite3 | 本地事务、索引和结构化存储 |
| Validation | Zod | 运行时校验 IPC、表单和 AI 数据 |
| Date/Time | Luxon 或等价支持 IANA 时区的库 | 明确时间戳转换与 DST 处理 |
| Testing | Vitest；必要时 Playwright Electron 测试 | 单元、集成、端到端验证 |
| Packaging | electron-builder（Windows NSIS） | 生成本地安装程序 |
| AI（P1） | 可替换的 provider adapter + structured output | 先直连模型，未来替换为 Gateway |
| Voice（P2） | Speech-to-text adapter | 不阻塞文本输入 |

暂不使用 FastAPI、Redis、PostgreSQL、Docker、Kubernetes 或独立 C++ 服务。个人单机日程管理无需这些基础设施。选择兼容的稳定版本并提交 lockfile，不混用 FullCalendar 不同主版本的包名/接口。Windows 原生构建优先于 WSL（避免 native addon 平台不匹配）。

## 5. 系统架构

```mermaid
flowchart TD
    U[User] --> R[React Renderer / Tasks + Schedule]
    R --> P[Preload / typed contextBridge]
    P --> M[Electron Main / IPC handlers]
    M --> S[Planning Service / Validation / Undo]
    S --> D[Tasks + Events + Goals + Steps / SQLite]
    M --> A[Optional AI parser adapter]
    A --> L[LLM API or future Gateway]
    A --> M
```

Renderer 仅负责界面与交互；Preload 暴露白名单类型化接口；Main 负责业务验证、持久化、AI 请求及密钥管理。应用是本地桌面程序，不需要开放 HTTP 端口。AI 接口以后可以通过 HTTP 调用 Gateway，其他部分不需要改动。

### 5.1 安全边界

- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`（如确需例外，先评估并记录原因）。
- 不向 renderer 暴露原始 ipcRenderer、任意文件读写或 shell 执行接口。
- IPC 主进程再次验证输入和调用来源；生产构建只加载本地可信内容，并限制导航和新窗口。
- 模型 API 密钥不进入 renderer bundle，不提交 Git；由 main 使用 OS 安全存储或开发环境变量。不要记录用户日程正文和密钥到默认日志。
- AI 为显式启用的可选功能，发送用户主动输入的文本及必要日期/时区；不默认上传完整日程数据库。
- 数据保存在 Electron `app.getPath('userData')` 下；SQLite 默认不等于加密存储，需明确其本地隐私边界。

## 6. 数据库与接口

### 6.1 初始 Schema（参考，迁移脚本落地时验证）

待办按日历日期归入清单，只记录名称、顺序与是否完成。事件单独记录起止时间。目标保存名称及其步骤，每一步各自记录完成状态。清单、事件和步骤分别使用独立 ID，无需定义一条待办对应几个时间块。

```sql
PRAGMA foreign_keys = ON;
CREATE TABLE tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    plan_date TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
);
CREATE INDEX idx_tasks_day_order ON tasks(plan_date, sort_order);
CREATE TABLE events (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    start_at_ms INTEGER NOT NULL,
    end_at_ms INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'personal',
    notes TEXT NOT NULL DEFAULT '',
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    CHECK (end_at_ms > start_at_ms)
);
CREATE INDEX idx_events_start ON events(start_at_ms);
CREATE TABLE goals (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0)
);
CREATE TABLE goal_steps (
    id TEXT PRIMARY KEY NOT NULL,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    sort_order INTEGER NOT NULL,
    completed_at_ms INTEGER
);
CREATE INDEX idx_goal_steps_order ON goal_steps(goal_id, sort_order);
CREATE VIEW goal_progress AS
SELECT g.id AS goal_id, COUNT(s.id) AS total_steps,
       COUNT(s.completed_at_ms) AS completed_steps
FROM goals AS g LEFT JOIN goal_steps AS s ON s.goal_id = g.id
GROUP BY g.id;
CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value_json TEXT NOT NULL
);
```

时间戳统一为 Unix epoch 毫秒 UTC。`tasks.plan_date` 是清单所属的本地日历日期 `YYYY-MM-DD`，不含具体时刻。`completed` 只表示是否勾选。事件初始分类沿用 study/project/work/health/personal/other，颜色由前端映射。

使用 schema migration（如 `PRAGMA user_version`）管理版本，每次连接启用外键校验，写操作使用事务。UUID 由 main 生成。默认不存储真实日程在 repo，测试使用临时数据库和合成数据。

Tasks 与 To do list 都从 `tasks` 按 `plan_date` 读取，按 `sort_order, id` 排序。时间轴和右栏 Schedule 共用 `events` 范围查询 `WHERE start_at_ms < :range_end AND end_at_ms > :range_start ORDER BY start_at_ms, id`。按事件 ID 更新，同名事件允许共存。跨午夜事件在两个日期各展示对应片段，仍使用原 ID。

目标进度用 `goal_progress` 返回的完成数和总数计算。先处理总数为零的情况。两个页面复用同一计算逻辑，数据库不存储可单独编辑的百分比。

### 6.2 TypeScript 契约（示意）

```ts
type Category = 'study' | 'project' | 'work' | 'health' | 'personal' | 'other';
interface TaskDraft {
  title: string;
  planDate: string;
}
interface Task extends TaskDraft {
  id: string;
  sortOrder: number;
  completed: boolean;
}
interface EventDraft {
  title: string;
  startAtMs: number;
  endAtMs: number;
  category: Category;
  notes: string;
}
interface ScheduleEvent extends EventDraft {
  id: string;
  createdAtMs: number;
  updatedAtMs: number;
}
interface GoalStep {
  id: string;
  goalId: string;
  title: string;
  sortOrder: number;
  completedAtMs: number | null;
}
interface Goal {
  id: string;
  title: string;
  steps: GoalStep[];
}
type Result<T> = { ok: true; data: T } | {
  ok: false; error: { code: string; message: string }
};
```

| IPC channel | 输入 | 输出 |
|---|---|---|
| tasks:list | startDate, endDateExclusive | Result<Task[]> |
| tasks:create | TaskDraft | Result<Task> |
| tasks:update | id, partial TaskDraft | Result<Task> |
| tasks:delete | id | Result<void> |
| tasks:reorder | planDate, orderedIds, expectedIds（操作前有序 ID） | Result<void>，顺序过期时返回 ORDER_CONFLICT |
| tasks:setCompleted | taskId, completed | Result<Task> |
| goals:list | none | Result<Goal[]> |
| goals:create | title | Result<Goal> |
| goals:rename | goalId, title | Result<Goal> |
| goals:delete | goalId, expectedStepIds | Result<void> |
| goals:addStep | goalId, title | Result<Goal> |
| goals:renameStep | goalId, stepId, title | Result<Goal> |
| goals:removeStep | goalId, stepId | Result<Goal> |
| goals:setStepCompleted | goalId, stepId, completed | Result<Goal> |
| events:list | rangeStartMs, rangeEndMs | Result<ScheduleEvent[]> |
| events:create | EventDraft | Result<ScheduleEvent> |
| events:update | id, partial EventDraft, expected? | Result<ScheduleEvent> |
| events:delete | id | Result<void> |
| events:createBatch | EventDraft[] | Result<ScheduleEvent[]> |
| planning:undo | none | Result<void> |
| settings:get / settings:set | key / key,value | Result<value> / Result<void> |
| ai:parseSchedule | text, referenceDate, timeZone | Result<ParseResult> |

### 6.3 一次操作的保存与撤销

- Tasks 与 To do list 对同一个事项 ID 使用同一组任务接口。按清单日期刷新，增删、改名、勾选和排序不写入事件表。
- 时间轴与右栏从同一份事件集合渲染。任一入口提交后刷新受影响的日期，跨日移动需同时处理原日期和新日期。不得为两个视图各写一条记录。
- 更新步骤时校验所属目标，按指定状态勾选或取消，重复提交同一状态不会增加完成数。增删、修改步骤后更新对应目标，其他目标保持不变。
- 更新时校验合并后的完整实体。批量写入和撤销均需原子执行。任一写入失败则整体回滚，恢复相关视图、步骤状态与进度或保留输入供重试。
- 任务、事件、目标、步骤共用会话撤销栈，仅成功提交后记录操作及逆操作所需快照。一次拖动只生成一条撤销记录，切换页面后仍可撤销。撤销本身以事务执行，失败时保留栈顶。可暂不实现 redo。

## 7. AI 辅助录入与排程

### 7.1 优先实现自然语言录入（F08，P1）

用户已给出时间安排时，解析成可编辑的多条日程草稿。v3 首版顶部不放永久 AI 输入框，P1 增加快速文本入口。支持中文、英文及混合输入。

示例：`明天9点到11点学习ML，下午2点健身90分钟，晚上7点做项目3小时。`

流程：文本 → 基准日期及 IANA 时区 → provider adapter → 结构化草稿 → Zod 验证 → 时间冲突检查 → 用户确认/编辑 → batch transaction → 刷新 UI。

模型返回本地日期时间草稿（由确定性代码转换为 UTC）：

```json
{
  "events": [
    {"title":"学习 ML","startLocal":"2026-12-14T09:00","endLocal":"2026-12-14T11:00","category":"study","notes":""},
    {"title":"健身","startLocal":"2026-12-14T14:00","endLocal":"2026-12-14T15:30","category":"health","notes":""},
    {"title":"做项目","startLocal":"2026-12-14T19:00","endLocal":"2026-12-14T22:00","category":"project","notes":""}
  ],
  "clarifications": []
}
```

规则：当前基准日期由代码提供；未指定日期默认当前选中日期；“明天”相对于实际当前本地日期；未指定持续时间可预填 30 分钟并标为假设供确认；含糊的上午/下午、冲突或无法解释的时间必须提示。模型不能直接写库。无网络或解析失败时仍可使用手动编辑。简易语法（如 `09:00-11:00 ML`）可先用确定性解析实现，不依赖 LLM。语音在 P2 加入，仅转写后复用该流程，不自动保存。

### 7.2 后续实现建议排程（F18）

用户可选中待办清单请求一份初始日程。若需要时长信息，在本次排程对话中补充或确认建议，不给待办增加时间字段。草稿允许逐条修改或取消，确认后才批量写入事件表。只向模型提供本次必要的信息，手动排程和调时均无需调用 AI。

## 8. 仓库结构（建议）

```text
dayflow/
├── README.md
├── DayFlow_Development_Spec.md
├── futureDev.md
├── design/v3/{Schedule,Tasks,Insights}.png
├── package.json
├── package-lock.json
├── electron-builder.yml
├── src/
│   ├── main/
│   │   ├── index.ts
│   │   ├── ipc/
│   │   ├── services/planning-service.ts
│   │   ├── db/{connection,migrations,task-repository,event-repository,goal-repository}.ts
│   │   └── ai/{provider,parse-schedule}.ts
│   ├── preload/index.ts
│   ├── renderer/
│   │   ├── pages/{Schedule,Tasks}.tsx
│   │   ├── components/{DayCalendar,EventEditor,WeekPicker,TaskList,ScheduleList,GoalEditor,GoalPanel,DateNavigator}.tsx
│   │   ├── hooks/usePlanning.ts
│   │   └── App.tsx
│   └── shared/{types,schemas,time,conflicts}.ts
├── tests/{unit,integration,e2e}/
└── .gitignore
```

现有工程采用 electron-vite、Electron、React 和 TypeScript。可用脚本见 [package.json](package.json)。M0 已在 Windows x64 验证 better-sqlite3 的预编译模块，当前打包配置跳过原生重编译。变更 Electron 或原生模块后需重新验证兼容性。

## 9. 实施步骤与时间预算

执行时使用 [DayFlow 分阶段开发计划](docs/superpowers/plans/2026-12-13-dayflow.md) 跟踪任务、交付物和验收结果。下表保留阶段概览。

| 阶段 | 任务 | 验证重点 |
|---|---|---|
| M0 | 在现有 Git 仓库中初始化 Electron/React、窗口和试打包 | Windows 下可启动，原生依赖可加载 |
| M1 | 单日排程原型、日期导航、内存事件与缩放 | 默认约 07:00–24:00，6 项双视图同步、事件间隙、移动与双端调时 |
| M2 | Tasks 周计划、每日清单、目标与步骤编辑 | 内存状态跨页面保留，按日期查看清单，勾选步骤后自动重算进度 |
| M3 | 待办、事件和目标持久化，右栏同步 | 清单与事件分别同步，SQLite 事务、异常恢复、跨页撤销 |
| M4 | 编辑器、快捷键、输入法、双向调时 | 手动调整不牵动其他事件，区分待办勾选与目标步骤 |
| M5 | Windows 安装包、离线恢复、最终稳定性 | 作者授权后在正式部署阶段验证断网覆盖升级 |
| M6 | P1 文本解析、预览、冲突提示与时长统计 | 无网络时仍能完整使用 MVP |

阶段与验收主责以[实施计划](docs/superpowers/plans/2026-12-13-dayflow.md)为准。T17、T18 由 M1 主验，T20、T23–T25 由 M2 主验，T19、T22 由 M3 主验，T21 由 M4 主验。M1 先验证 T21 的双端操作，M3 补验重启与撤销，M5 回归首版全流程。

原 9–16h 只覆盖单日日程版本。新的 MVP 需计入周计划、事件同步和目标步骤管理，尚未重新估算。原 P1 的 4–8h 仅作历史参考。优先交付自己可用的版本，控制对 Gateway 开发时间的占用。

## 10. 测试与验收

| ID | 验收用例 | 预期 |
|---|---|---|
| T01 | 创建 09:00–11:00 事件，重启应用 | 事件内容一致 |
| T02 | 拖动事件至 14:00 | 结束时间随移动保持原时长 |
| T03 | 顶部向上拖拽 09:00–11:00 至 08:30 | 变为 08:30–11:00，结束时间不变 |
| T03a | 底部向下拖拽 09:00–11:00 至 11:30 | 变为 09:00–11:30，开始时间不变 |
| T03b | 边缘延长、编辑、删除、依次撤销 | 数据库与界面一致，每次拖拽仅产生一次撤销记录 |
| T03c | 按 Ctrl+N 或 Ctrl+K | 不触发日程创建或快速输入 |
| T04 | 输入空标题或结束早于开始 | 拒绝且无写入 |
| T05 | 09–10 与 10–11、09–11 与 10–12 | 首版前者有视觉间隙且时间连续，后者并排可选。P1 只提示后者冲突 |
| T06 | 23–次日01；DST 23h/25h 日期 | 正确查询并显示，无重复存储 |
| T07 | 模拟 SQLite 写失败 | UI 恢复或保留编辑，显示错误 |
| T08 | P1，AI 返回非法 JSON / 模糊时间 / 网络失败 | 无自动写入，可手动修正或取消 |
| T09 | P1，批量创建中一个草稿非法，或执行批量撤销 | 原子性，不遗留部分事件 |
| T10 | Windows 安装包、断网、关闭重启 | 核心功能可用，数据保留 |
| T11 | 输入框内 Delete/Ctrl+Z | 只操作文本，不误删日程 |
| T12 | P1，09–11 与 10–12 当天已安排时长 | 并集共 3h |
| T13 | 周日晚切换到下周一，连续录入中英文任务，选择 Open schedule | 两页与小月历均指向周一。中文选词不提交，按 Enter 后只生成一项 |
| T14 | 在 Tasks 新增「整理笔记」，在 To do list 新增「买菜」 | 同日两边显示相同的两项，均没有时间和时长输入或列。切换日期清单互不混入 |
| T15 | 从右侧 Schedule 创建 13:00–13:45 的事件，在时间轴移至 15:00，再撤销两次 | 两处同时更新。第一次撤销恢复 13:00，第二次撤销移除该事件，待办不变 |
| T16 | 分别模拟清单、事件和目标步骤写入失败 | 各自对应视图一致回滚，进度保持原值，撤销栈不变 |
| T17 | 缩放、滚动到凌晨、Fit day、切换今天与明天 | 默认约 07:00–24:00，可访问全天，缩放不改时间，当前线仅今天显示 |
| T18 | 对照 v3 在 1421 × 941 及更窄窗口检查 | 英文界面、中文内容可读，时间轴和右栏互不遮挡，相邻块清晰分开 |
| T19 | 在两处清单交替改名、勾选、取消、排序、删除、撤销及重启 | 同日内容、顺序与状态始终一致，不自动修改日程或目标进度 |
| T20 | 按图录入 8 条待办和 6 个事件，包括 Lunch | 两处清单各显示相同 8 项，两处日程各显示相同 6 项。没有重复记录 |
| T21 | 09:00–11:00 分别尝试顶部下拖至 09:30、底部上拖至 10:30 | 仅改变所拖端。拖至零或负时长不写入，后续 11:00 的事件保持原位 |
| T22 | 从时间轴建 Lunch，在右栏改名、跨日调整、删除，再撤销 | 两处按相同 ID 更新，原日期和新日期结果同步，重启后一致 |
| T23 | 在 Tasks 给「发布个人项目」添加四步，逐个勾选，再取消一步 | 两处目标进度依次为 0%、25%、50%、75%、100%、75%，重启后仍为 75% |
| T24 | 已完成 2/4 步，再新增一步，移除该步，撤销移除 | 两处进度由 50% 变为 40%、50%、40%。其他目标不变 |
| T25 | 新建空目标、完成全部 3 步、重复勾选同一步 | 没有除零错误，3/3 显示 100%，重复提交不重复计数 |

### Definition of Done

- P0 功能逐项记录。T10 的安装范围按以下作者决议分阶段执行。P1 用例随 P1 验收。
- README 说明开发启动、构建、存储路径、已知限制及截图；Git 无密钥、私有日程和数据库。
- 2026-12-16 作者调整 M5 验收门槛。真实周期 DEFERRED BY PROJECT OWNER，改为日常持续反馈，不再阻塞批准。性能和效率指标以实测为准。
- 全新 Windows 原版断网安装 DEFERRED BY PROJECT OWNER，须在对外分发前完成。M3 正式版断网覆盖升级 PENDING，获部署授权后先备份程序和数据、验证恢复，再断网升级并重启核对。未执行的项目不可记为通过。

### 可选量化评估（并非已实现成果）

对比原有日历软件，使用同一组 10–20 条任务，测量创建 5 个事件的总耗时、点击/按键数、中位耗时和错误率；单独测量手动创建与 AI 批量创建。建立至少 30–50 条包含中文/英文、相对日期、冲突及跨午夜的自然语言测试集；报告完整事件匹配准确率、歧义识别率、P50/P95 解析延迟及失败案例。个人 N=1 使用数据仅代表个人体验，不宣称普遍用户改善。

## 11. 与未来项目的衔接

保留独立的 AI provider 接口、事件 schema、时间区间工具与验证逻辑。未来接入 Gateway 只替换模型适配器；Nutrition 可以共享输入解析、验证和通用统计工具，但不共享未经授权的个人数据。现阶段无需 monorepo 或统一账户，也不为未来模块提前建设抽象框架。

简历定位：先作为个人效率工具；除非后续完成可量化的 NLP/交互优化、系统级监测或其他技术亮点，否则不占用一页简历的核心项目位置。

## 12. 决策记录与后续事项

**已确认。** Windows 个人工具，首版选 B（Schedule + Tasks）。v3 三张视觉稿均通过，功能修订见 3.1。Insights 后续实现。界面英文、深色、简约，用户内容允许中文。先做自然语言录入，再做建议排程。

### 12.1 首版交互结论

| 主题 | 结论 |
|---|---|
| 清单 | Tasks 和 To do list 共用当天清单，两边都不需要时间或时长。清单按日期组织，事项无需关联时间块。 |
| 事件 | 时间轴和右栏 Schedule 双向同步全部事件，不受创建入口限制。 |
| 边缘拖动 | 上下两端均可延长或缩短，保持另一端不变。 |
| 后续安排 | 用户自行调整。修改一个事件不会自动挪动其他日程，多选平移不作为首版验收要求。 |
| 目标 | Tasks 编辑目标与等权步骤，用户手动更新步骤，应用自动重算进度并更新右栏 Goal。 |

### 12.2 沿用的建议与后续事项

- 沿用 30 分钟点击默认时长、15 分钟吸附、默认分类、允许重叠、会话内撤销、事件以 UTC 保存。首次打开的日期仍可按实际使用反馈调整。
- 事件本身的完成勾选仍以开发成本较低为前提，独立于待办和目标步骤。事件完成后的外观、浅色主题切换和 Insights 励志语录保留在 [后续想法](futureDev.md) 中。
- AI 提供商、预算与语音输入在对应阶段再决定。暂不开发 iOS、云同步或 Focus/Screen Time。
- 2026-12-14，[M0 已批准](docs/acceptance/M0.md)。[M1](docs/acceptance/M1.md) 初审为 Conditional Pass，独立复审已通过技术验收，作者于 2026-12-14 正式批准。[M2 开发验证](docs/acceptance/M2.md)已通过，初审 Conditional Pass，2026-12-15 独立复审和作者批准，含真实 Windows 中文输入法验收。
- 历史方案见 [M0 基线中的单日版规格](https://github.com/TLzmmmmmmmm/DayFlow/blob/6457340092af03afde0977ca56c90bf66a6fd51e/DayFlow_Development_Spec.md)。早期方案定位当前时间附近、仅延长事件，原 M2 计划接入 SQLite。采用方案 B 与 [Schedule v3](design/v3/Schedule.png) 后，默认视野固定约 07:00–24:00，支持双端延长和缩短，M2 验证周计划与目标，M3 再接入持久化。

## 13. 官方参考文档

- Electron Process Model: https://www.electronjs.org/docs/latest/tutorial/process-model
- Electron IPC: https://www.electronjs.org/docs/latest/tutorial/ipc
- Electron Security: https://www.electronjs.org/docs/latest/tutorial/security
- FullCalendar: https://fullcalendar.io/docs
- FullCalendar Dragging & Resizing: https://fullcalendar.io/docs/event-dragging-resizing
- FullCalendar selectable: https://fullcalendar.io/docs/selectable
- electron-builder: https://www.electron.build/docs/

### M4 复审及作者验收追加范围（2026-12-16）

- R05 移动及调整两端须在写事务内核对原始起止时间。冲突时回退并重读双视图，提示重新调整，不产生 Undo。独立的标题、分类、备注修改应保留。
- U05–U06 所有新增待办、目标和步骤输入行统一加号及回车提示。时间轴和右栏共用视觉居中的 Notes 图标。
- U07 作者反馈无法删除目标。Tasks 中删除整个目标前确认名称及步骤数，核对步骤成员及顺序，原子删除目标和步骤。允许取消、失败重试及同一会话一次跨页撤销，不影响同名待办和事件。
- 验证包含延迟确认、独立连接、连续手势、失败回滚、重启和宽窄窗口。U05–U07 已由作者复验通过。

## 验收证据长期规范（M4 归档、M5 起持续适用）

遵循[证据管理规范](docs/evidence-management.md)。每轮提交验证摘要、必要关键图和 [Evidence Manifest](docs/acceptance/evidence-manifest.json)，完整原始记录归档至仓库外并校验独立备份。保留失败与复现材料，测试和批准标准不变。
