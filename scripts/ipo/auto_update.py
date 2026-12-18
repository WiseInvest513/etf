"""Refresh only IPO files. Exit 0 on success, 2 for partial data, 1 on unsafe changes."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from refresh import MARKETS, OUT, atomic_write

HERE = Path(__file__).resolve().parent
FILES = tuple(f"{market}.json" for market in MARKETS) + ("enrichment.json", "identity.json")


def run(directory, script, *args, timeout=30):
    try:
        return subprocess.run(
            [sys.executable, "-B", str(HERE / script), *args],
            env={**os.environ, "WISETICKS_IPO_WORKDIR": str(directory)}, timeout=timeout,
        ).returncode
    except subprocess.TimeoutExpired:
        print(f"{script} timed out after {timeout}s", file=sys.stderr)
        return 124


def update(target, work, dry_run=False):
    # Snapshot the inputs before any network request. Other projects may be
    # editing this checkout while the three independent markets are fetched.
    original = {name: (target / name).read_bytes() for name in FILES}
    for name, raw in original.items():
        (work / name).write_bytes(raw)

    partial = run(work, "refresh.py", timeout=720) != 0
    if run(work, "enrich.py", "--limit", "12", timeout=300):
        partial = True
        (work / "enrichment.json").write_bytes(original["enrichment.json"])
    if run(work, "identity.py", timeout=180):
        partial = True
        (work / "identity.json").write_bytes(original["identity.json"])
        if run(work, "identity.py", "--retain-matches"):
            raise RuntimeError("Could not verify previously stored company profiles")

    for script in ("refresh.py", "enrich.py", "identity.py"):
        if run(work, script, "--validate-only"):
            raise RuntimeError(f"Validation failed: {script}")

    verified = {name: json.loads((work / name).read_bytes()) for name in FILES}
    for market in MARKETS:
        name = f"{market}.json"
        snapshot = verified[name]
        before = json.loads(original[name])
        stats = verified["enrichment.json"]["markets"][market]["stats"]
        changed = snapshot.get("attemptedAt") != before.get("attemptedAt")
        if not changed or snapshot["status"] != "ok" or stats.get("errors"):
            partial = True
        if before["records"] and not snapshot["records"]:
            raise RuntimeError(f"Refusing empty {market} snapshot")
        print(market, snapshot["status"] if changed else "not refreshed",
              "last full:", snapshot.get("updatedAt"), "quote errors:", stats.get("errors", 0))
    if dry_run:
        print("Dry run: no snapshots written")
    else:
        if any((target / name).read_bytes() != original[name] for name in FILES):
            raise RuntimeError("IPO files changed during collection; keeping the newer local version")
        for name, data in verified.items():
            if data != json.loads(original[name]):
                atomic_write(target / name, data)
    return 2 if partial else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Fetch and verify without replacing files")
    args = parser.parse_args()
    with Path(__file__).open("rb") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("IPO update already running, skipping duplicate run")
            return 0
        with tempfile.TemporaryDirectory(prefix="wiseticks-ipo-") as directory:
            return update(OUT, Path(directory), args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
