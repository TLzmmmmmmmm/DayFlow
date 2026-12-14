# DayFlow — Schedule MVP 开发文档

| 项目 | 说明 |
|---|---|
| 版本 | v0.1.0（规划稿，尚未实现） |
| 日期 | 2026-12-13 |
| 平台 | Windows 11，个人桌面应用 |
| 优先级 | P0：个人工具，服务于后续学习和求职 |
| 目标 | 快速制定、修改、保存每日 24 小时计划 |

## 1. 背景与目标

现有 Google Calendar、Apple Calendar 对频繁制定个人日程而言操作成本偏高。DayFlow 优先减少事件创建和修改步骤，而非复刻完整日历产品。第一版采用本地优先、无需账号、无后台服务的架构。后续可作为 Personal Intelligence Platform 的时间管理模块，与 Nutrition 模块和 AI Inference Gateway 对接，但不提前建立这些依赖。

成功标准：安装后即可制定一天计划；普通事件可通过拖选时间和输入标题完成；关闭或重启软件后数据仍然存在；自然语言可批量生成待确认草稿（若启用 AI）；核心功能无需网络。

## 2. 范围与优先级

| ID | 功能 | 优先级 | 版本 |
|---|---|---|---|
| F01 | 单日 24h 可滚动时间轴、当前时间线 | P0 | v0.1 |
| F02 | 今天、前一天、后一天、日期选择 | P0 | v0.1 |
| F03 | 日程 CRUD、标题必填，分类和备注可选 | P0 | v0.1 |
| F04 | 点击/拖选创建、拖动移动、顶部向上/底部向下拖拽延长时长 | P0 | v0.1 |
| F05 | 本地 SQLite 持久化 | P0 | v0.1 |
| F06 | 快捷键、最近一次及会话内多次撤销 | P0 | v0.1 |
| F07 | Windows 安装包、离线运行、重启保留数据 | P0 | v0.1 |
| F08 | 文本快速录入、自然语言多事件草稿、确认后保存 | P1 | v0.1.1 |
| F09 | 冲突预警、当天已安排时长 | P1 | v0.1.1 |
| F10 | 语音转写、周视图、日程复制、重复日程、JSON 导入导出 | P2 | 后续 |
| F11 | Focus timer、白噪音、屏幕使用监测 | P3 | 暂不开发 |
| F12 | 账号、云同步、移动端、Google/Apple Calendar 集成 | P3 | 暂不开发 |

不以完成 P2/P3 作为本阶段验收条件。v0.1 是可独立使用的版本，不因 AI 或未来项目而阻塞。

## 3. 产品交互

### 3.1 主界面

- 顶部：日期、前后切换、Today、快速输入框（P1）、设置入口。
- 左侧：小月历、分类颜色、当天已安排时长（P1）。如开发耗时较多，小月历可先使用日期选择器代替。
- 中央：单日时间轴 00:00–24:00，30 分钟刻度，默认 15 分钟拖拽吸附；初次打开滚动到当前时间附近；当前时间线只在今天显示。
- 事件块：标题、起止时间、颜色；拖动主体保持时长；向上拖动顶部仅提前开始时间，向下拖动底部仅延后结束时间。编辑时允许精确到分钟。
- 状态栏：快捷键提示、保存状态、错误提示。

### 3.2 创建与编辑

1. 点击空白位置：预填 30 分钟事件；拖选区间：预填选中时长。
2. 弹出紧凑编辑框，自动聚焦标题；可选分类、备注。
3. Enter 保存，Esc 取消；无需额外确认页。保存失败则保留编辑内容并显示原因。
4. 单击选中事件，双击编辑；Delete 删除已选事件；Ctrl+Z 撤销最近已提交的变更。
5. 拖动事件主体：开始与结束时间同时移动相同的时间量，保持原时长。
6. 向上拖动事件顶部：开始时间提前，结束时间保持不变。例如 09:00–11:00 调整为 08:30–11:00。
7. 向下拖动事件底部：开始时间保持不变，结束时间延后。例如 09:00–11:00 调整为 09:00–11:30。
8. 按当前明确需求，边缘拖拽只规定延长方向；反向拖拽缩短时长暂不纳入，仍可在编辑框调整起止时间。
9. 移动和边缘拖拽在操作完成后提交一次更新，不每帧写数据库；保存失败则恢复原位置与时长。

| 快捷键 | 操作 |
|---|---|
| Ctrl+Z | 撤销最近一次成功提交的日程修改 |
| Delete | 删除选中的事件 |
| Enter / Esc | 编辑框保存 / 取消 |

不注册 Ctrl+N 或 Ctrl+K；通过时间轴点击/拖选创建事件，通过界面快速输入框使用自然语言录入（P1）。输入框获得焦点时不得抢占文本编辑的 Delete、Ctrl+Z 等快捷键。撤销仅针对当前应用会话，重启不保证保留历史；批量创建作为一次撤销单元。

### 3.3 时间及冲突规则

- 默认按本地时区显示，当前开发测试环境为 America/Los_Angeles；数据库保存 UTC 时间戳。切换系统时区后按新的本地时区显示同一时刻，不保持原墙上时间（以后可增设固定时区）。
- 单日查询使用本地日期起点与次日本地日期起点转换得到的 UTC 范围，不直接加 24 小时；正确处理夏令时的 23/25 小时日。
- 普通事件必须满足 start < end。点击和拖选默认吸附 15 分钟；编辑可按分钟输入。
- 支持跨午夜事件：如 23:00–次日 01:00，应在两个日期分别显示对应片段，而非复制两条记录。
- 手动录入不存在的夏令时本地时间时提示重新选择；重复的本地时间须明确偏移量或提示用户，不能默默改变意图。
- 冲突定义为 A.start < B.end 且 B.start < A.end；相邻事件不算冲突。允许重叠但提示，不自动移动或删除事件。
- 当天已安排时长：使用事件区间裁剪至当天后求并集长度，重叠只计一次；不是实际专注时间。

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
    U[User] --> R[React Renderer / Calendar UI]
    R --> P[Preload / typed contextBridge]
    P --> M[Electron Main / IPC handlers]
    M --> S[Schedule Service / Validation / Undo]
    S --> D[Event Repository / SQLite]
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

```sql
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
CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value_json TEXT NOT NULL
);
```

时间单位统一为 Unix epoch 毫秒 UTC。分类初期固定：study/project/work/health/personal/other；颜色由前端映射。使用 schema migration（如 `PRAGMA user_version`）管理版本，数据库写操作使用事务。UUID 由 main 生成。默认不存储真实日程在 repo；测试使用临时数据库和合成数据。

范围查询：`WHERE start_at_ms < :range_end AND end_at_ms > :range_start ORDER BY start_at_ms`。

### 6.2 TypeScript 契约（示意）

```ts
type Category = 'study' | 'project' | 'work' | 'health' | 'personal' | 'other';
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
type Result<T> = { ok: true; data: T } | {
  ok: false; error: { code: string; message: string }
};
```

| IPC channel | 输入 | 输出 |
|---|---|---|
| events:list | rangeStartMs, rangeEndMs | Result<ScheduleEvent[]> |
| events:create | EventDraft | Result<ScheduleEvent> |
| events:update | id, partial EventDraft | Result<ScheduleEvent> |
| events:delete | id | Result<void> |
| events:createBatch | EventDraft[] | Result<ScheduleEvent[]> |
| events:undo | none | Result<void> |
| settings:get / settings:set | key / key,value | Result<value> / Result<void> |
| ai:parseSchedule | text, referenceDate, timeZone | Result<ParseResult> |

批量写入必须原子化：任一草稿非法则整体拒绝，不部分保存。更新时对合并后的完整实体校验。撤销栈只记录成功写入的 create/update/delete/batch 操作及逆操作所需快照；失败不改变撤销栈，撤销本身以事务执行。可暂不实现 redo。

## 7. 自然语言输入（P1）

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

## 8. 仓库结构（建议）

```text
dayflow/
├── README.md
├── docs/DEVELOPMENT.md
├── package.json
├── package-lock.json
├── electron-builder.yml
├── src/
│   ├── main/
│   │   ├── index.ts
│   │   ├── ipc/
│   │   ├── services/schedule-service.ts
│   │   ├── db/{connection,migrations,event-repository}.ts
│   │   └── ai/{provider,parse-schedule}.ts
│   ├── preload/index.ts
│   ├── renderer/
│   │   ├── components/{DayCalendar,EventEditor,QuickInput,DateNavigator}.tsx
│   │   ├── hooks/useSchedule.ts
│   │   └── App.tsx
│   └── shared/{types,schemas,time,conflicts}.ts
├── tests/{unit,integration,e2e}/
└── .gitignore
```

使用 electron-vite 或等价成熟 Electron + React + TypeScript 模板启动；实际文件结构可与模板一致。建议 npm scripts：`dev`、`typecheck`、`lint`、`test`、`build`、`dist:win`。以上为需配置的脚本名，不是已存在命令。better-sqlite3 等 native dependency 必须匹配 Electron ABI；按 electron-builder 所选版本文档配置 rebuild（如 `electron-builder install-app-deps`），尽早在真实 Windows 环境验证安装包。

## 9. 实施步骤与时间预算

| 阶段 | 任务 | 预计有效工时 |
|---|---|---:|
| M0 | 初始化仓库、Electron/React 模板、窗口启动、初次打包试验 | 1–2h |
| M1 | 单日时间轴、日期导航、内存模拟事件、拖选/主体移动/顶部与底部独立延长 | 2–3h |
| M2 | SQLite schema、repository、service、IPC、CRUD 持久化 | 2–4h |
| M3 | 编辑器、快捷键、撤销、保存失败处理 | 2–3h |
| M4 | 单元/集成测试、安装包、重启验证 | 2–4h |
| M5 | 快速文本解析、AI adapter、预览、冲突检查 | 4–8h |
| M6 | 实际使用、修复高频交互问题 | 1–3h（分散进行） |

核心 v0.1 约 9–16h，P1 额外约 4–8h；原生依赖和打包问题可能延长。此前 6–12h 是更精简原型估算。建议先在两三次集中开发中完成核心版本，随后实际使用；不为完善界面牺牲 Gateway 开发时间。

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
| T05 | 09–10 与 10–11；09–11 与 10–12 | 前者无冲突，后者提示 |
| T06 | 23–次日01；DST 23h/25h 日期 | 正确查询并显示，无重复存储 |
| T07 | 模拟 SQLite 写失败 | UI 恢复或保留编辑，显示错误 |
| T08 | AI 返回非法 JSON / 模糊时间 / 网络失败 | 无自动写入，可手动修正或取消 |
| T09 | 批量创建中一个草稿非法，或执行批量撤销 | 原子性，不遗留部分事件 |
| T10 | Windows 安装包、断网、关闭重启 | 核心功能可用，数据保留 |
| T11 | 输入框内 Delete/Ctrl+Z | 只操作文本，不误删日程 |
| T12 | 09–11 与 10–12 当天已安排时长 | 显示 3h，不是 4h |

### Definition of Done

- P0 功能逐项通过；P1 完成后相应用例通过；Windows 安装包在本人电脑实际安装测试。
- README 说明开发启动、构建、存储路径、已知限制及截图；Git 无密钥、私有日程和数据库。
- 记录至少一轮实际使用反馈；性能和效率指标在实测后再报告。

### 可选量化评估（并非已实现成果）

对比原有日历软件，使用同一组 10–20 条任务，测量创建 5 个事件的总耗时、点击/按键数、中位耗时和错误率；单独测量手动创建与 AI 批量创建。建立至少 30–50 条包含中文/英文、相对日期、冲突及跨午夜的自然语言测试集；报告完整事件匹配准确率、歧义识别率、P50/P95 解析延迟及失败案例。个人 N=1 使用数据仅代表个人体验，不宣称普遍用户改善。

## 11. 与未来项目的衔接

保留独立的 AI provider 接口、事件 schema、时间区间工具与验证逻辑。未来接入 Gateway 只替换模型适配器；Nutrition 可以共享输入解析、验证和通用统计工具，但不共享未经授权的个人数据。现阶段无需 monorepo 或统一账户，也不为未来模块提前建设抽象框架。

简历定位：先作为个人效率工具；除非后续完成可量化的 NLP/交互优化、系统级监测或其他技术亮点，否则不占用一页简历的核心项目位置。

## 12. 决策记录与未确认事项

- 暂定 DayFlow、默认分类、30min 默认时长、15min 拖拽吸附、允许重叠并提醒、会话内撤销、UTC 时间存储策略均为建议默认值，可在实际使用后调整。
- 目标只覆盖 Windows，不预先开发 iOS、云同步和 Focus/Screen Time。
- AI 提供商、预算、是否启用语音、最终 UI 主题尚未确定，不影响 P0 开发。
- 当前仅是规格文档；未创建代码仓库、未安装依赖、未测试运行或实际安装包。时间为估算。

## 13. 官方参考文档

- Electron Process Model: https://www.electronjs.org/docs/latest/tutorial/process-model
- Electron IPC: https://www.electronjs.org/docs/latest/tutorial/ipc
- Electron Security: https://www.electronjs.org/docs/latest/tutorial/security
- FullCalendar: https://fullcalendar.io/docs
- FullCalendar Dragging & Resizing: https://fullcalendar.io/docs/event-dragging-resizing
- FullCalendar selectable: https://fullcalendar.io/docs/selectable
- electron-builder: https://www.electron.build/docs/

