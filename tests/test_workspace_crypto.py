"""Run workspace crypto and mocked persistence regression tests."""
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]

class WorkspaceCryptoTests(unittest.TestCase):
    def test_workspace_crypto(self):
        result = subprocess.run(['node', '--test', str(ROOT / 'tests/unit/workspace-crypto.test.cjs')], cwd=ROOT, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
