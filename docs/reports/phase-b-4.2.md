# Phase B-4.2 · B06 依赖维护

2026-12-30 Pacific（UTC 12 月 31 日），Windows 10.0.26300 x64。结论为 **REVIEW**，等待独立审查及 Owner 对发布前运行时风险的决定。本轮未发现明确可从 DayFlow 正式业务操作触发的高危 npm 告警。仍存在构建输入风险和 Electron 安全补丁差距，不据此签发发布许可。

- codex/v0.1.7-engineering 从干净 fba82cd15bb2f15145ba186d3a54dd32f5189a7f 开始，main bf082c6 不变。d1d8e40 单独记录批准及关闭 A03。兼容补丁 cddf2b6a89aba3c82d7a7a08658a3fac076c174c。最终被测 d63c758d59b7c4a7e2c9253699eca5c565d40c24。
- 仅锁文件变更三个间接包，新增本地审计、专项测试和文档。未改业务逻辑、运行依赖、共享测试逻辑、应用标识、0.1.6 或 Schema 5。不需要新 Preview 或产品人工验收。未启动 B-4.3。
- [逐项告警、适用条件、影响路径及上游修复版本](phase-b-4.2-advisories.md)。全量审计从 9 个受影响包降至 8 个，最终 1 high（tar）、7 moderate，生产子树为 0。实际还分发 Electron，见下文。

## 全部直接依赖

声明、lock v3、日常安装及两次 npm ci 后的一致版本列在第二列。第三列为 npm view 的 ^当前版本范围内最高稳定候选及 npm latest 标签，不保证行为兼容。所有直接依赖仍为精确版本，npm outdated 的 wanted 等于当前值。

| 包 | 实装 | 同范围 / latest | 决策与理由 |
|---|---|---|---|
| @fullcalendar/core | 6.1.22 | 6.1.22 / 7.2.0 | KEEP，跨大版本须审批 |
| @fullcalendar/interaction | 6.1.22 | 6.1.22 / 6.1.22 | KEEP，交互组 |
| @fullcalendar/react | 6.1.22 | 6.1.22 / 7.2.0 | KEEP，适配器与核心同步 |
| @fullcalendar/timegrid | 6.1.22 | 6.1.22 / 6.1.22 | KEEP，时间轴组 |
| better-sqlite3 | 13.2.0 | 13.2.0 / 13.2.0 | KEEP，预编译组合已验证 |
| luxon | 3.7.2 | 3.7.2 / 3.7.2 | KEEP，时间模型不变 |
| react | 19.3.1 | 19.3.1 / 19.3.1 | KEEP，客户端 |
| react-dom | 19.3.1 | 19.3.1 / 19.3.1 | KEEP，与 React 匹配 |
| zod | 4.6.7 | 4.6.7 / 4.6.7 | KEEP，IPC 校验 |
| @eslint/js | 10.0.1 | 10.0.1 / 10.0.1 | KEEP |
| @playwright/test | 1.66.0 | 1.66.1 / 1.66.1 | DEFERRED，未发现当前自动化需变更 |
| @types/better-sqlite3 | 9.6.0 | 9.6.0 / 9.6.0 | KEEP |
| @types/luxon | 3.7.6 | 3.7.6 / 3.7.6 | KEEP |
| @types/node | 26.6.12 | 26.6.12 / 26.6.12 | KEEP，主进程仍须注意 Node 24 差异 |
| @types/react | 19.3.3 | 19.3.4 / 19.3.4 | DEFERRED，未见所需类型修复 |
| @types/react-dom | 19.3.0 | 19.3.0 / 19.3.0 | KEEP |
| @vitejs/plugin-react | 6.3.1 | 6.4.0 / 6.4.0 | DEFERRED，现有打包链通过 |
| electron | 45.7.0 | 45.8.3 / 45.8.3 | REVIEW，Q3 A 要求另批 |
| electron-builder | 26.18.0 | 26.18.1 / 26.18.0 | DEFERRED，v26 标签仍有相同三项约束 |
| electron-vite | 6.0.0 | 6.0.0 / 6.0.0 | KEEP |
| eslint | 10.17.0 | 10.17.0 / 10.17.0 | KEEP，已修补间接依赖 |
| typescript | 6.0.3 | 6.0.3 / 7.1.2 | DEFERRED，大版本需另批 |
| typescript-eslint | 8.75.0 | 8.79.0 / 8.79.0 | DEFERRED，无须升级即可修补 |
| vite | 8.4.2 | 8.4.6 / 8.4.6 | DEFERRED，当前公告未命中 |
| vitest | 5.1.2 | 5.1.2 / 5.1.2 | KEEP |

## 依赖树与来源

Node 26.13.1、npm 11.20.0，公共 registry.npmjs.org 可用。npm ls --all 无缺失、无效或多余依赖。501 个锁定位置，455 个实装，72 个 optional 标记、13 个 peer 标记，分类可重叠。未安装的 46 个均为可选项。45 个包名在多个位置出现，含 semver 5/6/7、minimatch 3/5/9/10/11。相同版本的嵌套副本也存在，不为去重改写解析路径。完整路径、版本、peer 范围、平台限制和二进制哈希在私有 inventory.json，依赖更新信息见 outdated.json。本平台未装的 46 个可选位置另按包名查询公共 registry，latest 和同主版本最高稳定值见 other-platforms.json，不代表在其他系统实测兼容。

所有锁定来源均为公共 npm HTTPS 和 SHA-512 integrity，无 Git、file、link、额外 overrides。CI 安装时使用锁文件验证内容，静态字段检查不证明本地文件未被修改。Windows x64 选中 Rolldown 1.2.19 和 1.4.0、Lightning CSS 1.33.0、napi-windows-process-start-time 0.1.0，另含 Electron 解压器和 SQLite 预编译包。安装脚本标记为 electron-winstaller 5.4.0 和仅 macOS 的 fsevents 2.3.3。后者未装。前者的 7-Zip 选择脚本被明确拒绝。better-sqlite3 也设为 false，当前包没有声明安装脚本。npm install-scripts ls 无未审项。依据[当前 npm 配置说明](https://docs.npmjs.com/cli/v11/using-npm/config/)和本机命令，false 跳过依赖脚本，不能限制项目显式命令。未全局放行、未关闭 TLS。electron 的 install-electron 是显式命令，predev / predist:win 也会调用。

**UPDATE** 仅对 ESLint 链执行 npm update minimatch @isaacs/nonrecursive-glob-match --ignore-scripts --no-audit --no-fund。先在隔离副本做 --package-lock-only 试算，实际锁文件与试算哈希相同。minimatch 11.0.13 → 11.0.31，@isaacs/nonrecursive-glob-match 1.1.0 → 1.1.14，brace-expansion 5.1.4 → 5.1.6。锁文件 11 行替换，修复匹配编译和内存风险。可单独回退 cddf2b6 后在干净检出 npm ci。其余未列出间接包保持锁定。构建链的 tar、旧 minimatch 和 semver 继续 DEFERRED。inflight 1.0.6、rimraf 2.6.3、glob 7.2.3 和 boolean 3.2.0 有废弃提示，等待打包工具上游替换，未等同于额外 CVE。

## 正式运行风险与待决事项

**建议 Owner 单独审批 Electron 45.8.3 兼容验证，保留 better-sqlite3 13.2.0。** 当前 [45.7.0](https://releases.electronjs.org/release/v45.7.0) 内置 Chromium 156.0.8078.129、Node 24.23.0。45 主线仍维护，[官方仅为同一稳定主线最新 minor 提供后续修复](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)。[45.8.3](https://releases.electronjs.org/release/v45.8.3) 已到 Chromium 156.0.8078.159 和 Node 24.24.0，有 [Chromium 回补](https://github.com/electron/electron/pull/56479)和 [V8 等回补](https://github.com/electron/electron/pull/56355)。无法逐项确认每个 Chromium 补丁在 45.7.0 的可达性，按运行时风险待评估。不得将 npm 生产审计为零用作放行依据。

- [Electron 公告](https://github.com/electron/electron/security/advisories)中 GHSA-jr5w-w6x2-84p9、GHSA-9qg3-w338-qgj3 已在 45.0.0-beta.6 修复，GHSA-296p-m29w-w257 和 GHSA-5q23-9fhh-mfv4 在 45.1.0 修复。45.8.3 新修的 protocol.registerSource ASAR 链接边界在本应用未使用。
- [Node 24.24.0 安全说明](https://nodejs.org/en/blog/release/v24.24.0)。24.23.0 早于该批修复，未证明 Electron 已逐条回补。下列均为随 Electron 直接分发的内置组件，统一处理方式为验证新 Electron。高危 CVE-2026-143941 涉及 HTTP/2 文件句柄，143942、143943 涉及 TLS，143948 涉及公钥解析。本项目无对应服务器、TLS 重协商、外部证书或 PEM 导入入口。中危 143884、143936、143937、143938、143940、143947、143949、144275、144276、144277、144283 涉及 HTTP/2、TLS、网络服务、代理、连接管理；低危 123873 涉及权限模式堆快照。未发现正式调用条件。以上编号均为 CVE-2026 前缀。未把 Node 26 开发机和 Electron 内置 Node 混为一谈。
- BrowserWindow 在隔离进程实测 sandbox、contextIsolation 为 true，nodeIntegration 为 false。preload 通过 contextBridge 枚举通道，IPC 验证窗口、主帧、URL 和业务输入。正式版 loadFile，开发 URL 仅 HTTP 回环，拒绝新窗口并阻止页面导航。CSP 限制资源，未见正式远程页面或任意外部链接执行入口。系统网页引擎仍真实存在，本地输入不能排除所有底层问题。
- 如获批准，精确更新 Electron 和必要锁项，检查官方 ZIP 校验、ABI、Windows 原生读写与 ASAR、NSIS、全套双环境 E2E、B-1、B-2、管理与导入、五年基准。关注 Chromium 布局和拖动、预加载、原生兼容性。异常即回退独立版本提交和锁文件并重做干净安装。本轮未下载或试装候选运行时。若继续保留 45.7，建议 Owner 在正式发布前记录接受补丁差距的决定。未发现已证实的 BLOCKED 项，发现受影响的正式高危入口或来源异常时应暂停发布。

### 其他核心依赖

- [better-sqlite3 13.2.0](https://github.com/WiseLibs/better-sqlite3/releases/tag/v13.2.0) 要求 Node ≥22。Windows 预编译包随 npm tarball 提供。先查本地编译目录，再选预编译文件，打包排除 build。SQLite 实测 3.54.1，[SQLite 公告](https://www.sqlite.org/cves.html)列出的 CVE-2026-119371 修复线为 3.54.0。本轮未发现须换驱动的依据。
- [React 19.3.1](https://github.com/react/react/releases/tag/v19.3.1) 与 react-dom 同版，后者 peer ^19.3.1。[React 公告](https://github.com/react/react/security/advisories)中的 Server Components / Server Functions 风险未见对应包或服务端入口。[FullCalendar 6.1.22](https://github.com/fullcalendar/fullcalendar/releases/tag/v6.1.22) 的 React Adapter 接受 React 19、核心 ~6.1.22。四个直接模块及间接 daygrid 对齐。保留受控 React 状态、15 分钟吸附、非整格偏移、连续拖动、Resize、跨日、Zoom / Fit day、重复身份交接和保存冲突路径。没有通过单独升级分拆适配器。
- [Luxon 3.7.2](https://github.com/moment/luxon/releases/tag/3.7.2)、[Zod 4.6.7](https://github.com/colinhacks/zod/releases/tag/v4.6.7)、[日历公告](https://github.com/fullcalendar/fullcalendar/security/advisories)、[驱动公告](https://github.com/WiseLibs/better-sqlite3/security/advisories)、[Luxon 公告](https://github.com/moment/luxon/security/advisories)、[Zod 公告](https://github.com/colinhacks/zod/security/advisories)与 registry 检查未见需要改变现用版本的项。未确认这些项目承诺的长期支持截止日期。
- Vite 8.4.2 符合 electron-vite 6 和 React 插件 6 的 peer 条件。[GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) 列出的受影响版本不含 8.4.2；未安装 plugin-legacy。[Builder 公告](https://github.com/electron-userland/electron-builder/security/advisories)中的旧 NSIS 问题修复下限 24.13.2，当前 26.18.0。builder-util-runtime 9.7.0 达到 GHSA-p2f4-r6v6-j797 修复下限。未启用 electron-updater、AppImage 或自动发布。

## 干净安装与构建验证

- 基线和最终提交分别用 git archive 导出到全新独立目录，无历史 node_modules，执行 npm ci --no-audit --no-fund、npm ls --all --json、npm exec --offline -- install-electron、npm run typecheck、npm run lint、npm test、npm run build、npm run dist:win。均通过，17 文件 69 项单测。两轮 lock SHA-256 各自安装前后相同。使用正常 npm、Electron 和 Builder 缓存，未验证缓存全空或完全断网场景。日常目录只执行定向 npm update，没有清空重装。
- Node 26.13.1 / npm 11.20.0，Python 3.14.10 用于受管工作区与证据。桌面回归需交互桌面。没有编译 SQLite 或手动修补依赖。Windows x64 默认 per-user oneClick，App ID com.tlzmmmmmmmm.dayflow，产品 DayFlow，原用户级 Programs 下的默认安装位置及 UserData 解析不变。桌面和开始菜单快捷方式保持启用，build/installer.nsh 仍只为旧 0.1.0 处理快捷方式特例。未执行覆盖安装、未修改注册表或快捷方式，升级兼容性只核对配置和构建。安装器未签名。
- Electron 来源为 npm electron 包附带的 install-electron，经 @electron/get 使用本地 checksums.json 核对官方分发。缓存 ZIP SHA-256 为 911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82，解压 electron.exe 哈希与两次安装一致。Builder 从本地 electron/dist 复制。Builder 辅助工具来自 electron-userland/electron-builder-binaries，7zip-win-x64、NSIS 3.0.4.1、nsis-resources 3.4.1 缓存归档哈希均与工具集内置值匹配。未独立验签所有上游工具。
- 两份 ASAR 的 SHA-256 相同，为 2fb790e10d0b58f784fe4bc86f106f022e3cfc0d2559b1f77b401073ab9e07d1。根仅 package.json、out 和生产 node_modules，含 13 个生产包。未见测试、开发工具、用户数据、Evidence、日志。唯一 .node 为 better-sqlite3/prebuilds/win32-x64.node，app.asar.unpacked 实体与 npm 安装文件哈希相同，为 2442992c114c9dcaa299c2495370f09a890e02706e96c642f9f8d61ce2998848。最终 NSIS SHA-256 为 fe2eb6d522e406a47a009527388d36a244173e90254d946283789928b510fffa。没有宣称安装器逐字节可复现。
- 两个副本的 Node、Electron 源码和打包模式实测 SQLite 3.54.1、Schema 5、读写、异常回滚、WAL、-wal / -shm、重启、integrity_check=ok、foreign_key_check 空。npm run dev 通过临时 ELECTRON_ENTRY 引导在独立配置下加载真实开发主入口，确认回环页面及 IPC。两次探针成功退出时均记录 GPU command_buffer_proxy_impl 日志，未观察到功能失败，保留日志，原因未定。
- 完整源码 E2E 在 cddf2b6 启动，283/283 通过，零重试。后续 d63c758 只增加独立审计脚本、命令和专项，不改共享执行路径。工作区 selftest 21 项、release:audit test 40 项各跳过 1 个无权限的 Windows 符号链接测试，其余通过。B-4.1 源码 y5 bench 2 冒烟通过，不作性能验收结论。
- 最终干净构建的 Windows 解包版 54/54 通过，零重试。设置 DAYFLOW_TEST_EXE 为该解包程序，运行 npm run test:e2e -- launch.spec native-db.spec persistence.spec instance.spec b1.spec b21-series.spec manage-r1.spec tools.spec rollover.spec。源码运行 4d5953f9147a480ca60e4bebfbb222b5 与打包运行 cf982ffe92b24583a25b5bfaa72d5a2a 均通过 workspace verify。沿用既有缓存索引白名单，未扩大清理范围。两组不累加。未执行完整打包 E2E 或正式版重装。
- 初次外层 PowerShell 将单参数 audit 错误展开为 a，记录 EUNKNOWNCOMMAND，直接执行 npm audit --json 复测成功返回已知告警。npm outdated 退出 1 对应存在可用更新。工具专项 5/5。发布检查退出 1 为 REVIEW，两个审计均返回有效结果。无审计网络失败被当作零告警。

## 后续维护

按 [README](../../README.md) 执行 npm run deps:audit、npm run deps:audit -- online、npm run deps:test、npm run deps:release。离线清单不查询外部服务。联网仅向公共 npm registry 请求包信息与审计，敏感原始输出留在用户私有目录。发布前还须重查 Electron 维护状态和内置运行时、构建输入来源与哈希、干净安装、打包原生模块、未解决告警及 Owner 决定。无自动联网、更新、常驻任务或 Dependabot PR。

## Evidence

[Manifest](../acceptance/evidence-manifest.json) 追加 DayFlow-B42-d63c758.zip，3888 个材料另加 index.json。两份同盘归档分别通过 CRC、独立解压、文件集和逐项哈希校验。npm run release:audit -- full 记录 full-e048022d10fe42a29ea35253ccae35f3，历史 12 条 Git 父子边，38 条已提交及本次追加合计 39 条记录、78 份、每套 39108 项，0 失败。未归档 node_modules、完整开发副本、安装包或数据库。私有原件未上传。同盘风险保留。
