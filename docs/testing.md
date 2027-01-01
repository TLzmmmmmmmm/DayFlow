# Testing | From a gesture to a persisted result

[Documentation](README.md) · [Architecture](architecture.md) · [Release acceptance](acceptance/v0.1.7.md)

A drag can look correct even when its write fails. DayFlow tests compare the preview, the request sent through Electron, the save response and the record read back from SQLite. Restart checks cover cases where a temporary UI state could hide a missing write.

## Three failures worth testing

### 1. Two missed moves can cancel out

Move an event forward one hour and back one hour. A test that checks only its final position also passes if neither move persisted.

In a [negative control](reports/phase-b-2.1.md), a database trigger rejected both writes in the [opposite moves test](../tests/e2e/drag-r2.spec.ts). The endpoint check passed. The per-operation check detected the first missing save. Collecting a trace during the sequence allows rapid input without inserting a wait for every save.

### 2. A delayed response can supply a new identity

Moving a generated occurrence creates a standalone event. The test holds the first response after SQLite commits, then releases it at different points during a second gesture. It checks the final time, the new ID, the original exclusion and the source link. A second scenario forces the initial insert to fail. A dependent move must never land on a different event.

### 3. A deletion preview can be stale even when counts agree

Preview deletion, replace an eligible record with another and confirm the old preview. The counts still match. The transaction must reject the old ticket. The [repository tests](../tests/unit/history.test.ts) also cover cancellation, migration from schema 5, rollback of a failed deletion, cross-midnight exceptions and reopening the database. The [Electron test](../tests/e2e/history.spec.ts) exercises the user-facing flow with synthetic data.

## Reading the release evidence

| Scope | Recorded result | Interpretation |
| --- | --- | --- |
| [Clear History source E2E](reports/phase-b-4.3.md) | 282 of 284 on the full run | Two targeted retests passed. There was no second complete run. |
| [v0.1.7 unit tests](reports/v0.1.7.md) | 74 of 74 | Release build checks, including repository behavior |
| [v0.1.7 packaged app](acceptance/v0.1.7.md) | 3 of 3 targeted checks | Clear History protection, native SQLite persistence and task grouping |
| [Upgrade and recovery](reports/v0.1.7.md) | Rollback and retry passed | An injected migration failure rolled back to schema 5 on a synthetic database. The retry succeeded. A separate isolated copy also migrated successfully. |

The source E2E failures had different explanations. The allowlist expectation omitted three new history channels. The test updated the exact list and added invalid requests. The other case timed out waiting for a window to lose focus. It passed in isolation with the original assertion and the cause remains open.

## Run a focused check

Use the [Windows setup](../README.md#development) in a clean checkout with disposable profiles. From the repository root, after installing dependencies, run the history tests with the local Vitest installation.

```powershell
npm.cmd test -- tests/unit/history.test.ts
```

For interactive regression testing, use the managed runner described in the [development guide](user-guide.zh-CN.md). Keep source and packaged runs separate. An environment variable pointing at a packaged executable changes which build is exercised. Use generated data for destructive tests.

## Evidence retention

The [managed test workspace](reports/phase-b-3.1-r1.md) tracks attempts, retries and worker output even when Electron fails to launch. A passing retry leaves the original failure available for investigation. Inconsistent run summaries require review before cleanup.

The [manifest](acceptance/evidence-manifest.json) publishes metadata and hashes. The private traces, local database copies and archives stay outside the repository. The manifest alone cannot reproduce a private run.
