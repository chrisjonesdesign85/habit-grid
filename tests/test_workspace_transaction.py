import subprocess
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class WorkspaceTransactionTests(unittest.TestCase):

    def test_workspace_transaction(self):
        subprocess.run(
            [
                "node",
                "--test",
                str(
                    ROOT
                    / "tests"
                    / "integration"
                    / "workspace-transaction.test.cjs"
                ),
            ],
            cwd=ROOT,
            check=True,
        )


if __name__ == "__main__":
    unittest.main()