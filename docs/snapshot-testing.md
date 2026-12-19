# Snapshot lifecycle regression tests

Run `node --test tests/integration/snapshots.test.cjs` or the complete Python suite (`python -m unittest discover -s tests -v`).

The harness loads the production snapshots.js module in an isolated Node VM, with synthetic state and simulated storage results. It verifies completion ordering, failed writes, checkpoint cancellation, concurrent creation, deletion ordering and failure, retention, recovery and invalid data rejection. No real workspace data or keys are used. The mock queue does not test encryption itself, browser storage durability, multiple tabs, locking, or workspace key transitions. Those need separate verification.
