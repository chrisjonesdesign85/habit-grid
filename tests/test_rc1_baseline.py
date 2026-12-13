import unittest
from pathlib import Path
import sys
import hashlib
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from build import assemble_script

class RC1BaselineTests(unittest.TestCase):
    def test_rc1_script_equivalence(self):
        # Temporary refactor guard: update/remove only when intentional behavior changes begin.
        self.assertEqual(hashlib.sha256(assemble_script()).hexdigest(), "f7a38af51340a7a04bc40e7fab7c49b710634ba799217d1eff46e716077d81e3")
