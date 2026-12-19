# HABIT // GRID — Remediation Tracker

## HG-001 — Incomplete Committed Build Source

**Category:** Build integrity  
**Priority:** High — Release blocker  
**Status:** Resolved

The repository excluded a required JavaScript source module because of an overly broad Git ignore rule.

**Remediation:** Added an explicit exception and committed the missing module.

**Verification:** Application build, JavaScript syntax, repeatable build and RC1 source equivalence tests passed using a fresh repository export.

## HG-002 — Missing Dependency Manifests

**Category:** Development supply chain  
**Priority:** Medium  
**Status:** Resolved

The repository excluded package.json and package-lock.json, preventing reliable installation of development dependencies.

**Remediation:** Added Git ignore exceptions and committed both dependency manifests.

**Verification:** Both manifests are present in the updated repository export.

## Verification Record

- Revision: d10b67bf9b518f5fa52c3806448d067166450e74
- Node.js: 22.16.0
- Python: 3.13.5
- Python regression test entries: 8 passed, 0 failed
- Browser execution: Not independently repeated
- Dependency vulnerability audit: Pending

## HG-004 — Snapshot Persistence and Workspace Lifecycle

Status: In progress

Implemented controls:
- Explicit encrypted storage results.
- Awaited safety checkpoints.
- Serialized snapshot creation and deletion.
- Automatic snapshot request coalescing.
- Workspace locking coordination.
- Snapshot admission control.

Outstanding controls:
- Preserve encrypted snapshots during workspace replacement.
- Report snapshot decryption failures.
- Prevent unsafe encryption key transitions.
- Verify failed transitions preserve existing workspace data.
- Verify snapshot accessibility after credential changes.

Affected modules:
- storage/snapshots.js
- storage/sync.js
- security/startup.js
- security/workspace-controls.js
- security/workspace-crypto.js

Regression baseline: 91 passing test executions.

## Batch 06.46 — Runtime replacement and credential hardening (2026-12-19)

**Status:** Implemented; automated non-browser regression checks passed. Browser acceptance remains open.

- HG-004: all five runtime replacement paths now prepare, checkpoint, persist and commit through shared transaction helpers. Same-key and cross-key link failure regressions, restore failure, remote-file recheck, and concurrent-edit regression added.
- HG-004: preserved encrypted archives are downloadable from the unlock screen or Settings. Open the old workspace with its original credentials to inspect its encrypted snapshot collection.
- HG-003: the startup passphrase is no longer retained in global state. Opening independently encrypted files requests their own passphrase. JavaScript cannot guarantee memory erasure; unlocked keys remain in memory as required.
- HG-005: check encrypted input size, envelope version, KDF iterations, base64 field shapes, password/recovery wrappers and ciphertext length before decryption; validate snapshot collection structure.
- HG-006: recovery metadata is staged before activation; same-page replacement gates coordinate snapshot operations and suspend focus/idle background operations. Storage writes check the last observed encrypted workspace revision and use Web Locks where supported. Without Web Locks, checking and writing are not atomic between tabs.
- Build/test: register workspace transaction tests with Python discovery; remove duplicate test cases; add npm script aliases.

**Remaining release gates:** real Playwright browser acceptance (45 scheduled executions, 15 scenarios across three browsers); real Chrome/Edge local-file and Google Drive desktop integration; dependency audit; interrupted multi-record storage replacement/cleanup recovery; broader schema validation and independent security review. This is not a claim of fully atomic transactions, complete vulnerability remediation, or a stable production release.

## Batch 06.47 — Interrupted replacement recovery (2026-12-19)

**06.46 acceptance:** user reports all 45 Playwright browser executions passed on their Windows machine.

**06.47:** implemented and tested at the storage/integration level. Both startup and runtime key replacements now use a small write-ahead intent marker referencing the verified old encrypted archive and the SHA-256 digest of the exact new encrypted revision. Before writing new records, the application checks that both old records still match the archive. A primary-write failure retains the original active records; a committed primary write with interrupted cleanup is reconciled on startup or the next authorized save. Unexpected workspace/snapshot revisions, invalid markers, or missing archives fail closed. The unlock screen can export current encrypted records without unlocking.

Linked-file synchronization also rechecks file contents after acquiring the writer, requests exclusive writers where supported, aborts on mismatch, and defers writes after failed local persistence.

Verification: 126 Node cases and 13 Python discovery entries passed (overlapping suites); 51 browser cases discovered, including two new interruption scenarios across three engines. Browser execution of this new batch is pending; 45 cases passed for the prior batch only, as reported by the user. Real Drive desktop behavior and dependency audit are still pending. Browser storage durability across power loss, fallback cross-tab races without Web Locks, and external file changes after final verification remain limitations.

## Release candidate packaging — 2026-12-19

Build 06.47 browser acceptance: owner reports **51/51 executions passed**. Clean-source verification: 126 Node cases and 13 Python entries passed (overlapping suites). npm audit of the locked npm inventory returned exit 0 with zero reported vulnerabilities. The standalone HTML remains byte-identical to the browser-accepted artifact. Static resource inspection found one inline script and no external resource-loading attributes or external CSS imports/URLs. Release notes, user guide, audit record and final real-device acceptance checklist added. Real Google Drive for desktop verification remains pending; broader schema testing and independent security review remain limitations. See docs/release-acceptance.md.

## Stable v4.0 acceptance — 2026-12-19

The project owner confirmed the remaining real-world acceptance tests passed. Build 06.47 is accepted for the stable v4.0 distribution; the runtime and standalone artifact have not changed since the 51-pass browser acceptance. No additional independent security audit was performed; documented residual risks remain. GitHub publication and tagging are separate from this packaging step. See docs/release-acceptance.md.
