import subprocess
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class WorkspaceInterruptionTests(unittest.TestCase):

    def test_workspace_interruption(self):
        subprocess.run(
            [
                "node",
                "--test",
                str(
                    ROOT
                    / "tests"
                    / "integration"
                    / "workspace-interruption.test.cjs"
                ),
            ],
            cwd=ROOT,
            check=True,
        )


if __name__ == "__main__":
    unittest.main()