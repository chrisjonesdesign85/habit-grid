# Functional regression suite — stage 4.1/4.2

Run `node --test tests/unit/functional.test.cjs` for the 26 named assertions, or `python -m unittest discover -s tests -v` to run the suite alongside existing build tests.

No npm packages required. The tests load original RC1 source fragments with Node's VM, freeze the local clock at December 15, 2026, noon, and isolate each test. Source boundaries are explicit and fail if moved. No browser storage, user files or Drive are accessed. This is a targeted logic harness, not a full application/browser execution. No production code is modified. Crypto, persistence, synchronization and UI testing are outside this stage.
