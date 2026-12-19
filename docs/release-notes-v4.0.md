# HABIT // GRID v4.0 — stable release

Release date: 2026-12-19
Accepted build: 06.47

## Highlights

- Monthly habit matrix, aligned daily completion telemetry, streaks and analytics.
- Customizable dashboard and themes, daily objectives, tasks, missions, focus and time tracking.
- Journal archive with search, calendar navigation, categories, tags, word counts and Markdown export.
- Unified encrypted workspace, autosave, passphrase recovery with a separately stored recovery key, encrypted backups and local snapshots.
- Optional Google Drive for desktop integration through user-authorized local file handles, with explicit conflict handling.
- Modular source architecture, repeatable single-file HTML build and automated regression tests.

## Acceptance evidence

- 51 browser test executions: passed (owner-reported).
- 126 Node unit and integration cases: passed during candidate verification.
- 13 Python discovery entries: passed during candidate verification; includes Node-test wrappers, so test totals overlap.
- Real-world local-file and Drive acceptance: passed (owner-reported).
- Locked npm dependency audit: zero vulnerabilities reported at audit time.

The stable package uses the identical accepted HTML and source. Only release documentation and checksums changed. The internal RC1 title is intentionally retained to avoid modifying the accepted runtime. This is not a security certification.

## Upgrade and installation

Download the standalone HTML. Before replacing an existing file, export an encrypted backup and verify that your recovery key is available. To retain access to local browser storage, keep the application's original filename and path and use the same browser profile. If local storage is unavailable, use the encrypted backup to open the workspace.

The source archive contains the build, the tests, documentation and the same standalone application under dist/habit-grid.html. Do not publish your actual journal, workspace JSON, backups, passphrase or recovery key.

See release-acceptance.md for scope and limitations and the README for installation and development.
