# HABIT // GRID v4.0 — stable release

Accepted development build: **06.47 (2026-12-19)**. The included standalone HTML is byte-for-byte identical to the artifact for which the project owner reported all 51 Playwright browser tests passed. The project owner subsequently confirmed that the real-world acceptance tests passed. The in-app title remains 4.0 RC1 because the exact accepted runtime is frozen; v4.0 is the distribution release designation.

## Run the app

Open **dist/habit-grid.html** directly in a desktop browser. No server or runtime package installation is required. Chrome or Edge desktop is recommended for the optional File System Access API used by the Drive for desktop integration. Other browsers can use encrypted file export/import.

Keep the HTML at the usual path and use the same browser profile to preserve access to browser-local data. Back up your encrypted data and recovery key before replacing the file. Do not place plaintext exports or recovery keys in a public repository.

1. Create a workspace with a strong passphrase or open an existing encrypted workspace JSON.
2. In Settings, generate a recovery key, download its file and activate it. Keep the key in a separate secure location.
3. Use Export backup to download the encrypted workspace. Make and export another backup after changing recovery settings. Old exports retain the credentials that applied when they were created.
4. To use Google Drive for desktop, choose Create sync file for a new file in a synchronized folder, or Link Drive file for an existing encrypted file. The browser writes a local file; Google Drive for desktop handles uploading it. There is no Google OAuth or direct cloud API.
5. Keep independent backups. Local snapshots and preservation archives live in browser storage and are not a substitute for an external backup.

Locking requires an encrypted save to complete. If saving fails, export a backup rather than closing the workspace. Recovery archives can be downloaded from Settings or the unlock screen.

## Develop

    npm ci
    npm run build
    npm test
    npm run test:node
    npx playwright install
    npm run test:browser
    npm audit

Node 20+ is required by the locked development dependency. Python 3 and Node are needed for the development build/test commands; the distributed HTML has no npm runtime dependencies.

## Release acceptance

See docs/release-acceptance.md for verification evidence, the completed real-device acceptance test and known limitations. See docs/security/remediation-tracker.md for historical fixes and docs/maintenance-batch-06.47.md for interruption recovery behavior.

This package is the stable v4.0 release for the tested feature set, not an independent security certification. Do not remove previous backups until you have verified restoration.
