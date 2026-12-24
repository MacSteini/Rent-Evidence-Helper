import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import pages_revision

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github/workflows"
MAIN = "refs/heads/main"


class PagesWorkflowTests(unittest.TestCase):
    def test_both_publishers_check_their_own_revision_under_the_same_lock(self):
        for file, job, source in [
            ("pages.yml", "deploy", "needs.build.outputs.revision"),
            ("ons-data-refresh.yml", "refresh", "steps.push.outputs.sha"),
        ]:
            with self.subTest(workflow=file):
                workflow = (WORKFLOWS / file).read_text(encoding="utf-8")
                self.assertNotIn("\nconcurrency:", workflow)
                self.assertIn("    if: github.ref == 'refs/heads/main'", workflow)
                body = workflow.split(f"\n  {job}:\n", 1)[1]
                self.assertIn(
                    "    concurrency:\n      group: github-pages\n"
                    "      cancel-in-progress: false\n      queue: max\n",
                    body,
                )
                self.assertEqual(workflow.count("uses: actions/deploy-pages@"), 1)
                steps = body.split("\n      - ")[1:]
                publish = next(
                    i for i, s in enumerate(steps) if "uses: actions/deploy-pages@" in s
                )
                check = steps[publish - 1]
                self.assertIn("uses: actions/checkout@", "".join(steps[: publish - 1]))
                self.assertIn("id: revision", check)
                self.assertIn("CANDIDATE: ${{ " + source + " }}", check)
                self.assertIn("run: python3 scripts/pages_revision.py", check)
                condition = "steps.revision.outputs.current == 'true'"
                if job == "refresh":
                    changed = "steps.diff.outputs.changed == 'true'"
                    self.assertIn(f"if: {changed}\n", check)
                    condition = f"{changed} && {condition}"
                    push = next(s for s in steps if "id: push" in s)
                    self.assertIn(f"if: {changed}\n", push)
                    self.assertLess(
                        push.index("git commit -m"),
                        push.index("sha=$(git rev-parse HEAD)"),
                    )
                    self.assertLess(
                        push.index("sha=$(git rev-parse HEAD)"),
                        push.index("git push origin"),
                    )
                    self.assertLess(
                        push.index("git push origin"), push.index('echo "sha=$sha"')
                    )
                    self.assertIn("failure() && steps.push.outcome == 'success'", body)
                else:
                    self.assertIn(
                        "revision: ${{ steps.source.outputs.commit }}", workflow
                    )
                    self.assertIn(
                        "id: source\n        uses: actions/checkout@", workflow
                    )
                    self.assertIn("needs: build", body)
                self.assertIn(f"if: {condition}\n", steps[publish])


class PagesRevisionTests(unittest.TestCase):
    @patch("scripts.pages_revision.subprocess.check_output")
    def test_invalid_refs_candidates_and_remote_responses_fail_closed(self, lookup):
        sha = "a" * 40
        for ref, candidate in [("refs/tags/main", sha), (MAIN, ""), (MAIN, sha[:7])]:
            with self.assertRaises(ValueError):
                pages_revision.current(ref, candidate)
        lookup.assert_not_called()
        for row in ["", f"{sha}\trefs/heads/dev\n", f"{sha}\t{MAIN}\n" * 2]:
            lookup.return_value = row
            with self.assertRaises(ValueError):
                pages_revision.current(MAIN, sha)
        lookup.side_effect = subprocess.CalledProcessError(128, "git")
        with self.assertRaises(subprocess.CalledProcessError):
            pages_revision.current(MAIN, sha)

    def test_real_remote_advances_without_updating_the_build_checkout(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            env = {
                "PATH": os.environ["PATH"],
                "HOME": directory,
                "LC_ALL": "C",
                "GIT_CONFIG_NOSYSTEM": "1",
                "GIT_ALLOW_PROTOCOL": "file",
                "GITHUB_REF": MAIN,
                "GITHUB_OUTPUT": str(root / "output"),
            }

            def git(*args):
                return subprocess.check_output(
                    ["git", *args], cwd=root, env=env, text=True, stderr=subprocess.PIPE
                ).strip()

            def commit(label):
                git(
                    "-c",
                    "user.name=Test",
                    "-c",
                    "user.email=test@example.invalid",
                    "commit",
                    "-q",
                    "--allow-empty",
                    "-m",
                    label,
                )
                return git("rev-parse", "HEAD")

            def check(candidate, expected):
                output = root / "output"
                output.write_text("", encoding="utf-8")
                result = subprocess.run(
                    [sys.executable, "-B", pages_revision.__file__],
                    env={**env, "CANDIDATE": candidate},
                    cwd=root,
                    text=True,
                    capture_output=True,
                    check=False,
                )
                if expected is None:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(output.read_text(), "")
                else:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(output.read_text(), f"current={expected}\n")
                    if expected == "false":
                        self.assertIn("::notice::", result.stdout)

            git("init", "-q", "-b", "main")
            git("init", "-q", "--bare", "remote.git")
            git("remote", "add", "origin", str(root / "remote.git"))
            original = commit("Original")
            check(original, None)
            git("push", "-q", "origin", f"{original}:{MAIN}")
            check(original, "true")
            refreshed = commit("Refresh")
            git("push", "-q", "origin", f"{refreshed}:{MAIN}")
            check(original, "false")
            check(refreshed, "true")
            git("switch", "-q", "--detach", original)
            competing = commit("Competing refresh")
            with self.assertRaises(subprocess.CalledProcessError) as rejected:
                git("push", "-q", "origin", f"{competing}:{MAIN}")
            self.assertIn("non-fast-forward", rejected.exception.stderr)
            check(competing, "false")
            check(refreshed, "true")
