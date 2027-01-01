# Architecture | Following a calendar edit

[Documentation](README.md) · [Database design](database-design.md) · [Testing](testing.md)

A user moves Wednesday’s workout twice before the first save returns. The first edit turns a generated occurrence into a standalone event with a new ID. The second drag already has a preview, but the renderer does not yet know which database row to update.

DayFlow lets the second preview move immediately. It delays the dependent write until it can name the target and check its last confirmed time.

## Process boundaries

| Component | Responsibility | Source |
| --- | --- | --- |
| React renderer | Displays calendar state, tracks in-flight operations and reconciles replies | [DayCalendar](../src/renderer/components/DayCalendar.tsx) · [usePlanning](../src/renderer/hooks/usePlanning.ts) |
| Preload | Publishes a typed API backed by a fixed list of IPC channels | [Bridge](../src/preload/index.ts) |
| Electron main | Owns the application window, database connection and handler registration | [Startup](../src/main/index.ts) |
| Planning handlers | Check the sender, validate request arguments and return structured errors | [IPC](../src/main/ipc/planning.ts) |
| Planning service | Wraps each calendar edit in an immediate SQLite transaction | [PlanningService](../src/main/services/planning-service.ts) |
| Repositories | Expand recurrence rules, compare expected state and write changes | [Series](../src/main/db/series.ts) · [Events](../src/main/db/event-repository.ts) |

The window uses context isolation and sandboxing with Node integration disabled. The main process checks the sending web contents, main frame and trusted URL. The preload allowlist limits the operations the page can invoke. Runtime schemas check incoming arguments even when a caller bypasses TypeScript.

## Two drags, one exception

The identifiers and times below are illustrative. The arrows show the logical request path through the bridge.

```mermaid
sequenceDiagram
    participant UI as Calendar
    participant IPC as Main process
    participant DB as SQLite
    UI->>IPC: events:series for Wednesday, move to 10 AM
    IPC->>DB: Exclude original slot, create event E and origin
    DB-->>IPC: Commit E at 10 AM
    Note over UI: Preview second drag to 11 AM while reply is pending
    IPC-->>UI: Confirm E at 10 AM
    UI->>IPC: events:update E, expect 10 AM, request 11 AM
    IPC->>DB: Begin immediate transaction and read E
    DB-->>IPC: Current row or no row
    alt Both endpoints match
        IPC->>DB: Update E to 11 AM and commit
        IPC-->>UI: Confirm final range
    else E was deleted or its range changed
        IPC->>DB: Roll back
        IPC-->>UI: Return conflict
    end
```

At pointer down, the calendar captures the pending request for the occurrence. Before sending the second write, it checks that the reply identifies a standalone event with a new ID and that both saved endpoints match the starting range of the second drag. If the first write fails or these checks fail, the dependent operation stops. The repository then checks the stored range again inside the transaction. An unrelated title change alone does not invalidate the move.

The [drag investigation](reports/phase-b-2.1.md) describes how tests delayed a real IPC response after the transaction had already committed. That distinction matters because a database rollback and a delayed acknowledgment leave different stored states.

## Why a single instance still needs conflict checks

Electron scopes its instance lock to the user data directory. A single window can still have an old editor draft, a new list refresh and a pending save. For task edits, the repository can reconcile compatible field changes. A retry after a title conflict stays bound to the value the user reviewed. A subsequent outside edit triggers another conflict. See [task writes](../src/main/db/task-repository.ts) and the [conflict review](reports/phase-b-1.md).

## Cost of synchronous storage

The renderer can request events, tasks and goals concurrently. The main process executes synchronous SQLite work for each request. Repeating hundreds of small calls can delay unrelated replies. The [performance case study](performance.md) shows how filtering series before expansion reduced this cost while keeping the transaction model intact.
