import unittest
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]

class BuildTests(unittest.TestCase):
    def test_build(self):
        subprocess.run([sys.executable, str(ROOT / "tools/build.py")], check=True)
        output = (ROOT / "dist/habit-grid.html").read_bytes()
        self.assertNotIn(b"@@STYLE@@", output)
        self.assertNotIn(b"@@SCRIPT@@", output)
        self.assertIn((ROOT / "src/styles/core.css").read_bytes(), output)
        self.assertIn((ROOT / "src/js/app.js").read_bytes(), output)
    def test_javascript_syntax(self):
        subprocess.run(["node", "--check", str(ROOT / "src/js/app.js")], check=True)

if __name__ == "__main__":
    unittest.main()
