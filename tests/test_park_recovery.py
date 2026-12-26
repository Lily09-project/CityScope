import copy
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import pipeline as p


class ParkRecovery(unittest.TestCase):
    def test_reason_and_recovery(self):
        previous = json.loads(Path("public/taipei.json").read_bytes())
        checked = p.park_time(previous)
        for error,label in [(p.requests.Timeout(),"timeout"),(ValueError(),"format")]:
            reasons=[]
            with patch("pipeline.download",side_effect=error),patch("pipeline.time.sleep"):
                self.assertIsNone(p.fetch("parks","",False,reasons))
            self.assertEqual(reasons[-1],label)
        new=copy.deepcopy(previous)
        new["sources"]["parks"]["fetched"]=(checked+p.timedelta(days=8)).isoformat()
        self.assertIs(p.newest_layer(previous,new,checked+p.timedelta(days=9)),new)
        self.assertEqual(p.park_time(previous),checked)

    def test_malformed_response_keeps_snapshot(self):
        with patch("pipeline.download", side_effect=ValueError("schema")) as get:
            self.assertIsNone(p.fetch("parks", "", False))
            self.assertEqual(get.call_count, 1)
            with self.assertRaises(ValueError):
                p.fetch("metro", "", False)

    def test_transient_and_permanent_failures(self):
        for code, attempts in [(429, 2), (503, 2), (404, 1)]:
            response = p.requests.Response()
            response.status_code = code
            error = p.requests.HTTPError(response=response)
            with patch("pipeline.download", side_effect=[error,b"ok"]) as get, patch("pipeline.time.sleep"):
                result = p.fetch("parks", "", False)
                self.assertEqual(get.call_count, attempts)
                self.assertEqual(result, b"ok" if attempts == 2 else None)

    def test_reject_future_duplicate_and_invalid_coordinates(self):
        previous = json.loads(Path("public/taipei.json").read_bytes())
        now = p.park_time(previous) + p.timedelta(days=1)
        for issue in ["future", "duplicate", "bad", "empty"]:
            feed = copy.deepcopy(previous)
            feed["sources"]["parks"]["fetched"] = (now + p.timedelta(days=int(issue=="future"))).isoformat()
            points = feed["places"]["parks"]
            if issue == "duplicate":
                points[0] = points[1]
            if issue == "bad":
                points[0][1] = 99
            if issue == "empty":
                points.clear()
            self.assertIs(p.newest_layer(previous,feed,now), previous)
