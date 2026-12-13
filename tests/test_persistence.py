"""Execute isolated journal, lock and sync integration tests."""
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]

class PersistenceTests(unittest.TestCase):
    def test_persistence_integration(self):
        result = subprocess.run(['node', '--test', str(ROOT / 'tests/integration/persistence.test.cjs')], cwd=ROOT, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
