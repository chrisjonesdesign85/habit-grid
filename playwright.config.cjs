const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/browser', timeout: 60000, expect: { timeout: 15000 },
  workers: 1, use: { acceptDownloads: true, timezoneId: 'UTC' },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
  webServer: { command: 'python -m http.server 8765 --bind 127.0.0.1 --directory dist', url: 'http://127.0.0.1:8765/habit-grid.html', reuseExistingServer: false },
});
