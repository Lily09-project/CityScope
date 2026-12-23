import json
import unittest
from pathlib import Path

from shapely.geometry import Polygon, Point

from newtaipei import PROJECT, boundaries, points


class NewTaipeiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(Path("public/newtaipei.json").read_text(encoding="utf8"))

    def test_coverage(self):
        data = self.data
        self.assertEqual(len(data["areas"]), 29)
        self.assertEqual(len(set(data["codes"].values())), 29)
        self.assertEqual(set(data["areas"]), set(data["housing"]["byArea"]))
        self.assertEqual(len(data["housing"]["periods"]), 4)
        for rows in data["housing"]["byArea"].values():
            for row in rows:
                self.assertGreaterEqual(row[1], 10)
                self.assertEqual(len(row), 5 if row[1] >= 30 else 2)
        for key in ("metro", "bike"):
            layer = data["places"][key]
            self.assertEqual(len(layer), data["stats"][key][2])
            self.assertEqual(len(set(tuple(p[:3]) for p in layer)), len(layer))
        self.assertEqual(data["coverage"]["metro"], "partial")
        self.assertEqual(data["places"]["parks"], [])
        self.assertEqual(data["food"], [])
        self.assertEqual(sum(data["parkDirectory"].values()), data["sources"]["parkDirectory"]["rows"])
        self.assertEqual(data["coverage"]["parks"], "missing")
        self.assertEqual(data["coverage"]["food"], "missing")

    def test_cities(self):
        data = self.data
        for prefix, area in [("板橋站出口", "板橋區"), ("頂溪站出口", "永和區")]:
            exit_ = next(p for p in data["places"]["metro"] if p[0].startswith(prefix))
            point = Point(*PROJECT(*exit_[1:3]))
            self.assertTrue(any(Polygon(r).covers(point) for r in data["areas"][area]))
        # Crossing Taipei should not count as leaving the combined region.
        taipei = Point(*PROJECT(121.517, 25.047))
        keelung = Point(*PROJECT(121.74, 25.13))
        for name, point, expected in [("city", taipei, False), ("unionCity", taipei, True),
                                      ("unionCity", keelung, False)]:
            inside = sum(Polygon(r).covers(point) for r in data[name]) % 2
            self.assertEqual(inside, expected)

    def test_geometry_slivers(self):
        g = Polygon([(0, 0), (0, 20), (20, 20), (20, 0)],
                    [[(1, 1), (2, 1.01), (1.5, 1.02)], [(3, 3), (8, 3), (5, 8)]])
        self.assertEqual(len(boundaries(g)), 2)

    def test_incomplete_or_duplicate_station_feed(self):
        row = dict(sno="123", scity="新北市", sna="測試", act="1", lng="121.51", lat="25.01")
        with self.assertRaises(ValueError):
            points([row] * 1500, "bike", Point(*PROJECT(121.51, 25.01)).buffer(10))
