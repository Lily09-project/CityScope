import copy
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import pipeline as p
from snapshot_guard import choose


def published():
    return json.loads(Path("public/taipei.json").read_bytes())


class RetainedLayers(unittest.TestCase):
    def test_only_recent_layers_can_be_kept(self):
        base = published()
        for key in ("metro", "bike", "food", "housing"):
            names = base["housing"]["periods"] if key == "housing" else [key]
            times = [p.datetime.fromisoformat(base["sources"][n]["fetched"]) for n in names]
            self.assertTrue(p.retainable(key, base, max(times) + p.timedelta(days=1)))
            self.assertFalse(p.retainable(key, base, min(times) + p.RETAIN))
            self.assertFalse(p.retainable(key, base, min(times) - p.timedelta(minutes=1)))
            self.assertFalse(p.retainable(key, None, max(times)))
        # Every layer is clipped by the district boundary, so it is never carried over.
        self.assertFalse(p.retainable("areas", base, max(times)))

    def test_restored_layers_keep_dates_and_pass_the_guard(self):
        base = published()
        fresh = copy.deepcopy(base)
        for key in ("metro", "bike", "food", "housing"):
            with self.subTest(key=key):
                snapshot = copy.deepcopy(fresh)
                names = base["housing"]["periods"] if key == "housing" else [key]
                for name in names:
                    del snapshot["sources"][name], snapshot["sha256"][name]
                if key == "housing":
                    del snapshot["housing"]
                elif key == "food":
                    snapshot["food"] = []
                else:
                    del snapshot["places"][key]
                snapshot["stats"].pop(key, None)
                p.restore_layer(snapshot, base, key)
                self.assertEqual(snapshot, base)
                self.assertIs(choose(base, snapshot, "schedule"), snapshot)
        with self.assertRaises(ValueError):
            p.restore_layer(dict(copy.deepcopy(base), schema=2), base, "bike")

    def test_transient_errors_are_retried_once(self):
        def failure(code):
            response = p.requests.Response()
            response.status_code = code
            return p.requests.HTTPError(response=response)
        for error, calls in [(p.requests.Timeout(), 2), (failure(503), 2), (failure(404), 1)]:
            with patch("pipeline.download", side_effect=error) as get, patch("pipeline.time.sleep"):
                with self.assertRaises(p.requests.RequestException):
                    p.fetch("bike", "", False)
                self.assertEqual(get.call_count, calls)
        with patch("pipeline.download", side_effect=[p.requests.Timeout(), b"ok"]), patch("pipeline.time.sleep"):
            self.assertEqual(p.fetch("bike", "", False), b"ok")
