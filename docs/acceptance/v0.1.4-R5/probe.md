# V114-R05 / R06 · 原包与修复包对照

先运行 R4 原始未安装程序（应用 fe53c84，审查 84e98db），再用 R5（78f948a5d1c2d125a1a0ae5a517e5549c995c527）对相同合成输入执行 probe.cjs。每次独立建库，通过真实 IPC 发送命令，观察未来实例，退出后只读查询规则表。accepted 表示命令成功返回。日界为固定钟表分钟。未使用正式数据。

R05 中，A 后有 B、C 两次变化。原值保存后未来仍应为 C。R06 中，已保全实例尝试把旧内容写入未来，应该拒绝并保持 B。下列是两次原始输出。零写入、还原及更多字段断言见 [SQLite 测试](../../../tests/db/scopes.ts) 和 [复验矩阵](../v0.1.4-R5.md)。

## R4 负对照

~~~text
R05 event { before: 'C', accepted: true, after: 'A' }
SQLite [ [Object: null prototype] { since: 29970720, title: 'A' } ]
R05 task { before: 'C', accepted: true, after: 'A' }
SQLite [ [Object: null prototype] { since: 29970720, title: 'A' } ]
R06 event { before: 'B', accepted: true, after: 'Old copied' }
SQLite [
  [Object: null prototype] { since: 29972160, title: 'B' },
  [Object: null prototype] { since: 29973600, title: 'Old copied' }
]
R06 task { before: 'B', accepted: true, after: 'Old copied' }
SQLite [
  [Object: null prototype] { since: 29970720, title: 'A' },
  [Object: null prototype] { since: 29972160, title: 'B' },
  [Object: null prototype] { since: 29973600, title: 'Old copied' }
]
~~~

## R5 相同输入

~~~text
R05 event { before: 'C', accepted: true, after: 'C' }
SQLite [
  [Object: null prototype] { since: 29972160, title: 'B' },
  [Object: null prototype] { since: 29975040, title: 'C' }
]
R05 task { before: 'C', accepted: true, after: 'C' }
SQLite [
  [Object: null prototype] { since: 29970720, title: 'A' },
  [Object: null prototype] { since: 29972160, title: 'B' },
  [Object: null prototype] { since: 29975040, title: 'C' }
]
R06 event { before: 'B', accepted: false, after: 'B' }
SQLite [ [Object: null prototype] { since: 29972160, title: 'B' } ]
R06 task { before: 'B', accepted: false, after: 'B' }
SQLite [
  [Object: null prototype] { since: 29970720, title: 'A' },
  [Object: null prototype] { since: 29972160, title: 'B' }
]
~~~
