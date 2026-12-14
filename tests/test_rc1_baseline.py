import hashlib
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "releases/habit-grid-v4.0-rc1.html"

RC1_HTML_SHA256 = (
    "b2f698a8c8adf3d5c83fb5a5ad3ba75903"
    "c2d1a7a692b88758cff887003c523f"
)

RC1_SCRIPT_SHA256 = (
    "f7a38af51340a7a04bc40e7fab7c49b710"
    "634ba799217d1eff46e716077d81e3"
)


class RC1BaselineTests(unittest.TestCase):

    def test_archived_release_integrity(self):
        html = RELEASE.read_bytes().replace(b"\r\n", b"\n")
        digest = hashlib.sha256(html).hexdigest()

        self.assertEqual(digest, RC1_HTML_SHA256)

    def test_archived_script_integrity(self):
        html = RELEASE.read_bytes().replace(b"\r\n", b"\n")

        scripts = re.findall(
            rb"<script\b[^>]*>(.*?)</script\s*>",
            html,
            re.S | re.I,
        )

        self.assertEqual(len(scripts), 1)

        digest = hashlib.sha256(scripts[0]).hexdigest()

        self.assertEqual(digest, RC1_SCRIPT_SHA256)


if __name__ == "__main__":
    unittest.main()