# Database design | What survives a schedule change?

[Documentation](README.md) · [Architecture](architecture.md) · [Schema definitions](../src/main/db/migrations.ts)

DayFlow stores ordinary events directly and computes recurring occurrences for a requested time window. A weekly workout can run indefinitely without preallocating a row for every Wednesday. Explicit state records the dates where the default rule no longer tells the whole story.

## Schema 6

Each relationship lists the parent first. Solid lines indicate that the parent key forms part of the child’s primary key. Dashed lines indicate other foreign keys. The tables below the diagram have no foreign keys to these groups.

```mermaid
erDiagram
    series ||--o{ event_rules : changes
    series ||--o{ occurrence_state : tracks
    occurrence_state ||--o| event_pins : preserves
    occurrence_state ||..o{ event_origins : identifies
    events ||--o| event_origins : references
    task_series ||--o{ task_rules : changes
    task_series ||--o{ task_state : tracks
    goals ||..o{ goal_steps : contains
```

| Independent table | Key | Purpose |
| --- | --- | --- |
| `tasks` | `id` | Original date, current plan date, order and completion of ordinary tasks |
| `task_order` | `day` | JSON sequence of keys for a date that can mix ordinary and recurring tasks |
| `settings` | `key` | JSON values for saved preferences |

The `goal_progress` view counts steps and non-null completion timestamps. A left join keeps goals with no steps visible. The [connection](../src/main/db/connection.ts) enables foreign keys, runs migrations and selects WAL journaling.

## One Wednesday changes

1. **Generate.** The `series` row holds the initial event rule. Later `event_rules` rows use `(series_id, since)` to identify changes. The [recurrence functions](../src/shared/recurrence.ts) compute matching dates.
2. **Move one occurrence.** The [series writer](../src/main/db/series.ts) marks the original `(series_id, start)` as excluded, inserts the modified event into `events` and records its original slot in `event_origins`. Friday still follows the rule.
3. **Move it again.** The standalone event keeps its new ID. Its source remains the original Wednesday slot. Deleting the standalone row cascades to its origin link. The exclusion can still suppress the original occurrence.
4. **Preserve an exception.** A pin can freeze the duration, title, notes and weekdays at an occurrence. The expansion path reads pinned instances separately to avoid drawing the same slot twice.

The origin table arrived in schema 5. Earlier detached events with no provable origin stay independent. Reconstructing ownership from a shared title could remove an unrelated event.

## Two different deletion policies

**Manage Series** ends a series while protecting history, today and completed instances. **Clear History** removes eligible records regardless of completion. Selecting January 15 uses local calendar midnight at the start of January 15.

| Record | Clear History result | Reason |
| --- | --- | --- |
| Jan 14, 23:00 to Jan 15, 00:00 | Removed | End equals the cutoff |
| Jan 14, 23:00 to Jan 15, 02:00 | Kept in full | End is after the cutoff |
| Task first planned Jan 12 and carried to Jan 15 | Kept | Current plan date controls eligibility |
| Completed task planned Jan 14 | Removed | Completion gives no exemption |

DayFlow uses fixed 24-hour calendar days. A time zone change leaves an entered clock time unchanged. The series stop bounds new starts. The separate `cleared_before` lower bound lets a long earlier occurrence cross midnight while suppressing shorter historical occurrences. Retained rules and source metadata mean clearing the calendar does not guarantee physical erasure of every stored value.

## Preview and commit

The [history repository](../src/main/db/history.ts) issues a single-use ticket containing a snapshot of the cutoff, local date, counts and two SQLite change indicators. `total_changes()` covers writes on the same connection. `data_version` detects commits by other connections. Matching counts alone would miss an edit that replaces one eligible record with another.

Commit consumes the ticket and recomputes the snapshot in an immediate transaction. A stale or empty selection fails. The write removes eligible rows, protects required origins and pins, advances existing series boundaries and checks for remaining eligible records before commit.

## Upgrade and recovery

Schema 6 adds nullable integer boundaries to `series` and `task_series`. Existing rows start with null boundaries. Migration itself clears no history. The migration validates schema definitions, integrity and foreign keys before it advances the version.

Before upgrading, close the app and back up the complete user data directory, including SQLite sidecar files. To roll back, preserve newer data separately and restore the matching older application and backup together. See the [deployment record](reports/v0.1.7.md).
