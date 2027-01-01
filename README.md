<div align="center">
  <img src="build/dayflow-logo-final.png" width="84" alt="">
  <h1>DayFlow</h1>
  <p><strong>A local-first desktop planner built for reliable everyday scheduling.</strong></p>
  <p>
    <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-2563EB">
    <img alt="Electron 45" src="https://img.shields.io/badge/Electron-45-155E75">
    <img alt="React 19" src="https://img.shields.io/badge/React-19-075985">
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6">
    <img alt="SQLite" src="https://img.shields.io/badge/SQLite-6D28D9">
  </p>
  <p><a href="#features">Features</a> · <a href="#architecture">Architecture</a> · <a href="#performance">Performance</a> · <a href="#development">Development</a> · <a href="docs/user-guide.zh-CN.md">中文指南</a></p>
</div>

![DayFlow showing a daily timeline, task list, and event details with sample data](docs/acceptance/v0.1.7/key/history-entry.png)

DayFlow puts timed events and untimed tasks side by side. Move one occurrence of a weekly meeting, plan an overnight trip, or pick up yesterday’s unfinished tasks. Everyday planning works offline without an account.

This personal software engineering project explores how a desktop planner can keep user edits consistent across calendar views, asynchronous saves, and database upgrades.

## Features

| Workflow | What you can do |
| --- | --- |
| Plan a day | Click to create a one-hour event, drag in 15-minute increments, or resize either edge. Overnight events retain their full duration. |
| Change a routine | Edit one occurrence or a series from a chosen date onward. Search active series in **Manage Series** and see results grouped by events and tasks. |
| Track tasks | Reorder tasks within completion groups and track goals by step. Unfinished non-recurring tasks carry forward automatically. |
| Import a schedule | Paste up to 100 events into **Quick Input**, resolve overlaps, and skip exact duplicates. |

Try pasting these two events into **Quick Input** with Ctrl+K. The `+1` marks an arrival on the following day.

```text
2027-01-05
10:00-11:30 Project studio
23:00-01:00+1 Night train
```

## Architecture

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

Importing a batch used to repeat work for series that had already ended. Filtering candidate series earlier cut **P95 latency for a 100-event import from 3.03 seconds to 111 ms** without adding an index or cache.

| Operation | Before (P95) | After (P95) | Reduction |
| --- | ---: | ---: | ---: |
| Import 100 events | 3,028.5 ms | 111.3 ms | 96.3% |
| Save an event | 57.0 ms | 19.0 ms | 66.7% |
| Switch dates | 81.2 ms | 57.5 ms | 29.2% |

The Phase B-4.1 benchmark used five years of synthetic data on one Windows x64 machine with unpacked Electron 45.7.0 builds. Results depend on workload and hardware. Dense days with 500 events and 500 tasks still took about a second to display.

[Benchmark report](docs/reports/phase-b-4.1.md) · [Reproduction guide](tools/perf/README.md)

## Testing and reliability

The [v0.1.7 release checks](docs/acceptance/v0.1.7.md) included 74 passing unit tests, three passing tests against the packaged app, and an isolated schema upgrade. The migration rolled back after an injected failure and succeeded on retry.

The earlier [Clear History regression run](docs/reports/phase-b-4.3.md) passed 282 of 284 source E2E cases on the first run. The IPC allowlist and window focus cases passed on targeted retest. Release validation used focused checks.

## Development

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

[Documentation index](docs/README.md) · [中文使用说明](docs/user-guide.zh-CN.md) · [v0.1.7 release report](docs/reports/v0.1.7.md)
