# Development dependency audit

Date: 2026-12-19

Command: npm audit --json --fetch-retries=0 --fetch-timeout=8000

Environment: Node.js v24.24.0, npm 11.21.3.

Exit status: 0. npm audit returned report version 2, empty vulnerabilities map, and zero info, low, moderate, high and critical findings. Three locked npm development package entries: @playwright/test, playwright and playwright-core, all at version 1.66.0. The root package declares no production dependencies. One environment-config deprecation warning was emitted for http-proxy; it did not cause audit failure.

Scope: advisory results for this lockfile only. The standalone HTML has no npm runtime dependencies. This is not an audit of browser/OS security or a complete application vulnerability assessment. Rerun npm audit after dependency updates.
