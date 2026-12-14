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