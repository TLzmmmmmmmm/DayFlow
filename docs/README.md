# DayFlow documentation

[Project overview](../README.md) · [中文使用说明](user-guide.zh-CN.md)

Most engineering reports are in Chinese. Each report describes the build it tested. For current deployment details, start with the [v0.1.7 release report](reports/v0.1.7.md).

## Engineering guides

- [Architecture](architecture.md) follows two rapid drags through the renderer, IPC and storage.
- [Database design](database-design.md) explains recurrence, exceptions and the schema 6 migration.
- [Performance](performance.md) traces a 100-event import from 3.03 seconds to 111 ms at P95.
- [Testing](testing.md) separates regression results from release checks and documents known gaps.

## Engineering case studies

| Question | Implementation | Evidence |
| --- | --- | --- |
| What happens when two edits race? | [Task repository](../src/main/db/task-repository.ts) | [Stale writes and recovery](reports/phase-b-1.md) |
| How does a second drag follow an event whose ID changed? | [Planning hook](../src/renderer/hooks/usePlanning.ts) | [Delayed responses](reports/phase-b-2.1.md) |
| How does a failed midnight rollover recover? | [Rollover scheduler](../src/renderer/hooks/rollover.ts) | [Retry behavior](reports/phase-b-2.2-r1.md) |
| Why did large imports slow down? | [Series queries](../src/main/db/series.ts) | [Measurements](reports/phase-b-4.1.md) · [Benchmark tools](../tools/perf/README.md) |
| How does deletion preserve overnight events? | [History transaction](../src/main/db/history.ts) · [Migrations](../src/main/db/migrations.ts) | [Clear History](reports/phase-b-4.3.md) |

## Releases and maintenance

- [Changelog](../CHANGELOG.md) · [Windows CI workflow](../.github/workflows/ci.yml)
- [v0.1.7 acceptance](acceptance/v0.1.7.md) · [Clear History walkthrough](acceptance/clear-history.md)
- [Development specification](../DayFlow_Development_Spec.md) · [Engineering backlog](phase-b-backlog.md)
- [Workspace management](workspace-management.md) · [Evidence retention](evidence-management.md)
- [Evidence manifest](acceptance/evidence-manifest.json) lists archive metadata. Private databases, test profiles and local archives are kept outside the repository.
- [All implementation reports](reports/) · [Historical acceptance records](acceptance/)
