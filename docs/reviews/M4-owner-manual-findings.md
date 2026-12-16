# M4 · Project Owner Manual Acceptance Findings

## 2026-12-16 · Approved / Completed

批准基线 `1be925ef7bee412e702b3ac0264d5a2c7ac89319`。Project Owner 确认最终差异独立核验、人工验收、Goal 删除弹窗与证据归档通过。Implementation COMPLETED，Developer Verification 和 Manual Acceptance PASSED，Independent Review、Independent Final Re-review、Evidence Management Review 和 Author Approval 均为 APPROVED。Learning 为 DEFERRED BY PROJECT OWNER。

M4-R01–R05 CLOSED，M4-U01–U07 全部通过。M3-R07-A 保持 Accepted Risk，M3-R07-B 保持 CLOSED。保留原始 Conditional Pass、各轮失败与修复证据、工具链和部署技术债及同盘备份风险。最终批准仅追加归档文档，历史结论按当时状态保留。

2026-12-15，Project Owner 在人工验收期间提出并授权以下 M4 范围内的修订。状态为待复验。本文按原编号整理，不代表作者已接受修复。

## M4-U01 · Short event resize handles alignment · UI Defect

短事件上下手柄偏到 65% 和 85%，未在同一垂直中轴，延长至 30 分钟恢复。要求普通和短事件统一居中，保留浅紫圆角。允许短手柄变薄，不得让命中区互相覆盖。高度不足时需安全交互，不扩大事件真实高度或改变时间，保留 Resize Guard、相邻和重叠布局。

检查 5、10、15、20、30、60 分钟、普通与短事件双向转换、默认/最小/最大缩放、1421×941 与 1050×760。两端分别拖动。能展示时 DOM 水平误差不超过 1 CSS px。保留前后截图。

## M4-U02 · Event Notes discoverability · Project Owner Product Improvement

原本可输入、保存备注，但无法直接发现。空备注不变，非空时两处标题旁加统一小型 SVG，极短块可隐藏图标。两处悬停约 400ms 显示同一深色预览，包含标题、起止时间、分类及备注。中文、英文、换行和超长文本按纯文本安全渲染，限制尺寸并避开窗口边界。标题优先，预览可截断，双击编辑器查看全文。

点击、双击、移动和调整时长不受干扰。拖动开始、打开编辑器和换日关闭。沿用 notes 字段、部分更新和本地数据，创建、修改、清空、撤销及重启后保持两处一致。不依赖外部服务或新增图标库。同步正式规格和实施计划。

## M4-U03 · Schedule / Goal add button centering · UI Defect

原全角字符在两个圆形入口偏心。使用同一 SVG Plus，横竖线交于圆心，统一正圆尺寸、描边、颜色及圆端点，保留紫色风格、aria-label、点击和键盘焦点。核对不同窗口和 DPI。

## M4-U04 · Schedule event list alignment and selection · UI Defect

原分类色条和标题偏移，选中左右留白不足、圆角不明显、上下不对称。标题、色条和右对齐时间需垂直居中。采用自然行距，保留分类色与紫色高亮，普通、悬停和选中状态不跳动。推荐水平 12px、垂直 9–10px、圆角 9–10px、色条宽 5–6px 高 16–18px、间隔 10px、行距 4px。

覆盖单条、多条、中英文、超长标题截断、备注图标与空备注、DST 偏移、宽窄窗口。时间不得被挤压，右栏三组顺序与整体宽度保持不变。

## 交付边界

与 M4-R01–R03 一并处理。保留 M0–M4 既有有效回归及全部历史失败证据，保护数据库及 Preview 数据。更新实现报告、验收记录、人工清单、独立 Preview 和开发分支。等待 Independent Re-review 及作者复验。不得覆盖正式版、合并 main、创建 m4-approved 或启动 M5。

## 2026-12-16 · 第二轮人工反馈

作者确认此前的前端问题均已修复，据此记录 U01–U04 人工复验通过。以下编号由开发侧续编，不代表 Reviewer 已关闭新项目。

| 编号 | 作者反馈 | 本轮处理 |
|---|---|---|
| M4-U05 | 右上 To do list 的输入行图标不自然，其他页面也有同样的回车键问题 | 共享 AddTitle 的加号和回车提示统一使用 SVG，覆盖 Schedule、Tasks 周计划、目标和步骤输入行 |
| M4-U06 | 时间轴和右侧 Schedule 的 Notes 图标偏离文字视觉中心 | 两处共享同一图标和光学对齐调整，保留悬停预览 |
| M4-U07 | 无法删除整个 Goal | 目标详情增加明确的删除与确认流程，关联步骤同事务删除，支持一次跨页 Undo |

三张新增人工截图同此前两张一样，仅保存在本机仓库外。仓库内的演示图均取自自动化隔离配置。U05–U07 仍待作者复验，未代填清单。
