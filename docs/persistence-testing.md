# Persistence integration tests

Run `node --test tests/integration/persistence.test.cjs` or `python -m unittest discover -s tests -v` from the repository root.

The harness executes the production workspace crypto, sync, journal flush and lock functions in an isolated Node VM with synthetic data, in-memory storage and mock file handles. No real workspace or cloud service is accessed. Source boundaries are checked explicitly. The harness stubs rendering, validation, checkpoint creation, calendar adoption and browser events; these tests do not establish actual snapshot restoration, auto-lock timer behavior, browser reload security, or Google Drive reliability. Simulated file writes are not a model of transactional filesystem writes. Full browser testing remains necessary.

The suite checks successful encrypted journal flush, storage failure and retry, manual lock ordering, lock failure behavior, local and remote sync changes, conflict preservation, pending journal deferral, and invalid linked file handling.
