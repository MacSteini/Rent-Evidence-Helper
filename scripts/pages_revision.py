"""Allow publication only while the built revision is still at the tip of main."""

import os
import re
import subprocess


def current(ref: str, candidate: str) -> bool:
    if ref != "refs/heads/main" or not re.fullmatch(r"[0-9a-f]{40}", candidate):
        raise ValueError("Invalid Pages ref or candidate")
    row = subprocess.check_output(
        ["git", "ls-remote", "--exit-code", "--refs", "origin", ref], text=True
    )
    match = re.fullmatch(r"([0-9a-f]{40})\trefs/heads/main\n?", row)
    if not match:
        raise ValueError("Expected one main revision")
    head = match[1]
    if candidate != head:
        print(f"::notice::Skipping {candidate}. Check publication of main at {head}.")
        return False
    print(f"Verified candidate {candidate}")
    return True


if __name__ == "__main__":
    ok = current(os.environ["GITHUB_REF"], os.environ["CANDIDATE"])
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
        print(f"current={str(ok).lower()}", file=out)
