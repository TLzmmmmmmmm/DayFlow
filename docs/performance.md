# Performance | Why importing 100 events took three seconds

[Documentation](README.md) · [Benchmark tools](../tools/perf/README.md) · [Original measurements](reports/phase-b-4.1.md)

On a five-year synthetic calendar, a 100-event import took **3,028.5 ms at P95**. After two repository query changes the same workload took **111.3 ms**. The improvement came from skipping series that could no longer contribute an occurrence to the requested window.

## Where the time went

Quick Input selects colors for newly created events. Each selection can read the day’s schedule and adjacent intervals. The old query considered series that started before the end of that window, including years of expired schedules. For each root, the main process prepared and executed synchronous queries for rules, pins and saved state. A batch repeatedly paid that cost.

The benchmark isolated this behavior by loading calendars with increasing numbers of ended series while keeping the visible result empty. In the archived deletion scenario with 5,000 roots of each kind, an event lookup executed 15,002 driver statements before the change and two afterward. Both versions returned zero visible events. That experiment separates the cost of considering old series from the cost of rendering the calendar.

## Why filtering by end date alone loses events

Suppose a series ends on Friday. Its last occurrence starts Friday at 23:00 and ends Saturday at 02:00. A lookup for Saturday must still return it. A previous rule might also have had a longer duration than the latest one.

The revised queries keep a conservative set of candidates. Existing expansion code decides which occurrences actually appear.

| Query | Reasons to keep a candidate |
| --- | --- |
| [Event series](../src/main/db/series.ts) | Open series, a base or rule duration that may reach the window, an overlapping pin, or preserved state beyond the stop |
| [Task series](../src/main/db/task-repository.ts) | Open series, a stop after the lower bound, or a named, non-excluded state in the requested interval |

SQLite still scans series roots. Correlated existence checks use existing composite keys. Fewer calls across the JavaScript and SQLite boundary do not imply constant-time queries. The change kept the existing indexes, transaction boundaries and sort order.

## Results on the mixed five-year fixture

The initial dataset had 47,918 rows across business tables. It included 18,251 stored events, 27,375 ordinary tasks and 508 series roots across events and tasks. Of those roots, 500 were historical. The selected day returned 18 events and 18 tasks including generated occurrences.

| Measurement | Baseline P95 | Optimized P95 | Reduction |
| --- | ---: | ---: | ---: |
| Import 100 events | 3,028.5 ms | 111.3 ms | 96.3% |
| Navigate to another day | 81.2 ms | 57.5 ms | 29.2% |
| Receive event save confirmation | 57.0 ms | 19.0 ms | 66.7% |
| See the saved event on screen | 63.1 ms | 58.5 ms | 7.3% |

A faster write acknowledgment only partly shortened the visible update. Refreshing lists, scheduling frames and rendering the calendar still take time. The timings come from separate measurements and their percentiles cannot be subtracted to estimate rendering cost.

## Method and limits

- **Builds.** Phase B-4.1 compared application code from `2de1c95` and `b4b6d5f` on Windows x64, Electron 45.7.0 and schema 5. The subsequent v0.1.7 release uses Electron 45.8.3 and schema 6.
- **Environment.** One Intel Core Ultra 9 275HX machine with NVMe storage, a 1405 × 902 application viewport and device pixel ratio 1. Synthetic seed 417. Other automation ran concurrently.
- **Sampling.** After warmup, 60 date switches and 30 samples per other interaction. The report uses nearest-rank P95 and retains slow samples. With 30 observations, the 29th sorted value determines P95.
- **Correctness.** The comparison checked ordered outputs, exceptions, conflicts, stored state and reopened databases. The [tool guide](../tools/perf/README.md) describes the reference build, synthetic fixtures and normalization of generated IDs.
- **Limits.** Manage Series showed no meaningful gain. A dense day with 500 ordinary events and 500 ordinary tasks still took roughly 0.83–1.01 seconds to display in five trials. A future investigation should measure rendering and layout separately before changing SQL again.
