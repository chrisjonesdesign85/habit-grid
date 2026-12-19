# Stable release acceptance — v4.0 / build 06.47

Date: 2026-12-19

## Frozen runtime

The original 06.47 project export was checked against every file in the delivered ZIP. The application source and dist/habit-grid.html in this release kit are unchanged from that accepted build. Only release documentation and checksum records were added or updated.

SHA-256 of dist/habit-grid.html:

    2d2a13f9285fdf19ce2a026f75a9fbe35ab4f615553e61e377f6840aea3d4dc5

## Evidence

| Gate | Result | Evidence |
|---|---|---|
| Clean extraction and Python build | Passed | Linux, fresh extraction without node_modules |
| Reproducible build / JavaScript syntax / historical RC1 integrity | Passed | Python test discovery, 13 entries total |
| Node unit and integration cases | Passed | 126 tests, 0 failures |
| Browser acceptance | Passed, owner-reported | 51 executions in Windows across the configured Chromium, Firefox and WebKit projects |
| Dependency vulnerability audit | Passed for locked inventory | npm audit --json returned exit 0 and zero reported vulnerabilities |
| Standalone resource inspection | Passed | One inline script, no external resource-loading attributes or external CSS imports/URLs found in the built HTML |
| Actual local-file Drive desktop sync | Passed, owner-reported | Owner confirmed real-world acceptance tests passed after the candidate was delivered |
| Independent security audit | Not performed | Not a claim of absence of vulnerability |

The Python discovery suite includes wrappers for Node tests, so the test counts are not additive. Browser test executions were reported by the owner and were not repeated in this Linux workspace. The npm audit result applies to the npm advisory database and the locked development dependencies at audit time, not the full application, browser, operating system or future advisories.

## Real-device acceptance — passed, owner-reported

On 2026-12-19 the owner confirmed that the real-world acceptance tests passed. Individual device logs, browser version, and optional conflict-test results were not separately supplied. The required release gate is accepted based on that report. The following checklist is retained for future releases and troubleshooting.

### Repeatable checklist (use disposable data)

Use a fresh desktop Chrome or Edge browser profile with the same direct-file launch mode you intend to use normally. Keep your real workspace and existing Drive files untouched.

1. Open dist/habit-grid.html directly from disk, create a synthetic workspace, and add a test habit/journal entry.
2. In Settings, generate, download, and activate a test recovery key. Export an encrypted backup. These are disposable credentials.
3. In Settings, select Create sync file; save it as a new test-only JSON file in your Google Drive for desktop folder. Wait until the app reports linked/saved and the Drive desktop client reports the file uploaded.
4. Add another habit or edit the journal. Wait for local save, select Sync now, and confirm the test Drive file updates.
5. Lock the workspace and unlock it again. Verify both entries remain available. (The file handle may need to be relinked after a lock/reload.)
6. In a separate disposable browser profile, open the same HTML, choose Open encrypted file, select the test Drive JSON, and use its passphrase. Verify the new entries. Check that creating a sync file with the same existing filename is refused, not silently overwritten; cancel the operating-system file picker if it warns of overwriting. Do not test this on an actual backup.
7. In the disposable profile, lock and use Recover with key, selecting the downloaded recovery file and a new passphrase. Verify the entries are still present. The original external test export retains its original passphrase.
8. Optional additional Drive conflict check: use two disposable profiles with the same copied test file; disconnect network sync or coordinate edits so they diverge, then explicitly link/review versions. Never resolve against a real workspace. Automated mocked-file regressions cover divergence and writer-acquisition races but are not proof of real Drive behavior.

Record browser, launch mode, confirmation that Drive uploaded, and test pass/fail. This was the last required product acceptance gate for declaring the tested feature set stable; independent review is recommended before distributing the app as a high-assurance security product.

## Known limitations

- JavaScript cannot guarantee erasure of plaintext and cryptographic keys from memory; browser/OS compromise and malicious extensions are out of scope.
- Browser storage is origin/profile dependent, quota-limited, and can be lost through eviction or clearing. Keep exported encrypted backups and recovery credentials separately. The write-ahead marker handles ordinary interrupted replacement but does not make localStorage a durable multi-record database.
- Cooperating contexts use Web Locks where available. Where unavailable, cross-tab compare/write races remain. Google Drive is an external writer and can still change a file after the final verification and before writer close.
- The app uses the browser's cryptography implementation. Markdown exports are plaintext; keep them out of shared folders unless you intend to share their content.
- Broader malformed-input/schema testing and an independent security review remain desirable. No external certification or complete vulnerability elimination is claimed.

## Repository release

Device acceptance is complete. The stable package is ready to publish. Commit the tested source and final documentation to the active development branch, review and merge into main using the normal GitHub workflow, then tag the merged commit v4.0.0 and publish the standalone HTML as a release asset. No external repository has been updated or tagged by this packaging operation.
