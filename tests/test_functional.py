"""Run the dependency-free Node functional suite from Python unittest."""
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]

class FunctionalTests(unittest.TestCase):
    def test_calendar_habits_tasks_and_validation(self):
        result = subprocess.run(
            ['node', '--test', str(ROOT / 'tests/unit/functional.test.cjs')],
            cwd=ROOT, capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
