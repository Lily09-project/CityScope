import copy
import json
from pathlib import Path
import unittest
from snapshot_guard import choose


class SnapshotTests(unittest.TestCase):
    def test_mixed_dates(self):
        old = json.loads(Path("public/taipei.json").read_text(encoding="utf8"))
        new = copy.deepcopy(old)
        self.assertIs(choose(old, new, "schedule"), new)
        new["sources"]["parks"]["fetched"] = "2020-01-01T00:00+08:00"
        new["sources"]["bike"]["fetched"] = "2030-01-01T00:00+08:00"
        self.assertIs(choose(old, new, "push"), old)
        with self.assertRaises(ValueError):
            choose(old, new, "schedule")
