# Changelog

Selected changes in recent desktop releases. Earlier engineering records are available in the [report archive](docs/reports/).

## [0.1.7](https://github.com/TLzmmmmmmmm/DayFlow/compare/v0.1.6...v0.1.7)

### Added

- Preview and permanently remove past events and tasks with **Clear History**. Events crossing the selected midnight remain intact. Task eligibility uses the current plan date, including carryovers.
- Open a second instance with the same user profile to bring the existing window forward.

### Improved

- Protect edits from stale writes and keep drafts available when a conflicting title needs review.
- Keep consecutive moves of a recurring event attached to the same standalone exception.
- Retry failed midnight task carryovers and offer a manual retry if automatic recovery fails.
- Reduce repeated database queries for expired series during imports and navigation. See the [performance case study](docs/performance.md).
- Update the desktop runtime to Electron 45.8.3.

### Upgrade notes

Close DayFlow and back up the entire user data folder before upgrading. Schema 6 adds a history boundary to both kinds of series. Migration does not clear history. To return to 0.1.6, preserve newer data separately and restore the older app with its schema 5 backup.

[Release checks](docs/acceptance/v0.1.7.md) · [Deployment record](docs/reports/v0.1.7.md)

## [0.1.6](https://github.com/TLzmmmmmmmm/DayFlow/tree/v0.1.6)

- Search active event and task series in **Manage Series**. End a series while preserving past, current-day and completed occurrences.
- Click a blank timeline slot to create a one-hour event. The sidebar still defaults to 30 minutes.
- Improve drag position checks and handling of rapid consecutive moves.
- Track the origin of new detached event occurrences in schema 5.

[Deployment record](docs/reports/v0.1.6.md)

## [0.1.5](https://github.com/TLzmmmmmmmm/DayFlow/tree/v0.1.5)

- Move completed tasks below unfinished tasks and restore their previous order when reopened.
- Reorder tasks within each completion group and identify tasks carried over from an earlier date.

[Deployment record](docs/reports/v0.1.5.md)
