# Habit Grid — maintenance batch 06.46

This package is based on the uploaded working-tree archive, including the user's existing uncommitted changes. No GitHub branch was modified. Existing RC1 release artifacts are unchanged.

## Install the update

Back up your local repository and any encrypted user workspace separately. Extract this archive over the source project, not over your Google Drive data folder. It contains no private workspace/secret keys, Git metadata, browser cache, or node_modules. Keep your existing .git directory and your data untouched.

From the project directory:

    npm ci
    npm test
    npm run build
    npx playwright install
    npm run test:browser

If dependencies and browser binaries are already installed, skip the installation commands. The distributable file is dist/habit-grid.html. Keep the file at your usual location to avoid changing browser-local storage scope.

## Changes

- Shared transaction for remote refresh, existing-file link, conflict resolution (use linked), encrypted JSON import, and legacy portable backup restore.
- Stage incoming workspace credentials and only activate after successful persistence. Preserve prior encrypted records before switching keys.
- Archive downloads on startup and in Settings; archived encrypted snapshot collection can be opened when its original key is unlocked and individual snapshots exported as encrypted workspaces.
- Explicit passphrase prompt for independently encrypted files instead of retaining the initial passphrase in a global.
- Validate encrypted envelope fields and file size; validate snapshot collection structure.
- Serialize cooperating browser storage writes using Web Locks when available, reject stale revisions, and reject concurrent modifications detected before replacement writes. Without Web Locks there remains a cross-tab check/write race.
- Recovery key activation saves staged metadata before publishing it in memory; cleanup and operation gates restored on error.
- Focus timer and idle/visibility listeners defer during gated replacement.
- Build and regression convenience scripts.

## Verification

- Node.js 24.24.0 / Python 3.12.16 on Linux: 114 Node test cases passed; 12 Python discovery entries passed (some wrap the Node suites, so do not add them as independent test cases).
- Reproducible standalone build, JavaScript syntax, archived baseline integrity, and whitespace check passed.
- Playwright: 45 cases discovered, but browser runtime missing; a Chromium smoke invocation failed at browser launch before application execution. No fresh browser pass is claimed.
- Dependency audit and physical Drive testing not performed.

## Important limitations

This is a test candidate, not a release certification. Key transitions use multiple localStorage records, so a crash between an encrypted workspace save and snapshot cleanup can still require archive recovery. Archives are kept inside browser storage and can be lost if site data is cleared; download them separately. Browser storage is quota-limited, and Web Locks support varies by browser and origin. Drive files can change between verification and file write; do not treat this as a distributed transaction. The application cannot protect an unlocked workspace from a compromised host, browser extension, or attacker with script execution. Do not delete your old backup until the browser acceptance suite and actual restore are verified.
