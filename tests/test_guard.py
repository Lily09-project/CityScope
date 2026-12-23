import copy
import json
from pathlib import Path
import unittest
from snapshot_guard import choose, verify_archive
from tempfile import TemporaryDirectory


class SnapshotTests(unittest.TestCase):
    def test_restore_archive(self):
        published = Path("public/taipei.json")
        with TemporaryDirectory() as folder:
            restored = Path(folder) / "prior.json"
            restored.write_bytes(published.read_bytes())
            verify_archive(published, restored)
            restored.write_bytes(restored.read_bytes()[:-4])
            with self.assertRaises(ValueError):
                verify_archive(published, restored)

    def test_corrupted_snapshots(self):
        old = json.loads(Path("public/taipei.json").read_bytes())
        for kind in ["missing", "duplicate", "district", "digest", "count", "drop"]:
            with self.subTest(kind=kind):
                candidate = copy.deepcopy(old)
                if kind == "missing":
                    candidate["housing"]["periods"].pop()
                elif kind == "duplicate":
                    candidate["housing"]["periods"][2] = candidate["housing"]["periods"][1]
                elif kind == "district":
                    candidate["housing"]["byArea"].popitem()
                elif kind == "digest":
                    candidate["sha256"]["bike"] = "b" * 64
                elif kind == "drop":
                    candidate["places"]["parks"] = candidate["places"]["parks"][:200]
                    candidate["stats"]["parks"][2] = 200
                else:
                    candidate["places"]["parks"].pop()
                with self.assertRaises(ValueError):
                    choose(old, candidate, "schedule")

    def test_mixed_dates(self):
        old = json.loads(Path("public/taipei.json").read_text(encoding="utf8"))
        new = copy.deepcopy(old)
        self.assertIs(choose(old, new, "schedule"), new)
        new["sources"]["parks"]["fetched"] = "2020-01-01T00:00+08:00"
        new["sources"]["bike"]["fetched"] = "2030-01-01T00:00+08:00"
        self.assertIs(choose(old, new, "push"), old)
        with self.assertRaises(ValueError):
            choose(old, new, "schedule")
