"""Offline regression checks for coordinated IPO refreshes."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import auto_update as auto


class AutomaticUpdateTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.target = Path(tmp.name) / "target"
        self.work = Path(tmp.name) / "candidate"
        self.target.mkdir()
        self.work.mkdir()
        self.seed = {}
        for market in auto.MARKETS:
            self.seed[market + ".json"] = {"status":"ok", "attemptedAt":"old", "updatedAt":"old", "records":[market]}
        self.seed["enrichment.json"] = {"markets":{m:{"stats":{"errors":0}} for m in auto.MARKETS}}
        self.seed["identity.json"] = {"records":{}}
        for name, value in self.seed.items():
            (self.target / name).write_text(json.dumps(value))
        self.calls = []

    def simulate(self, directory, script, *args, timeout=30):
        self.calls.append((script, args))
        if script == "refresh.py" and not args:
            for market in auto.MARKETS:
                path = directory / (market + ".json")
                path.write_text(json.dumps({**self.seed[path.name], "attemptedAt":"new", "updatedAt":"new"}))
        return 0

    def execute(self, callback, dry=False):
        with patch.object(auto, "run", side_effect=callback):
            return auto.update(self.target, self.work, dry)

    def test_dry_run_validates_all_five_without_publishing(self):
        self.assertEqual(self.execute(self.simulate, dry=True), 0)
        self.assertEqual(len([s for s,a in self.calls if "--validate-only" in a]), 3)
        self.assertEqual({p.name:json.loads(p.read_text()) for p in self.target.iterdir()}, self.seed)

    def test_partial_calendar_and_identity_timeout_do_not_block_other_markets(self):
        def collect(directory, script, *args, timeout=30):
            self.simulate(directory, script, *args, timeout=timeout)
            if script == "refresh.py" and not args:
                (directory / "us.json").write_text(json.dumps({**self.seed["us.json"], "status":"stale", "attemptedAt":"new"}))
                return 1
            return 124 if script == "identity.py" and not args else 0
        self.assertEqual(self.execute(collect), 2)
        self.assertIn(("identity.py", ("--retain-matches",)), self.calls)
        self.assertEqual(json.loads((self.target / "us.json").read_text())["updatedAt"], "old")
        self.assertEqual(json.loads((self.target / "hk.json").read_text())["updatedAt"], "new")

    def test_quote_provider_errors_are_detected_even_with_a_zero_exit_code(self):
        def collect(directory, script, *args, timeout=30):
            self.simulate(directory, script, *args, timeout=timeout)
            if script == "enrich.py" and "--limit" in args:
                path = directory / "enrichment.json"
                data = json.loads(path.read_text())
                data["markets"]["hk"]["stats"]["errors"] = 2
                path.write_text(json.dumps(data))
            return 0
        self.assertEqual(self.execute(collect), 2)

    def test_rejected_snapshot_prevents_replacement(self):
        def collect(directory, script, *args, timeout=30):
            self.simulate(directory, script, *args, timeout=timeout)
            return int(script == "identity.py" and "--validate-only" in args)
        with self.assertRaisesRegex(RuntimeError, "Validation failed"):
            self.execute(collect)
        self.assertEqual({p.name:json.loads(p.read_text()) for p in self.target.iterdir()}, self.seed)

    def test_simultaneous_edit_preserved(self):
        def collect(directory, script, *args, timeout=30):
            self.simulate(directory, script, *args, timeout=timeout)
            if script == "enrich.py":
                (self.target / "cn.json").write_text("external change")
            return 0
        with self.assertRaisesRegex(RuntimeError, "changed during collection"):
            self.execute(collect)
        self.assertEqual((self.target / "cn.json").read_text(), "external change")
        self.assertEqual(json.loads((self.target / "us.json").read_text()), self.seed["us.json"])
