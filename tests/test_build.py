import unittest
from pathlib import Path
import subprocess
import sys
import tempfile
import hashlib

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from build import assemble_script, build, SCRIPT_ORDER

class BuildTests(unittest.TestCase):
    def test_build(self):
        output = build().read_bytes()
        self.assertNotIn(b"@@STYLE@@", output)
        self.assertNotIn(b"@@SCRIPT@@", output)
        self.assertIn(
            (ROOT / "src/styles/core.css").read_bytes().replace(b"\r\n", b"\n"),
            output,
        )
        self.assertIn(assemble_script(), output)
    def test_javascript_syntax(self):
        with tempfile.TemporaryDirectory() as folder:
            script = Path(folder) / "assembled.js"
            script.write_bytes(assemble_script())
            subprocess.run(["node", "--check", str(script)], check=True)
    def test_manifest_unique(self):
        self.assertEqual(len(SCRIPT_ORDER), len(set(SCRIPT_ORDER)))
    def test_repeatable_build(self):
        self.assertEqual(build().read_bytes(), build().read_bytes())

if __name__ == "__main__":
    unittest.main()
