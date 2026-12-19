# Browser regression testing

From the repository root, install the exact locked development dependencies:

    npm ci
    npx playwright install chromium firefox webkit
    npm run build
    npm run test:browser

To run Chromium only: npx playwright test --project=chromium

The suite serves dist over loopback port 8765, so close any server using that port first. Browser contexts are isolated and use synthetic credentials and data; they do not connect to your actual Google Drive. The build fixes the synthetic calendar date for browser fixtures to December 15, 2026 UTC where applicable.

Build 06.47 has 17 scenarios across three browser projects (51 executions), covering workspace creation/unlock, incorrect passwords, navigation, theme, habit and journal persistence, recovery keys, credential changes, snapshot and archive integrity, invalid imports, interrupted replacement, and failed storage operations. The project owner reported all 51 passed on Windows. Browser executable availability in the Linux packaging environment was insufficient to repeat the browser suite there. See release-acceptance.md for evidence and separate real-device checks.
