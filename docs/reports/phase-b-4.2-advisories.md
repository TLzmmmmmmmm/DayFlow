# B-4.2 安全告警逐项评估

2026-12-30 Pacific。npm 全树基线 1 high、8 moderate，最终 1 high、7 moderate，均无 critical。生产树两次均为零。严重度汇总按受影响包，不能与 GHSA 数相加。最终 8 个包由以下 3 个底层包和 5 个依赖传播项组成。下列 npm 告警均不随 Windows 正式应用分发。运行时 Electron 另见[主报告](phase-b-4.2.md)。

## B-4.2-R1 运行时复核

[Electron 45.8.3 官方说明](https://releases.electronjs.org/release/v45.8.3)列出 Chromium 156.0.8078.159 及上游修复回移、[Node.js 24.24.0 安全维护版](https://nodejs.org/en/blog/release/v24.24.0) 和 protocol.registerSource 的 ASAR 链接越界修复。通过[官方 npm 元数据](https://registry.npmjs.org/electron/45.8.3)核对精确版本、来源和完整性。运行时随应用分发，不能用 npm 生产树零告警推断其安全性。发布前重新核对官方公告和实际打包版本。

B12 为 DEFERRED BY PROJECT OWNER。官方 #56397 涉及 Windows 上 setIgnoreMouseEvents(true, { forward: true }) 可能产生额外事件。只保留此线索，未确认与历史问题相关，未做专项调查或改变拖动逻辑。

## 构建依赖路径

以下路径从 DayFlow 开始，括号内为 npm 报告的影响范围。Builder 链使用开发依赖，只有首项为直接依赖。传播项没有独立 CVE，均 moderate，处置和剩余风险继承实际引入的底层项。完整 peer 环和重复路径保存在 explain、tree、paths 证据中。

| 包及版本 | 路径与判定 |
|---|---|
| electron-builder 26.18.0（19.25.0 或 26.1.0 至 27.0.0-alpha.17） | 直接依赖，记为 B。NSIS 构建涉及，不能据此断定生成的安装器含有同一漏洞。 |
| app-builder-lib 26.18.0（24.13.4-alpha.0 至 27.0.0-alpha.17） | B → app-builder-lib，记为 A。构建、匹配和版本选择。 |
| @electron/universal 2.0.3（1.5.0 或 2.0.0 至 3.0.3） | A → @electron/universal，记为 U。macOS 合并逻辑在本次 x64 Windows 目标未用。 |
| dmg-builder 26.18.0（26.1.0 至 27.0.0-alpha.17） | B → dmg-builder → app-builder-lib。macOS 目标未用。 |
| electron-builder-squirrel-windows 26.18.0（26.1.0 至 27.0.0-alpha.17） | A → Squirrel peer → app-builder-lib。未选 Squirrel。 |

## 版本与文件匹配

- A → semver 7.7.4，[GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6)，moderate，7.x 低于 7.8.6 解析非可信范围可过量消耗 CPU。本项目范围来自受控包描述和锁文件。上游 ~7.7.3 不接受已安装在其他路径的 7.8.6，等待上游解除限制。
- U → minimatch 9.0.9、A → minimatch 10.2.6，[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)，moderate，7.0.0 至低于 11.0.1，复杂 glob 放大资源消耗。[GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)，moderate，7.4.0 至 11.0.7，转义与字面匹配偏差，11.0.8 修复。使用仓库内固定打包规则，无业务输入生成 glob，未确认工具内每个 escape 调用。保留 A 的 ^10.2.5 和 U 的 ^9.0.3，继续审查包内容。
- 已修复路径为 DayFlow → eslint 10.17.0 → minimatch，或其间经过 @eslint/config-array 0.23.7；另有 DayFlow → typescript-eslint 8.75.0 → @typescript-eslint/typescript-estree 8.75.0 → minimatch。仅本地 lint，规则模式和源路径受控。minimatch 11.0.13 → 11.0.31。以下三项均 moderate。随同更新所需 brace-expansion 5.1.4 → 5.1.6。
  - [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)，11.0.0 至低于 11.0.25，编译资源放大。
  - [GHSA-69rp-mmxg-f33g](https://github.com/advisories/GHSA-69rp-mmxg-f33g)，11.0.0 至 11.0.22 和其下 @isaacs/nonrecursive-glob-match 1.0.1 至 1.1.10，缓存滞留。修复下限分别为 11.0.23、1.1.11。后者从 1.1.0 升至 1.1.14。
  - [GHSA-x3pc-7mcg-p4r2](https://github.com/advisories/GHSA-x3pc-7mcg-p4r2)，11.0.8 至低于 11.0.14，缓存权重低估。

## tar 7.5.24

B-4.2-R1 复核仍有 1 个 high、7 个 moderate 的受影响包，生产审计为 0。Owner 接受当前构建链风险。保留上游兼容范围，不引入 overrides，不强升 tar 8，不执行强制修复。v0.1.7 正式发布前重新检查 Builder、rebuild 与 node-gyp 的兼容修复及工具归档来源。

每行均为间接构建风险，路径 A → tar 以及 A → @electron/rebuild 4.2.1 → node-gyp 12.4.0 → tar。使用预编译 SQLite，npmRebuild 为 false，未进行 node-gyp 重编译。Builder 的 electronGet.extractArchive 支持异步 tar.extract。7zip-win-x64.tar.gz 可走此路径，因此不能按 Windows 平台整体排除。当前缓存归档 SHA-256 与工具内固定值相同。NSIS 和资源包为 7z。未从客户输入、Quick Input 或用户文件取构建归档。

以下每项均 DEFERRED。主要前提是处理异常归档、链接、条目或打包路径。固定来源与哈希降低触发机会，不能消除缓存污染或供应链风险。仅在可信环境构建，发现来源异常、校验失败或输入可由不可信方控制时停止发布。修复下限按对应公告，统一候选为至少 8.2.1，本轮 latest 为 8.2.3。两条上游约束 ^7.5.7 和 ^7.5.4 均不接受 8.x。等待上游兼容组合，重新验证下载、构建、原生加载和安装器。不得直接强制覆盖。npm 对其他传播项建议回退 Builder 26.0.20，未采用。

| 官方公告 | 严重度 | 影响范围 | 首个修复 | 条件及适用性 |
|---|---|---|---|---|
| [CVE-2026-140252](https://github.com/advisories/GHSA-25mm-r35j-6hgm) | high | `>=7.5.22 <8.0.0` | 8.0.0 | 同步流遇错误后无法结束，当前使用异步解包 |
| [CVE-2026-140244](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) | high | `<8.0.0` | 8.0.0 | 嵌套链接的父目录校验 |
| [CVE-2026-140245](https://github.com/advisories/GHSA-jmj2-9c5q-vw73) | high | `>=7.5.5 <8.0.0` | 8.0.0 | 链接目标末尾点段 |
| [CVE-2026-140246](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg) | high | `<8.0.0` | 8.0.0 | 反斜杠分隔差异，仅非 Windows |
| [CVE-2026-140247](https://github.com/advisories/GHSA-gvrf-jx37-rjv5) | high | `<8.0.0` | 8.0.0 | 同包链接改变目标路径 |
| [CVE-2026-140248](https://github.com/advisories/GHSA-6wwr-g865-f46r) | high | `>=7.5.22 <8.0.0` | 8.0.0 | 嵌套链接越界 |
| [CVE-2026-140249](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6) | high | `>=7.5.5 <8.0.0` | 8.0.0 | 链接链越界 |
| [CVE-2026-140250](https://github.com/advisories/GHSA-3wwj-8j6r-q339) | high | `>=7.5.5 <8.0.0` | 8.0.0 | 串联符号链接 |
| [CVE-2026-140251](https://github.com/advisories/GHSA-98v3-7xjr-fg83) | high | `>=7.5.22 <8.0.0` | 8.0.0 | 异步解包路径锁死 |
| [CVE-2026-140234](https://github.com/advisories/GHSA-wpwg-r92p-fjjh) | high | `<8.0.0` | 8.0.0 | 名称内 NUL 处理差异 |
| [CVE-2026-140235](https://github.com/advisories/GHSA-rgjp-p5j7-w36x) | high | `>=7.5.0 <8.0.0` | 8.0.0 | PAX 换行导致字段伪造 |
| [CVE-2026-140236](https://github.com/advisories/GHSA-qv2w-fc3h-pm27) | high | `<8.0.0` | 8.0.0 | 元数据长度与归档帧不一致 |
| [CVE-2026-140237](https://github.com/advisories/GHSA-p96f-8xj2-g85p) | moderate | `>=7.0.0 <8.0.0` | 8.0.0 | PAX 长度重复应用 |
| [CVE-2026-140238](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m) | high | `<8.0.0` | 8.0.0 | PAX 换行引发路径覆盖，Windows 需关注 |
| [CVE-2026-140239](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv) | high | `<8.0.0` | 8.0.0 | 全局 PAX 链接字段 |
| [CVE-2026-140240](https://github.com/advisories/GHSA-7c32-79xj-j3jp) | high | `<8.0.2` | 8.0.2 | 路径预留资源耗尽 |
| [CVE-2026-140241](https://github.com/advisories/GHSA-72fp-85cc-g945) | high | `>=7.5.22 <8.0.0` | 8.0.0 | 缺少原生 zstd 时异常，当前 Node 26 支持 zstd |
| [CVE-2026-140230](https://github.com/advisories/GHSA-xm6h-2993-3ch9) | high | `<8.0.0` | 8.0.0 | 深层链接路径放大 |
| [CVE-2026-140231](https://github.com/advisories/GHSA-9hmx-4f52-v64x) | high | `<8.0.0` | 8.0.0 | 解压缓冲与队列失控 |
| [CVE-2026-140119](https://github.com/advisories/GHSA-5qxq-cgm8-6j7r) | high | `<8.0.0` | 8.0.0 | 深层链接目录放大 |
| [CVE-2026-140118](https://github.com/advisories/GHSA-343g-5v7x-x325) | high | `<8.0.0` | 8.0.0 | 无限链接深度 |
| [CVE-2026-140229](https://github.com/advisories/GHSA-9239-v992-p74f) | high | `<8.0.0` | 8.0.0 | 解压比限制不足 |
| [CVE-2026-162095](https://github.com/advisories/GHSA-hjrx-998g-jwmr) | low | `<8.1.1` | 8.1.1 | 旧式稀疏条目边界 |
| [CVE-2026-162094](https://github.com/advisories/GHSA-9pfw-68pj-348w) | low | `<=8.1.2` | 8.1.3 | PAX 键前导空格 |
| [CVE-2026-162021](https://github.com/advisories/GHSA-2h56-6pjq-xv8m) | low | `<=8.1.5` | 8.1.6 | 八位校验和解析差异 |
| [CVE-2026-162093](https://github.com/advisories/GHSA-5vw7-xqq4-x9hg) | moderate | `>=7.0.0 <8.1.4` | 8.1.4 | 重新编码头部，需重打包 |
| [CVE-2026-162101](https://github.com/advisories/GHSA-5mp5-f8vr-fwgg) | moderate | `<=8.0.3` | 8.0.4 | 超大 PAX 头 |
| [CVE-2026-162102](https://github.com/advisories/GHSA-qm2x-gh7j-rqqf) | moderate | `<=8.0.2` | 8.0.3 | 拒绝的头部影响后续条目 |
| [CVE-2026-162097](https://github.com/advisories/GHSA-8282-h5g3-523j) | moderate | `<=8.0.4` | 8.0.5 | ustar 前缀差异 |
| [CVE-2026-162099](https://github.com/advisories/GHSA-844h-fxvq-x544) | moderate | `<=8.0.4` | 8.0.5 | PAX 与 GNU 长路径优先级 |
| [CVE-2026-162100](https://github.com/advisories/GHSA-p4w4-63wp-74wq) | moderate | `<=8.0.4` | 8.0.5 | 尾斜杠导致类型差异 |
| [CVE-2026-161993](https://github.com/advisories/GHSA-fv35-hr65-fh5c) | moderate | `>=6.1.9 <8.0.0` | 8.0.0 | 重复盘符导致 CPU 消耗 |
| [CVE-2026-161970](https://github.com/advisories/GHSA-q375-c72j-q2hj) | low | `<=8.2.0` | 8.2.1 | Windows 打包盘符处理，当前 NSIS 不创建 tar |
