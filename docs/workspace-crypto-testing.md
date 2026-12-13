# Workspace crypto regression tests

Run `node --test tests/unit/workspace-crypto.test.cjs` or `python -m unittest discover -s tests -v`.

The harness evaluates the actual ordered workspace-crypto.js source in an isolated Node VM with native Web Crypto, in-memory storage and a stub status element. It never opens real user files. It checks password and recovery wrapping, simulated password reset, nonce uniqueness, authenticated decryption, format rejection, queued persistence and simulated storage failure. The reset test composes actual crypto functions, not the startup form. It does not exercise the browser login, file picker, recovery download, journal autosave, lock lifecycle, real localStorage or Drive sync. A passing suite is not a security audit.

No production files or dependencies changed. Keep the RC1 equivalence test intact.
