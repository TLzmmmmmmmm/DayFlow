# Phase B-3.1 · 自动化测试工作区

## 开发前只读调查

批准基线 072c15c569f154dba41156263eb349d9d4118004，ac9fa9a 单独登记上阶段批准。历史 Resize 间歇性失败仍属已知风险。调查对象包括 Playwright 配置、E2E 和 DB 入口、工作区及证据规范、Backlog、Manifest 和上一阶段合成测试目录的文件元数据与空索引格式。未读取个人库。

1. 原 Playwright 默认单 Worker，超时 30 秒，list 报告。历史正式轮通过 --output 放在仓库外，以轮次、用例、Profile 分层。尝试目录还存有 JSON、JSONL、PNG、Trace ZIP 和错误上下文。重复使用同一输出根可能被 Playwright 清空。
2. window.ts 传入 --user-data-dir，并核对 userData 和 sessionData。源码加载 out/main，解包版用 DAYFLOW_TEST_EXE。大多数测试在 finally 关闭 Electron，重启会复用 Profile。instance 还启动重复进程和模拟异常退出。db-review 和 store 直接启动 Electron 脚本，原编译目录共享。legacy 预放 V1 文件，不能假定目录初始为空。
3. 旧版已有 --disable-gpu-shader-disk-cache。对上一阶段 full 中 274 个合成 Profile 只读统计，JS 和 Wasm 共 548 对 Chromium simple cache 空索引。每对 index 24 字节、index-dir/the-real-index 48 字节，具有特定头、版本、空条目计数与 CRC。重新启动可再生性需在新建隔离样本中再验证。Cache 下可能仅有空目录，GPUPersistentCache 实见 cache.db、cache.db-wal、cache.journal，即使零字节也必须保留。
4. 日志、输入、SQLite 伴随文件、窗口和命中轨迹、图形状态、会话、页面缓存可能参与复现。既有截图与 Trace 由用例选择，关闭后才发生的 teardown 失败不能保证有截图。Playwright 的 Electron 轨迹不保证有完整 DOM。
5. 默认无重试。并行、重跑、跨进程共享以及异常退出时，文件夹名、PID 或最后一次结果都不能证明归属或结束。工作进程失联、数据库未关闭和提前删除缓存会破坏证据。
6. 手工登记分散，难以同时核对首次失败、共享依赖、进程树、文件变化和重复执行。旧 Evidence Manifest 的双份归档和历史目录均保持原位。
7. 选择在独立运行器等待整个 Playwright 进程树退出后，先完成全部尝试的证据索引与校验，再决定清理。测试中、单次 teardown 或单个 Worker 退出时不清理。异常中断只读报告。

范围限 B02、B01 和 Q7。Q4–Q6 只记录批准决策，未执行历史清理。
