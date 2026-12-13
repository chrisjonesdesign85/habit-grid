# Browser regression testing

From the repository root, create package.json with `npm init -y` only if absent. Install `npm install --save-dev @playwright/test`, then `npx playwright install chromium firefox webkit`. Build with `python tools/build.py`. Run `npx playwright test --project=chromium`, then `npx playwright test` for all three engines.

The suite serves dist over loopback port 8765; close any other server on that port first. Browser contexts are isolated and use synthetic credentials and data. It does not use your actual workspace, Google Drive or browser profile. Fixed calendar date is December 15, 2026 UTC. The test suite is a development-only dependency. Add node_modules/, playwright-report/, and test-results/ to .gitignore if absent. Commit package.json, package-lock.json, playwright.config.cjs, tests/browser/workspace.spec.cjs, and this document.

Five scenarios per engine: creation and wrong password rejection, navigation and theme persistence, habit creation persistence, journal autosave and lock, recovery key download and password reset. This suite uses HTTP localhost, not file://; direct file launching, live Drive linking and actual idle timeout remain separate manual tests. Browser execution was not verified in the packaging environment; run Chromium first and inspect any failures before committing. Existing Python suites are unchanged.
