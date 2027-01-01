<div align="center">
  <img src="build/dayflow-logo-final.png" width="84" alt="DayFlow logo">
  <h1>DayFlow</h1>
  <p><strong>A local-first desktop planner built for reliable everyday scheduling.</strong></p>
  <p>
    <a href="https://github.com/TLzmmmmmmmm/DayFlow/actions/workflows/ci.yml"><img alt="CI on main" src="https://github.com/TLzmmmmmmmm/DayFlow/actions/workflows/ci.yml/badge.svg?branch=main"></a>
    <img alt="Windows x64" src="docs/assets/badges/windows.svg">
    <img alt="Electron 45" src="docs/assets/badges/electron.svg">
    <img alt="React 19" src="docs/assets/badges/react.svg">
    <img alt="TypeScript" src="docs/assets/badges/typescript.svg">
    <img alt="SQLite" src="docs/assets/badges/sqlite.svg">
  </p>
  <p><a href="#features">Features</a> · <a href="#architecture">Architecture</a> · <a href="#performance">Performance</a> · <a href="#development">Development</a> · <a href="docs/user-guide.zh-CN.md">中文指南</a></p>
</div>

![DayFlow Schedule showing a student's classes, coding sessions, tasks, and 60% progress toward an internship preparation goal](docs/assets/schedule.png)

DayFlow puts your calendar, tasks, and goals side by side. Overnight events keep their full duration, and unfinished one-off tasks carry forward automatically. Everything works offline without an account.

This personal software engineering project explores how a desktop planner can keep user edits consistent across calendar views, asynchronous saves, and database upgrades.

## Features

### Interactive scheduling

Click an empty slot to create a one-hour event. Drag it to a new time, then resize either edge in 15-minute increments.

![Project Review moves from 11 AM to 2 PM and extends to 3:30 PM](docs/assets/interactive-scheduling.gif)

### Recurring events

Schedule a workout every Monday, Wednesday, and Friday. Move Wednesday’s session an hour later and Friday’s still starts at 9 AM.

![A Monday, Wednesday, and Friday workout series with a single Wednesday exception](docs/assets/recurring-events.gif)

### Task management

Drag a task into priority order. Check it off to move it below unfinished work, then uncheck it to restore its place.

![Write API docs moves to second place, joins the completed group, and returns to second place](docs/assets/task-management.gif)

### Quick Input

Press **Ctrl+K** to paste up to 100 events. Review a 30-minute overlap, skip the conflicting event, and import the other four together.

![Quick Input detects a conflict between Code Review and Research Seminar before adding four events to the timeline](docs/assets/quick-input.gif)

Try an overnight trip. The `+1` marks an arrival on the following day.

```text
2027-01-05
10:00-11:30 Project studio
23:00-01:00+1 Night train
```

## Architecture

[Process boundaries and write sequence](docs/architecture.md) · [SQLite data model](docs/database-design.md)

```mermaid
flowchart TD
    UI["React renderer · FullCalendar"] <-->|Typed planning API| Bridge["Electron preload · contextBridge"]
    Bridge <-->|Allowed IPC channels| Main["Main process · request validation"]
    Main --> Repo["Repositories · recurrence and transactions"]
    Repo --> DB[("SQLite · better-sqlite3")]
```

The renderer runs in a sandbox with Node integration disabled. The [preload bridge](src/preload/index.ts) exposes a fixed set of operations. The [main process](src/main/ipc/planning.ts) validates requests and owns database access.

### Engineering highlights

- **Rapid edits.** Moving a recurring event can create a new standalone event ID. If another drag starts before the first save returns, DayFlow uses the confirmed identity for the next write. [Drag investigation](docs/reports/phase-b-2.1.md)
- **Conflicting writes.** A transaction compares the original state with the current record. Compatible field changes can merge. When edits conflict, users can keep their drafts and retry. [Conflict handling](docs/reports/phase-b-1.md)
- **History deletion.** A preview becomes invalid if the data changes before confirmation. Per-series cutoffs prevent old occurrences from reappearing when a series is extended. An event that crosses the cutoff stays intact. [Deletion transaction](src/main/db/history.ts)

## Performance

[Read the query optimization case study](docs/performance.md)

Importing a batch used to repeat work for series that had already ended. Filtering candidate series earlier cut **P95 latency for a 100-event import from 3.03 seconds to 111 ms** without adding an index or cache.

| Operation | Before (P95) | After (P95) | Reduction |
| --- | ---: | ---: | ---: |
| Import 100 events | 3,028.5 ms | 111.3 ms | 96.3% |
| Save an event | 57.0 ms | 19.0 ms | 66.7% |
| Switch dates | 81.2 ms | 57.5 ms | 29.2% |

The Phase B-4.1 benchmark used five years of synthetic data on one Windows x64 machine with unpacked Electron 45.7.0 builds. Results depend on workload and hardware. Dense days with 500 events and 500 tasks still took about a second to display.

[Benchmark report](docs/reports/phase-b-4.1.md) · [Reproduction guide](tools/perf/README.md)

## Testing and reliability

[Test strategy, failure cases and limits](docs/testing.md)

The [v0.1.7 release checks](docs/acceptance/v0.1.7.md) included 74 passing unit tests, three passing tests against the packaged app, and an isolated schema upgrade. The migration rolled back after an injected failure and succeeded on retry.

The earlier [Clear History regression run](docs/reports/phase-b-4.3.md) passed 282 of 284 source E2E cases on the first run. The IPC allowlist and window focus cases passed on targeted retest. Release validation used focused checks.

## Development

[Windows CI](.github/workflows/ci.yml) runs type checking, lint, unit tests and the application build. Interactive Electron tests and installer validation run separately.

The project is available as source. The validated setup uses Windows x64, Node.js 26.13.1 and npm 11.20.0. Use a separate Windows account or disposable environment if you have an existing DayFlow installation.

```powershell
git clone https://github.com/TLzmmmmmmmm/DayFlow.git
cd DayFlow
npm.cmd ci
npm.cmd run dev
```

| Command | Purpose |
| --- | --- |
| `npm.cmd run typecheck` | Check TypeScript types |
| `npm.cmd run lint` | Run ESLint |
| `npm.cmd test` | Run Vitest unit tests |
| `npm.cmd run build` | Build the application |
| `npm.cmd run test:e2e` | Run Playwright tests on an interactive desktop |
| `npm.cmd run dist:win` | Build a Windows x64 NSIS installer locally |

## Data and recovery

DayFlow uses fixed 24-hour calendar days. Changing time zones leaves the entered clock times unchanged. Data stays in local SQLite storage without application-level encryption, automatic backups, or cloud sync. **Copy Context** puts selected data on the clipboard for manual sharing.

**Clear History is permanent.** Before deleting history or upgrading, close DayFlow and back up the entire `%APPDATA%\DayFlow` folder. To roll back from schema 6, restore the matching pre-upgrade data and application together.

[Changelog](CHANGELOG.md) · [Documentation index](docs/README.md) · [中文使用说明](docs/user-guide.zh-CN.md) · [v0.1.7 release report](docs/reports/v0.1.7.md)
