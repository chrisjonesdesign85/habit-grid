# Habit Grid — maintenance batch 06.47

Based on the previously delivered batch 06.46, for which the user reported all 45 Playwright executions passed. No GitHub branch or user's local data was modified.

## What changed

- Crash/interruption recovery for workspace replacements using a write-ahead marker. This is a small metadata record, not a plaintext backup. The verified archive retains the old encrypted workspace and old encrypted snapshots.
- Before the primary write, the encrypted new revision is hashed and the intent marker is persisted. A failed primary write leaves original records intact. If the primary write committed but cleanup did not finish, the next unlock reconciles the marker and removes only the already-archived snapshot collection. If state is unexpected, the app refuses to delete or overwrite the records.
- Current encrypted workspace and snapshot download buttons are available in the startup archive section. Use original credentials to open exported backups. If an ambiguous interrupted transition prevents access, download active and archived encrypted records and recover in a separate browser profile rather than clearing the existing profile.
- Linked-file writes request exclusive writers where supported, re-read the file after writer acquisition, abort if it changed, and avoid disk writes when local encrypted persistence failed.

## Verification

- 126 Node tests passed, including 10 interruption cases and two new persistence/Drive race tests.
- 13 Python discovery entries passed; these include wrappers around several Node suites and should not be added as independent tests.
- Standalone build, JavaScript syntax, historical RC1 integrity, and whitespace checks passed.
- The previous 45 Playwright executions passed according to the user. Batch 06.47 adds two browser scenarios, for 51 total executions. Browser executables are not installed in the development workspace; rerun the full browser suite locally.
- Real Google Drive desktop integration and npm dependency audit not run.

## Installation and acceptance

Keep the existing .git directory and private data intact. Make a backup, extract this package over your source repository, then run:

    npm test
    npm run test:browser

The built dist/habit-grid.html is included. Keep its usual filename and path if replacing your installed local HTML; browser storage scoping can vary if its location changes.

## Limitations

The write-ahead marker is recovery logic for ordinary interruption between storage operations; localStorage is not a database with guaranteed durable multi-record transactions, especially during operating-system crash, quota exhaustion or storage eviction. Web Locks coordinate cooperating browser contexts where available. Without that API there remains a race between checking and writing shared storage. The linked file can still change outside the browser between the last verification and writer close. Exclusive-writer support varies; real Drive desktop integration and broader schema validation, dependency scanning, and independent security review remain release gates.
