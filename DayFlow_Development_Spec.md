# DayFlow — Schedule + Tasks 产品设计与开发文档

| 项目 | 说明 |
|---|---|
| 产品版本 | v0.1.4 正式基线，v0.1.5 独立预览 |
| 设计基准 | v3 已通过，三张 PNG 均为 1421 × 941 px |
| 日期 | 2026-12-13 制定，2026-12-23 同步版本路线 |
| 规格效力 | 本文件为当前唯一有效的产品规格。第 9 节对应实施计划，第 10 节定义验收编号。历史版本仅供追溯。 |
| 平台 | Windows 11，个人桌面应用 |
| 优先级 | P0：个人工具，服务于后续学习和求职 |
| 目标 | 从每周待办快速排出明天的日程，并在执行中灵活调整 |

**[v0.1.1 验收矩阵](docs/acceptance/v0.1.1.md) · 历史交付状态**　[独立复审记录](docs/reviews/M1-independent-re-review.md)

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
| M5 | [v0.1.0](docs/reports/M5.md) Approved / Completed（2026-12-16）。独立最终核验及作者批准通过。本机正式部署与重启通过，执行结果见[验收记录](docs/acceptance/v0.1.0.md)。 |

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
| F01 | 全天时间轴、08:00–22:00 默认视野和 Fit day、缩放字号 | 当前 | v0.1.1 |
| F02 | 今天、前后一天、小月历、跨周导航、保留选中日期 | P0 | v0.1 |
| F03 | 事件 CRUD、Notes、持久原色与完成。按星期重复已接入 Preview | 分版 | v0.1.2–3 |
| F04 | 点击或拖选创建、拖动主体、上下边缘双向调整时长，手动调整后续安排 | P0 | v0.1 |
| F05 | 本地 SQLite 持久化 | P0 | v0.1 |
| F06 | Delete、文本原生快捷键，无应用撤销或重做 | 当前 | v0.1.1 |
| F07 | Windows 安装包、离线运行、重启保留数据 | P0 | v0.1 |
| F08 | 严格日期和时间格式的多日文本导入 | R2 Preview | v0.1.4 |
| F09 | 并集时长仅 v0.1.2 保留，导入冲突按 Q112 处理 | R2 Preview | v0.1.2 / v0.1.4 |
| F10 | 语音、七天并排、通用文件交换 | 未排期 | 日程文本复制见 F08 |
| F11 | Focus timer、白噪音、屏幕使用监测 | P3 | 暂不开发 |
| F12 | 手机端、OAuth、原生单向及双向日历同步 | 暂缓 | 无后台队列 |
| F13 | Tasks 周计划与 To do list 共用每日清单，无时间字段，连续录入及编辑删除 | P0 | v0.1 |
| F14 | 时间轴和右侧 Schedule 双向同步所有事件 | P0 | v0.1 |
| F15 | 两处清单同步勾选和取消勾选 | P0 | v0.1 |
| F16 | 在 Tasks 编辑目标及等权步骤，手动勾选步骤，自动计算并同步 Goal 进度 | P0 | v0.1 |
| F17 | Insights 整页 | 延期 | 可能取消 |
| F18 | Copy Context 供用户自行选择外部 AI | R2 Preview | v0.1.4 |

v0.1 独立可用。周计划在 Tasks 中按天列任务，F10 的七天时间轴另行考虑。三张图均已通过视觉评审，首版交付两个工作页面。导航中的 Insights、Settings 图标不额外承诺首版提供完整页面。P1 及后续功能不阻塞 MVP。

## 3. 产品交互

### 3.1 已通过的界面与通用规则

| 页面 | 设计稿 | 用途 |
|---|---|---|
| Schedule | [打开 v3 日程图](design/v3/Schedule.png) | MVP，每日排程和调整 |
| Tasks | [打开 v3 任务图](design/v3/Tasks.png) | MVP，周计划、任务管理和目标编辑 |
| Insights | [打开 v3 统计图](design/v3/Insights.png) | 延期，见 3.6 |

以 `design/v3/` 为准，旧图仅供追溯。参考画布从 1672 × 941 缩窄约 15%，高度不变。1421 × 941 是评审尺寸，窗口可以调整。缩窄时优先收紧留白和弹性列，保留文字、复选框和圆环的正常比例。图中的日期、任务、目标和数字均为示例，不写入新用户数据库。

**定稿后的需求修订。** v3 保留为视觉基准。下列细节以最新确认的规则为准，原图未重绘。

| 原图中的示例 | 实现时的调整 |
|---|---|
| Tasks 的 `Estimate`、`Scheduled`、新增行的时长入口和每天的小时合计 | 全部移除。保留周导航、日期、事项名称、勾选框和条目数 |
| To do list 中的 45m、30m 等时长，且只列出三项 | 移除时长，显示 Tasks 所选日的完整清单，内容多时可滚动 |
| 时间轴有 Lunch，右栏 Schedule 漏列 Lunch | 两处必须包含同一个 Lunch 事件 |
| Tasks 仅展示周计划，Goal 仅展示进度 | Tasks 增加目标与步骤编辑入口，Goal 展示按步骤计算的进度 |

- **视觉。** 深色简约风，深蓝黑背景，紫色选中态，细分隔线，彩色事件块。三页共用左栏、窗口控制和一致的文字层级。
- **语言。** 导航、按钮、日期、提示及错误信息用英文。任务、事件、目标、备注和导入标题保留用户的中英文原文。中文输入法组词时，Enter 选词不得误保存。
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
- 每次勾选、取消、增删步骤后，按当前步骤重新计数。中间计算保留原始计数，只在显示时取整，避免三个步骤全部完成时显示 99%。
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
- 边缘使用水平居中的深紫半透明胶囊、细边框、浅紫 SVG 箭头与英文单复数。无对应事件时消失，不改变网格高度、默认范围或右栏布局。悬停约 400 ms 按时间显示最多五项事件色、时间和标题，超出显示 +N more。隐藏备注正文，离开、滚动、拖动、编辑或换日关闭，与 Notes 预览互斥。
- 单击提示定位该方向最近的隐藏事件，选中并同步两视图。右侧 Schedule 单击或键盘激活选中并定位，完整可见不滚动，部分可见尽量完整展示，过长优先起点。双击仍打开同一编辑器。支持平滑滚动和减少动态效果偏好。定位不写库、不改变日期、缩放。
- 滚动、重排、重新挂载、换日、编辑、数据刷新及重启后自动重新计算。拖动、调时、框选期间暂停提示交互。取消过期定位，保留 M3-R07-B、M4-R04 和 M4-R05 保护。
- **顶部。** 前后一天、英文日期、`Today`、缩小、`Fit day`、放大。默认一屏约 08:00–22:00，可自由缩放、滚动到 00:00。Fit day 恢复默认视野，不改事件时间。整点显示标签，缩放后可显示半小时辅助线。
**M4 人工验收期间的作者批准修订（2026-12-15）**　见[原始反馈整理](docs/reviews/M4-owner-manual-findings.md)。以下要求补充原设计，人工复验仍待完成。

- U01 普通与短事件手柄同轴居中，水平偏差不超过 1 CSS px。有效高度不足以安全区分两端时，隐藏手柄并允许放大或双击编辑。不可改变事件真实区间。
- U02 复用 notes。非空时两处标题旁显示小型 SVG，极短块可隐藏图标。悬停约 400ms 显示标题、起止时间和可换行的纯文本备注，长内容限高，双击查看全文。不得拦截交互，拖动、编辑和换日关闭。清空与重启保持同步。
- U03 右栏 Schedule、Goal 采用统一圆形、居中 SVG 加号，保留标签与键盘操作。
- U04 日程列表使用对称内边距、事件色条、右对齐时间及圆角高亮。悬停或选择不改变尺寸，长标题截断，备注标记和跨日标记可见，不改三模块顺序及宽度。
- 跨日标记显示结束日相对起始日的 +Nd。只有真实起点和终点可调整，日期裁剪边不显示手柄。

- **中央。** 事件块显示图标、标题和起止时间，左缘色条辅助辨认。主体可拖动，选中后显示上下手柄。相邻事件之间保留可见的深色空隙，由块内视觉留白实现。即使两个事件首尾相接，也不改时间、吸附位置或冲突计算。短事件优先展示标题，聚焦或选中后可查看完整时间。
- **右侧。** 自上而下三个独立模块，保留卡片间距。底部状态栏显示保存状态、操作提示和错误。

| 右栏模块 | 内容与操作 |
|---|---|
| To do list | 与 Tasks 共用所选日的完整清单。用加号输入名称，勾选框标记完成，无时间或时长。 |
| Schedule | 按开始时间展示与当天时间轴完全相同的全部事件，包含独立创建的日程。显示事件色、名称与时间。 |
| Goal | 展示目标名称、自动计算的进度百分比和进度条。目标与步骤统一在 Tasks 维护。 |

时间轴和右栏共享一组事件。两处创建、移动、调时、跨日、删除、写失败恢复均同步。

**同步边界。** 在 To do list 新增「买菜」，Tasks 当天清单立即多一项，时间轴不变。若另建 17:00–17:30 的「买菜」事件，时间轴与右栏 Schedule 各显示该事件一次，两处待办清单仍只显示「买菜」和勾选框。修改或删除这个事件不改动清单，不按同名自动关联。例如 v3 的 6 个事件应在右栏 Schedule 全部列出，包括 Lunch。

### 3.4 创建、编辑与删除

1. 点击空白位置：预填 30 分钟事件；拖选区间：预填选中时长。
2. 弹出紧凑编辑框，自动聚焦标题；备注可选。
3. Enter 保存，Esc 取消；无需额外确认页。保存失败则保留编辑内容并显示原因。
4. 单击选中，双击编辑。普通事件、任务、步骤直接删除，删除目标确认名称和步骤数。
5. 拖动事件主体：开始与结束时间同时移动相同的时间量，保持原时长。
6. 拖动顶部只改变开始时间。向上延长，向下缩短。例如 09:00–11:00 可改为 08:30–11:00 或 09:30–11:00。
7. 拖动底部只改变结束时间。向下延长，向上缩短。例如 09:00–11:00 可改为 09:00–11:30 或 09:00–10:30。
8. 编辑框允许精确到分钟。拖动时两端不得相遇或交叉，非法区间不提交。改变一个事件不影响其他事件。例如学习提前半小时结束，11:00 的 LeetCode 仍保留原时间，是否提前由用户决定。
9. 移动和边缘拖拽在操作完成后提交一次更新，不每帧写数据库；保存失败则恢复原位置与时长。

| 快捷键 | 操作 |
|---|---|
| Ctrl+Z / Ctrl+Y | 仅在编辑文本时由原生控件处理 |
| Delete | 删除选中的事件 |
| Enter / Esc | 编辑框保存 / 取消 |

Ctrl+N 无动作，Ctrl+K 仅在 v0.1.4 Schedule 的非编辑状态打开 Quick Input。保持中文输入法和弹窗隔离。仅中央时间轴事件块按每级 1.1 倍连续缩放，标题和时间基准分别为 14px 和 12px。按真实片段宽高和字形上下沿保留留白，优先标题，空间不足时收起图标和时间，最小可读标题无法容纳时退化为色块。Notes 与字形居中。保留键盘访问和双端手柄。

### 3.5 时间及冲突规则（v0.1.2）

- 公历日序以 1970-01-01 为零，乘 1440 加日内分钟。计划日期和钟表值跨区不变，系统本地时钟只决定 Today、当前线与顺延目标。
- 每日固定 96 格。查询半开区间，午夜终点归前一日。Q52 允许超过 24 小时，不设 31 天限制。日片段共用一个 ID、备注、原色和完成值，移动保持总长，编辑和删除作用于整条记录。
- 普通事件必须满足 start < end。点击和拖选默认吸附 15 分钟；编辑可按分钟输入。
- 支持跨午夜事件：如 23:00–次日 01:00，应在两个日期分别显示对应片段，而非复制两条记录。
- 春季可选 02:30，秋季只有一个 01:30。01:00 至 04:00 总是 180 分钟。
- 冲突定义为 `A.start < B.end && B.start < A.end`。首版允许重叠，并排显示以便选中。v0.1.4 仅导入询问冲突。不会因重叠自行移动或删除事件。
- v0.1.2 历史统计（v0.1.3 已移除）使用事件区间裁剪至当天后求并集长度，重叠只计一次；不是实际专注时间。

### 3.6 Insights · 延期

Insights 延期，可能取消。日计划时长独立进入 Schedule。

## 4. 技术选型

| 层 | 技术 | 原因 |
|---|---|---|
| Desktop | Electron | 复用已有 Web 开发经验，Windows 桌面支持 |
| UI | React + TypeScript + Vite | 快速实现响应式交互和类型约束 |
| Calendar | FullCalendar（与所选主版本匹配的 React / TimeGrid / Interaction 组件） | 复用成熟日历交互，避免自行实现拖拽布局 |
| Styling | CSS / Tailwind CSS（可选） | 优先交付，不引入复杂设计系统 |
| Local DB | SQLite + better-sqlite3 | 本地事务、索引和结构化存储 |
| Validation | Zod | 运行时校验 IPC、表单和导入数据 |
| Date/Time | civil.ts 与 FullCalendar UTC 布局坐标 | 固定计划分钟，真实毫秒仅供审计等用途 |
| Testing | Vitest；必要时 Playwright Electron 测试 | 单元、集成、端到端验证 |
| Packaging | electron-builder（Windows NSIS） | 生成本地安装程序 |
| Voice（P2） | Speech-to-text adapter | 不阻塞文本输入 |

暂不使用 FastAPI、Redis、PostgreSQL、Docker、Kubernetes 或独立 C++ 服务。个人单机日程管理无需这些基础设施。选择兼容的稳定版本并提交 lockfile，不混用 FullCalendar 不同主版本的包名/接口。Windows 原生构建优先于 WSL（避免 native addon 平台不匹配）。

## 5. 系统架构

```mermaid
flowchart TD
    U[User] --> R[React Renderer / Tasks + Schedule]
    R --> P[Preload / typed contextBridge]
    P --> M[Electron Main / IPC handlers]
    M --> S[Planning Service / Validation / Transaction]
    S --> D[Tasks + Events + Goals + Steps / SQLite]
    A --> M
```

Renderer 负责交互，Preload 暴露白名单，Main 校验发送者及参数，独占本地持久化。禁止在日志中记录私人内容。

### 5.1 安全边界

- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`（如确需例外，先评估并记录原因）。
- 不向 renderer 暴露原始 ipcRenderer、任意文件读写或 shell 执行接口。
- IPC 主进程再次验证输入和调用来源；生产构建只加载本地可信内容，并限制导航和新窗口。
- 数据保存在 Electron `app.getPath('userData')` 下；SQLite 默认不等于加密存储，需明确其本地隐私边界。

## 6. 数据库与接口

### 6.1 Schema V2

仅 dayflow-v2.sqlite。新建空库在立即事务内写入结构及 user_version=2，重开验证定义、完整性和外键。异常关闭并提示保留现场，不清空重建。以 [建表定义](src/main/db/migrations.ts) 为准。

待办保留 original_date 和 plan_date，前者取首次所选日期。事件用整数 start_min、end_min、color_key 0–11、completed 0/1、标题、备注、ID 和审计毫秒。保留 goals、goal_steps、settings 和 goal_progress。

使用 schema migration（如 `PRAGMA user_version`）管理版本，每次连接启用外键校验，写操作使用事务。UUID 由 main 生成。默认不存储真实日程在 repo，测试使用临时数据库和合成数据。

Tasks 与 To do list 共用当日手动顺序。普通任务以 `sort_order, id` 为基础，混排时结合重复实例和 `task_order`，显示遵循 F115-01。时间轴和右栏 Schedule 共用 `events` 范围查询 `WHERE start_min < :range_end AND end_min > :range_start ORDER BY start_min, id`。按事件 ID 更新，同名事件允许共存。跨午夜事件在两个日期各展示对应片段，仍使用原 ID。

目标进度用 `goal_progress` 返回的完成数和总数计算。先处理总数为零的情况。两个页面复用同一计算逻辑，数据库不存储可单独编辑的百分比。

### 6.2 TypeScript 契约（示意）

```ts
interface TaskDraft {
  title: string;
  planDate: string;
}
interface Task extends TaskDraft {
  originalDate: string;
  id: string;
  sortOrder: number;
  completed: boolean;
}
interface EventDraft {
  title: string;
  startMin: number;
  endMin: number;
  notes: string;
}
interface ScheduleEvent extends EventDraft {
  colorKey: number;
  completed: boolean;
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
| tasks:rollover | 无 | 移动结果 |
| tasks:list | startDate, endDateExclusive | Result<Task[]> |
| tasks:create | TaskDraft | Result<Task> |
| tasks:update | id, 标题补丁 | Result<Task> |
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
| events:list | startMin, endMin | Result<ScheduleEvent[]> |
| events:create | EventDraft | Result<ScheduleEvent> |
| events:update | id, 事件补丁, expected（完成必传旧值） | Result<ScheduleEvent> |
| events:delete | id | Result<void> |
| settings:get / settings:set | key / key,value | Result<value> / Result<void> |

### 6.3 持久化与恢复

PlanningService.write 使用立即事务。校验受影响行数、字段期望值、排序及目标步骤。写失败保留草稿或恢复显示，提交成功而重读失败时保留已确认数据。v0.1.1 保持 Schema v1，不提供应用级历史。

## 7. 版本契约（v0.1.4 正式，v0.1.5 隔离 Preview）

### v0.1.5 · 任务分组与操作区

- F115-01 同一天的未完成任务在前，已完成任务在后。普通、顺延和重复实例共享该规则。各组沿用手动顺序，勾选不改排序。组内拖动仅重排本组占用的位置，另一组位置不变。取消完成时按最新手动位置归组。跨组拖动无效，写事务复核分组。仅同日同一批任务完成状态变化时做 180 ms 缓出位移，尊重减少动态效果设置。
- F115-02 标题、顺延提示、Repeat、删除从左到右排列。长标题省略，保留完整可编辑文本。普通任务悬停或聚焦显示转换入口，重复实例保持高亮。

### v0.1.2

F112-01 至 07。按起始日统计相交记录原色，含已完成记录。12 个非绿色中优先最少使用，再避开相邻与重叠，同分随机。保存不重抽。仅右栏独立复选框可以切换事件完成，明确目标和旧值。完成后两视图变绿，取消恢复原色。完成仍可编辑移动删除，无自动完成或完成时间。Scheduled Time 裁剪合并所有事件，含完成项，空日 0，最多 24 小时，加载失败显示破折号。

### Q53–Q63 · 任务与数据决策

按本轮授权合并记录。授权逐号标明了 Q59、Q63，其余按行为归组。

- Q53–Q58、Q60–Q62。启动、跨日、恢复和重新聚焦时，由主进程取系统当地今天。单次事务移动所有过去未完成任务，今天清单在前，按原计划日、顺序、ID 追加。只改计划日和顺序，同名保留，不复制。首次所选日期永久保留。两处清单在标题右侧显示浅紫回转箭头，完成后仍可悬停或聚焦查看原日期和公历日差。无开关、弹窗、估时、次数或历史副本。事件、目标和步骤均不参与。
- Q59 C。仅 v0.1.1 → v0.1.2 使用全新空库，不自动转换或导入旧业务数据。V2 起长期保留并保护性迁移。正式切换已获批准（2026-12-24），关程序、备份整个旧目录含伴随文件、验证恢复后才能启用新文件。故障保留两套数据，旧程序只配旧库。
- Q63 C。原本查看今天才跟随新今天。浏览其他日期保持选择。输入、组词、编辑、拖动和待确认写入结束后重新核对。

### v0.1.3 · 正式批准

**Q64–Q67**　Schedule 页移除 Scheduled Time。To do list、Schedule、Goal 分别滚动，固定标题、加号和输入框。剩余高度以 30 / 45 / 25 分配，短列表让出空间，极小窗口可外滚。单击时间轴事件时只在右栏对应行不完整可见时滚到最近边界，再次点击同一事件也生效。换日重置前两块，Goal 保持滚动位置。

**Q68–Q72**　Only once 与 Mo–Su 常驻，清空即单次。新系列从保存日期起第一个匹配日开始。普通事件转系列按保存后的开始日判断。匹配时首个实例继承原完成状态，不匹配时保留原日普通事件，并提示 Keep this event and repeat on selected days. 系列沿用原色、标题、Notes 及完整时长。选择星期不提供截止日或范围编辑。

实例以系列 ID 和原发生日期唯一定位，跨午夜片段共用身份。编辑器只读展示星期。勾选、取消和未变保存保留系列关系。改名、修改 Notes、移动或调时只排除本次并保存独立项，原色和完成状态保留。删除独立项不复活原次。Delete event 只排除所选实例。停止需明确确认，草稿未处理时阻止停止。

**Q73–Q76**　以主进程当地今天和原发生日确定停止边界。从历史操作保留今天前的所有有效实例，从今天或未来操作保留至所选次，之后移除未完成实例。未来已完成和独立修改保留，已排除不恢复。保留下来的完成项取消勾选仍保留。确认期间跨日要重新确认。允许不同事件或同系列各次重叠。两视图共用循环标记与规则提示，极短事件优先标题和操作空间。

**Q77 A · 允许继续提前停止**　系列已有停止边界时，只有新边界严格早于旧边界才显示可用的 Stop repeating。相等、延长和恢复一律拒绝。所选原发生日的次日零点与主进程今天零点取较晚者。确认期间若跨日，重新核对范围和文案。已保全的未来完成项即使随后取消完成，再次缩短时也保留。已排除项不复活。沿用 Schema 3，不提供范围编辑。

**Q78 A · 相对查看日**　右栏、时间轴、边缘隐藏事件列表、底部选中时间和无障碍文本均以查看日期为零点，各端分别标注过去 −Nd、当天无后缀、未来 +Nd。恰好次日零点结束也标 +1d，仍只归入半开区间相交的日子。跨日事件即使没有 Notes，悬停也显示完整起止日期、时间，并按需合并星期规则和 Notes。编辑器及 Moving 提示沿用完整日期时间。窄日程行允许标题与时间上下排列。

**存储**　沿用 dayflow-v2.sqlite，从 Schema 2 增量升级至 3。完整时长向前回查，按半开区间展开。停止、排除与转换受立即事务保护。仅在隔离库验证。详见[验收矩阵](docs/acceptance/v0.1.3.md)。

### v0.1.4 · Quick Input 与 Copy Context

**Q79–Q109 与精简菜单**　导航移除 Insights。Schedule 的 Quick Input 支持 Ctrl+K，Tasks 仅能使用 Copy Context。窄窗复用横向导航。弹窗、输入焦点和中文组词不触发全局导入快捷键。

**输入**　查看日期预填并全选，原始批次最多 100 条。按 YYYY-MM-DD 分组，每组至少一行 HH:MM-HH:MM[+N] Title。固定日历分钟，+N 为正数的跨日数。09:00-16:00+2 为 55 小时。支持空行、单数字小时、常用横线、全角冒号及分隔空格。仅规范化前缀，保留标题内部字符。遇到非法行、未明确的跨日、越界、外部状态词或超量，整批拒绝并保留原始行号。仅新增普通事件，未完成、空备注。原文有草稿时退出需确认。无冲突直接提交，成功后显示新增、重复、主动跳过数量，保持查看日期。

**Q110 B**　原开始日同名异时与半开区间重叠分别判断。先按完整起止分钟、去两端空白且仅忽略 ASCII 字母大小写的标题匹配已有事件和前面已接受项。忽略颜色、完成及 Notes。跳过项不参与后续去重。若输入两条相同 Study 且都与 Meeting 重叠，首条选 Skip 后第二条仍需决定。Q112 A 首次显示全部独立冲突，依赖未决项时列出依赖行号。每行显示准确总数，每页最多十对，逐对列明原因与重叠分钟。改选前项按原顺序重算，仅保留快照、行号和已接受冲突依据仍有效的决定，无默认决定，Back 返回原文。用户决策期间不持锁。主进程重验原文，在单一立即事务重新查询普通事件、有效重复实例和独立例外，快照不符则停止并重比。逐条取色，任一失败全批回滚。

**复制**　下拉仅 AI Planning、Google Calendar、AI Analysis。无默认用途，不记忆选择。默认日期分别为查看日、查看日、包含查看日的过去七日。另有未来七日及自定闭区间，均以查看日为锚点。日程以半开区间相交筛选，跨入保留完整起止，每个有效实例一次。默认不含 Notes，重新打开关闭勾选。只在显式点击后写入英文 Prompt。用户字段保留语言，JSON 转义且不递归解析。Quick Input 的 Import Schedule 展开后独立选范围，Copy prompt 仅复制固定指令与日期，不携带本地记录。无联网、自动读剪贴板或日历写入。

**Q111**　Planning 只包含计划日范围内未完成任务、当前未完成目标及其未完成步骤，附加已保存偏好。范围延及未来时，今日未完成且未列入的待办单列候选，按 ID 去重。Google Calendar 仅含日程，不传完成标记、任务、目标、偏好。Analysis 包含完成状态、待办原始日期、当前目标与步骤，不推测实际耗时或历史进度。R2 使用 Schema 3，偏好使用 settings 的 personalPlanningPreferences。详见[R2 验收矩阵](docs/acceptance/v0.1.4-R2.md)。

**R01、Q113 A**　结束时刻后首个非空字符为 + 时，必须提供正整数天数及非空标题，禁止退回普通标题解析。标题内部可用 C++。导入比较及上下文工具最多处理 20,000 条相关记录，超量提示缩小范围。常规视图不套此限制。停止边界按原开始时间排他，另取边界起保全的 done/open 实例及相交跨入片段。

**Q114–117**　拖动偏差继续调查。四个导航入口共享文字和图标列样式。Quick Input 使用 Date、Event 两行及独立说明。四套英文模板及共用格式见 [Prompt 快照](tests/fixtures/prompts.json)。仅保留 Planning 偏好，暂缓 Settings 和完整模板编辑器。

**U06–07**　现有弹窗标题以整个外框水平居中，已有关闭按钮保留右上位置。正文及普通页面不跟随。Discard draft? 宽 360px，最多 92vw，说明和按钮组居中。默认聚焦紫色 Keep editing，柔红色 Discard 才丢弃。Esc、× 和 Keep editing 均返回原视图，保留原文和当前冲突决定。见 [R3 验收](docs/acceptance/v0.1.4-R3.md)。

### v0.1.4-R4 · Q118–142（Q136 取消）

以下更新覆盖早期版本对范围编辑、普通任务顺延和上下文的限制。R3 的独立复审与作者验收已通过，R4 待验。

- Q118–121、137–138。保存前默认 This event。今天或未来的有效系列可选 This and following events，以原开始日 D 切分。后续模式可改标题、Notes、钟点、时长及非空星期，日期保持 D。调整星期后需还原才能切回仅本次。若排除 D，未受保护的当次消失，下个匹配日生效。跨入 D 的旧片段不受影响。保留颜色、过去、已完成、独立修改、删除排除和此前保全后取消完成者，停止上界不延长。拖动和 Resize 仅本次。无 All events。
- Q122–127、131–135、139–142。任务按系列与原发生日标识，同名允许，无备注。双视图共用添加区和循环图标，可选每日或非空星期。默认重复任务按创建顺序在前，普通任务按既有顺序在后。可按日混排。转换要求今天或未来且包含计划日，继承原始日期和完成状态。未来独立，默认未完成。编辑和停止按原日，任务可改本次、改本次及后续、删除本次或停止，过去只允许本次编辑。停止保留当次、历史及保护项，可再次提前。无截止日控件。
- Q136 已取消。不存在重复任务转普通任务的命令。单次改名和保全实例仍由重复表管理，永不进入普通顺延。Schema 4 增量升级见 [R4 报告](docs/reports/v0.1.4-R4.md)。
- Q128–130。Quick Input 保持普通事件新增。Planning 和 Analysis 按有效实例附带规则与完成状态。Planning 单列 completedRecurringTasks，今日候选按 ID 去重。普通已完成任务仍从 Planning 排除。Calendar 只含事件实例。遵循 Notes 授权和 Planning 偏好隔离，工具合计上限 20,000。规则与业务数据不进入 Import Schedule 读取指令。

### v0.1.4-R5 · Q143–145

- Q143 A。按标题去首尾空白、备注统一换行、开始与结束分钟和星期集合判断实际变化。未改或改后还原直接关闭，主进程独立防止无变化写入。无变化不询问范围。
- Q144 A。事件保全记录和停止后保留的实例、任务单次例外及保全状态只可单次编辑。取消完成不重获后续编辑权限。普通勾选完成仍可改后续，保留其本次内容。合法停止、完成与删除行为延续。
- Q145 C。后续编辑有实际变化且存在停止上界前的下一规则时，以原开始日 D 和下一生效日 N 决定范围。Until next change 仅覆盖 [D,N)，All following 从 D 替换后续规则。都不延长停止上界。弹窗显示 N、选择结果与空匹配提示，默认聚焦限定范围。取消、Esc 和关闭返回原草稿。提交在立即事务中重查身份、日期、版本、边界和旧值，过期拒绝。
- 普通任务行不再使用循环图标。鼠标悬停、键盘聚焦或触屏下保留 Repeat 文字入口。重复任务行保留高亮图标，新建任务的循环控制保持独立。参阅 [R5 矩阵](docs/acceptance/v0.1.4-R5.md)。

### v0.1.4-R6 · Q148–157

- 事件与任务共用可选的 Repeat ends。截止日包含当日，以原始开始日为准，不剪短跨日片段。新建或转换时可选首次匹配日或之后的任意有效日期。空白表示无限。Schema 4 以次日零点或 NULL 表示上界，Stop repeating 继续只提前。
- 常规实例可独立设置 End date，包括历史实例，但历史内容仍不可向后修改。保全项仅能操作单次。Series ends 列出全部系列，即使没有可见常规实例。未保存的内容须先处理。禁止将截止日提前到今天之前。延长或清空依原日期连续恢复，提前显示将恢复的历史区间，恢复的任务不顺延。
- 仅改边界不重建规则。All following 的范围止于现有截止日，Until next change 止于下一有效规则之前。隐藏段按原日期恢复，原段跨越边界而没有新段时沿用已修改内容。保留完成、取消完成后的保全身份、单次例外及删除。参阅 [R6 验收矩阵](docs/acceptance/v0.1.4-R6.md)。
- AI Planning 和 AI Analysis 的重复项输出 repeatEndDate（YYYY-MM-DD 或 null），涵盖已完成任务与今日候选。普通项不添加系列元数据。Google Calendar 仍仅输出指定范围内的事件实例。

### v0.1.4-R7 · V114-R07

新建和编辑有限结束日期均以首次有效规则发生日为下限，允许等于当天。按原始起日及各规则段的生效顺序匹配星期，下一段起日不属于上一段。首段在其有效区间内没有匹配日时继续找后续段。既有停止边界、删除排除和保全项不改变这个下限。若支持日期内无任何匹配，则只允许清空或保留原值。仍保护历史，不可将边界提前到今天之前。详见 [R7 验收矩阵](docs/acceptance/v0.1.4-R7.md)。

## 8. 仓库结构（节选）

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
│   │   └── db/{connection,migrations,task-repository,event-repository,goal-repository}.ts
│   ├── preload/index.ts
│   ├── renderer/
│   │   ├── pages/{Schedule,Tasks}.tsx
│   │   ├── components/{DayCalendar,EventEditor,WeekPicker,TaskList,ScheduleList,GoalEditor,GoalPanel,DateNavigator}.tsx
│   │   ├── hooks/usePlanning.ts
│   │   └── App.tsx
│   └── shared/{types,schemas,time,schedule,progress}.ts
├── tests/{unit,db,e2e}/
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
| M5 | Windows 安装包、离线恢复、最终稳定性 | 本机断网覆盖及重启已验证 |
| v0.1.1 正式 | 桌面、图标、可读性、移除应用历史 | 先验证独立立即事务，再移除历史。首装和从 0.1.0 首次升级补建桌面入口，后续升级保留用户选择 |
| v0.1.2 正式 | 固定钟表、新 V2、原色、事件完成、Scheduled Time、待办顺延 | 旧库保护、96 格、并集、并发与跨日，复审及人工验收通过 |
| v0.1.3 正式 | 右栏独立滚动、移除统计、按星期重复 | Schema 3 增量升级、单次例外、停止保全及跨日重叠 |
| v0.1.5 Preview | F115-01、F115-02 | [验收矩阵](docs/acceptance/v0.1.5.md) |
| v0.1.4 正式 | 系列结束日期、系列编辑、重复任务、Quick Input、Copy Context | 统一实例查询、Q110 B、Q111、三用途与隐私保护 |

阶段与验收主责以[实施计划](docs/superpowers/plans/2026-12-13-dayflow.md)为准。T17、T18 由 M1 主验，T20、T23–T25 由 M2 主验，T19、T22 由 M3 主验，T21 由 M4 主验。M1 先验证 T21 的双端操作，M3 补验重启与撤销，M5 回归首版全流程。

原 9–16h 只覆盖单日日程版本。新的 MVP 需计入周计划、事件同步和目标步骤管理，尚未重新估算。原 P1 的 4–8h 仅作历史参考。优先交付自己可用的版本。

## 10. 测试与验收

| ID | 验收用例 | 预期 |
|---|---|---|
| T01 | 创建 09:00–11:00 事件，重启应用 | 事件内容一致 |
| T02 | 拖动事件至 14:00 | 结束时间随移动保持原时长 |
| T03 | 顶部向上拖拽 09:00–11:00 至 08:30 | 变为 08:30–11:00，结束时间不变 |
| T03a | 底部向下拖拽 09:00–11:00 至 11:30 | 变为 09:00–11:30，开始时间不变 |
| T03b | 延长、编辑、删除 | 每次有效手势只写一次，双视图和数据库一致 |
| T03c | Ctrl+N / Ctrl+K | 前者无动作，后者仅从 v0.1.4 打开 Quick Input |
| T04 | 输入空标题或结束早于开始 | 拒绝且无写入 |
| T05 | 相邻、重叠、同名异时 | 保留并排和独立选择。v0.1.4 只对导入冲突提问 |
| T06 | 跨午夜及 DST | v0.1.1 验证旧 23/25 小时日。v0.1.2 每天 1440 分钟、02:30 可建、01:30 唯一 |
| T07 | 模拟 SQLite 写失败 | UI 恢复或保留编辑，显示错误 |
| T08 | v0.1.4 非法文本 | 整批拒绝，保留原文，指出原始行号及原因 |
| T09 | v0.1.4 导入中止、过期、注入第七条失败 | 零部分写入，过期重新比较，重试去重 |
| T10 | Windows 安装包、断网、关闭重启 | 核心功能可用，数据保留 |
| T11 | 输入框 Delete、Ctrl+Z/Y 和中文选词 | 原生编辑有效，不触发业务历史或误删 |
| T12 | v0.1.2 09–11、10–12 和 23–次日01 | 当日 4h、次日 1h，空日 0h，完成不改时长 |
| T13 | 周日晚切换到下周一，连续录入中英文任务，选择 Open schedule | 两页与小月历均指向周一。中文选词不提交，按 Enter 后只生成一项 |
| T14 | 在 Tasks 新增「整理笔记」，在 To do list 新增「买菜」 | 同日两边显示相同的两项，均没有时间和时长输入或列。切换日期清单互不混入 |
| T15 | 右栏新建，时间轴移动再删除 | 两处同步，待办不变 |
| T16 | 模拟清单、事件、目标多步写失败和成功后刷新失败 | 写失败回滚，已提交数据保留，允许重读 |
| T17 | 缩放、滚动到凌晨、Fit day、切换今天与明天 | 默认约 08:00–22:00，可访问全天，缩放不改时间，当前线仅今天显示 |
| T18 | 对照 v3 在 1421 × 941 及更窄窗口检查 | 英文界面、中文内容可读，时间轴和右栏互不遮挡，相邻块清晰分开 |
| F115-01 | 两组分别拖动，跨组尝试，重启再取消完成 | 按当前手动位置归组，跨组无写入 |
| F115-02 | 两视图检查长标题及顺延任务 | 顺延、Repeat、删除互不覆盖 |
| T19 | 在两处清单交替改名、勾选、取消、排序、删除及重启 | 同日内容、顺序与状态始终一致，不自动修改日程或目标进度 |
| T20 | 按图录入 8 条待办和 6 个事件，包括 Lunch | 两处清单各显示相同 8 项，两处日程各显示相同 6 项。没有重复记录 |
| T21 | 09:00–11:00 分别尝试顶部下拖至 09:30、底部上拖至 10:30 | 仅改变所拖端。拖至零或负时长不写入，后续 11:00 的事件保持原位 |
| T22 | 从时间轴建 Lunch，在右栏改名、跨日调整、删除 | 两处按相同 ID 更新，原日期和新日期结果同步，重启后一致 |
| T23 | 在 Tasks 给「发布个人项目」添加四步，逐个勾选，再取消一步 | 两处目标进度依次为 0%、25%、50%、75%、100%、75%，重启后仍为 75% |
| T24 | 2/4 步时增加再移除一步 | 进度 50% → 40% → 50%，重启一致 |
| T25 | 新建空目标、完成全部 3 步、重复勾选同一步 | 没有除零错误，3/3 显示 100%，重复提交不重复计数 |

### Definition of Done

- P0 功能逐项记录。T10 的安装范围按以下作者决议分阶段执行。P1 用例随 P1 验收。
- README 说明开发启动、构建、存储路径、已知限制及截图；Git 无密钥、私有日程和数据库。
- 2026-12-16 作者调整 M5 验收门槛。真实周期 DEFERRED BY PROJECT OWNER，改为日常持续反馈，不再阻塞批准。性能和效率指标以实测为准。
- 全新 Windows 原版断网安装 DEFERRED BY PROJECT OWNER，须在对外分发前完成。M3 正式版断网覆盖升级 PENDING，获部署授权后先备份程序和数据、验证恢复，再断网升级并重启核对。未执行的项目不可记为通过。

### 可选量化评估（并非已实现成果）

按独立场景记录失败及复测。真实用户验收与合成数据自动化结果分开记录。

## 11. 与未来项目的衔接

仅复用本地事件、区间和验证逻辑。手动交换文本不保证外部系统一致性。

简历定位：先作为个人效率工具；除非后续完成可量化的 NLP/交互优化、系统级监测或其他技术亮点，否则不占用一页简历的核心项目位置。

## 12. 决策记录与后续事项

Windows 本地、深色英文界面，支持中英文输入。v0.1.3 已获正式批准，Schema 2 原地升级至 3。后续按 §7。

### 12.1 首版交互结论

| 主题 | 结论 |
|---|---|
| 清单 | Tasks 和 To do list 共用当天清单，两边都不需要时间或时长。清单按日期组织，事项无需关联时间块。 |
| 事件 | 时间轴和右栏 Schedule 双向同步全部事件，不受创建入口限制。 |
| 边缘拖动 | 上下两端均可延长或缩短，保持另一端不变。 |
| 后续安排 | 用户自行调整。修改一个事件不会自动挪动其他日程，多选平移不作为首版验收要求。 |
| 目标 | Tasks 编辑目标与等权步骤，用户手动更新步骤，应用自动重算进度并更新右栏 Goal。 |

### 12.2 沿用的建议与后续事项

- 30 分钟点击默认时长、15 分钟吸附、允许重叠。按 3.5 保存计划分钟。
- 事件完成状态和绿色显示已进入 v0.1.2 正式。浅色主题切换和 Insights 励志语录保留在 [后续想法](futureDev.md) 中。
- 2026-12-14，[M0 已批准](docs/acceptance/M0.md)。[M1](docs/acceptance/M1.md) 初审为 Conditional Pass，独立复审已通过技术验收，作者于 2026-12-14 正式批准。[M2 开发验证](docs/acceptance/M2.md)已通过，初审 Conditional Pass，2026-12-15 独立复审和作者批准，含真实 Windows 中文输入法验收。
- 历史方案见 [M0 基线中的单日版规格](https://github.com/TLzmmmmmmmm/DayFlow/blob/6457340092af03afde0977ca56c90bf66a6fd51e/DayFlow_Development_Spec.md)。早期方案定位当前时间附近、仅延长事件，原 M2 计划接入 SQLite。采用方案 B 与 [Schedule v3](design/v3/Schedule.png) 后，当时默认视野固定约 07:00–24:00，支持双端延长和缩短，M2 验证周计划与目标，M3 再接入持久化。

## 13. 官方参考文档

- Electron Process Model: https://www.electronjs.org/docs/latest/tutorial/process-model
- Electron IPC: https://www.electronjs.org/docs/latest/tutorial/ipc
- Electron Security: https://www.electronjs.org/docs/latest/tutorial/security
- FullCalendar: https://fullcalendar.io/docs
- FullCalendar Dragging & Resizing: https://fullcalendar.io/docs/event-dragging-resizing
- FullCalendar selectable: https://fullcalendar.io/docs/selectable
- electron-builder: https://www.electron.build/docs/

### M4 历史复审及作者验收追加范围（2026-12-16）

- R05 移动及调整两端须在写事务内核对原始起止时间。冲突时回退并重读双视图，提示重新调整，不产生 Undo。独立的标题、分类、备注修改应保留。
- U05–U06 所有新增待办、目标和步骤输入行统一加号及回车提示。时间轴和右栏共用视觉居中的 Notes 图标。
- U07 作者反馈无法删除目标。Tasks 中删除整个目标前确认名称及步骤数，核对步骤成员及顺序，原子删除目标和步骤。允许取消、失败重试及同一会话一次跨页撤销，不影响同名待办和事件。
- 验证包含延迟确认、独立连接、连续手势、失败回滚、重启和宽窄窗口。U05–U07 已由作者复验通过。

## 验收证据长期规范（M4 归档、M5 起持续适用）

遵循[证据管理规范](docs/evidence-management.md)。每轮提交验证摘要、必要关键图和 [Evidence Manifest](docs/acceptance/evidence-manifest.json)，完整原始记录归档至仓库外并校验独立备份。保留失败与复现材料，测试和批准标准不变。
