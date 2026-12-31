# Clear History 人工验收清单

状态为待 Project Owner 验收。请仅从桌面 **DayFlow v0.1.7 Preview** 启动，核对标题含 Development build。应用内版本仍为 0.1.6。快捷方式指向用户目录下 `DayFlowPreview\B43-6ae7ca3\Program\DayFlow Preview.exe`，配置、会话和合成库位于同级 UserData。正式 DayFlow 不参与本次验收。

样例基准为当地 2026-12-31。测试时若已跨日，手动选择下表固定的 Before 日期，普通未完成任务可能已经顺延至新的今天。以下数量适用于尚未删除或自行修改的合成数据。先完成所有预览，再实际删除一次。

| Before | Events | Tasks | 核对点 |
|---|---:|---:|---|
| 2026-12-01 | 0 | 0 | 不能提交 |
| 2026-12-24 | 4 | 4 | 30 天前普通记录各 1，已结束的三日系列各 3 |
| 2026-12-31 | 12 | 13 | 事件 3 个普通、6 个晨间散步、3 个已结束实例。任务 3 个普通、7 个阅读、3 个已结束实例 |

- [ ] [入口](v0.1.7/key/history-entry.png)位于 Manage Series 正上方。[窄窗口](v0.1.7/key/history-small-entry.png)可上下滚动查看侧栏。小于等于 680 px 时沿用原有隐藏侧栏布局，请先拉宽。
- [ ] 点击 Clear History，检查默认今天。依次选上表日期，核对[计数和警示](v0.1.7/key/history-preview.png)。未来日期或空值不能提交。
- [ ] 选择 2026-12-31 后点击 Delete History。[最终确认](v0.1.7/key/history-confirm.png)显示 Dec 31, 2026 和 12 / 13，Cancel 获得焦点。按 Esc，重新打开后数量不变。
- [ ] 再次确认日期和数量，在合成预览中点击 Delete 一次。对话框关闭，出现完成提示，重新选择相同日期为 0 / 0。
- [ ] 检查 12 月 30 日 Ends at midnight 已删除，Overnight train 仍完整跨越 23:13 至次日 02:00。12 月 31 日的 Project studio、Morning walk、Daily reading 仍在。Carried forward 按顺延后的日期保留。
- [ ] 2027-01-01 的 Moved walk、Team lunch、Book tickets、提前完成的 Morning walk 和 Daily reading 保留。退出后重开 Preview，复查旧记录未复活，Manage Series 中活跃系列仍在。
- [ ] 最后可在过去日期新增一条普通事件，验证可以再次预览到它。不要用正式数据尝试。
