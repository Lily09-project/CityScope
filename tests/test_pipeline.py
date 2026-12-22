import csv
import io
import zipfile
import unittest
from unittest.mock import patch
from pathlib import Path
import pipeline as p


def batch(rows):
    text = io.StringIO()
    writer = csv.DictWriter(text, fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writeheader()
    writer.writerows(rows)
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        archive.writestr("a_lvr_land_a.csv", text.getvalue())
    return data.getvalue()


class TestHousing(unittest.TestCase):
    def test_park_export_whitelist(self):
        import sync_parks
        rows = [dict(pm_name=str(i),pm_Longitude=121.54,pm_Latitude=25.03,
                     private="must not appear") for i in range(100)]
        with patch("pipeline.city_shapes",return_value={"test":p.Point(*p.PROJECT(121.54,25.03))}):
            feed=sync_parks.extract(p.json.dumps(rows).encode(),b"",p.datetime.now(p.TAIPEI))
        self.assertEqual(set(feed),{"schema","model","places","stats","sources","sha256"})
        self.assertEqual(set(feed["places"]),{"parks"})
        self.assertNotIn("must not appear",p.json.dumps(feed))
        self.assertEqual(feed["stats"]["parks"],[100,0,100])

    def test_park_outage(self):
        with patch("pipeline.download",side_effect=p.requests.Timeout),patch("pipeline.time.sleep"):
            self.assertIsNone(p.fetch("parks","",False))
            with self.assertRaises(p.requests.Timeout):
                p.fetch("metro","",False)
        old = p.json.loads(Path("public/taipei.json").read_text(encoding="utf8"))
        new = dict(schema=1,model="1.0",sources={},places={},stats={},sha256={})
        p.restore_parks(new,old)
        self.assertEqual(new["sources"]["parks"]["fetched"],old["sources"]["parks"]["fetched"])
        self.assertEqual(new["sha256"]["parks"],old["sha256"]["parks"])

    def test_park_retry(self):
        with patch("pipeline.download",side_effect=[p.requests.Timeout(),b"ok"]) as download,patch("pipeline.time.sleep"):
            self.assertEqual(p.fetch("parks","",False),b"ok")
            self.assertEqual(download.call_count,2)

    def test_weekly_park_layer(self):
        import copy
        old = p.json.loads(Path("public/taipei.json").read_text(encoding="utf8"))
        latest = copy.deepcopy(old)
        now = p.park_time(old)+p.timedelta(days=7)
        latest["sources"]["parks"]["fetched"] = now.isoformat()
        self.assertTrue(p.park_due(old,now))
        self.assertFalse(p.park_due(latest,now))
        self.assertIs(p.newest_layer(old,latest,now),latest)
        self.assertIs(p.newest_layer(latest,old,now),latest)
        latest["places"]["parks"].pop()
        self.assertIs(p.newest_layer(old,latest,now),old)

    def test_corrections_parking_and_thresholds(self):
        rows = []
        for n in (9, 10, 29, 30, 1001):
            for j in range(n):
                rows.append(dict(編號=f"{n}-{j}", 交易標的="房地含車位", 主要用途="住家用",
                    備註="", 交易年月日=1150101, 總價元=11000000, 車位總價元=1000000,
                    建物移轉總面積平方公尺=120, 車位移轉總面積平方公尺=20,
                    建物型態=str(n), 鄉鎮市區="中山區"))
        old = [dict(rows[0], 編號="30-1", 備註="取消"),dict(rows[0],編號="past",交易年月日=1140930),
               dict(rows[0], 編號="bad", 車位總價元=0)]
        files = {"114S4":batch(old),"115S1":batch(rows)}
        result = p.housing(files,list(files))
        self.assertEqual(result["counts"],dict(superseded=1,outside=1,ambiguous=1))
        self.assertEqual(result["byArea"]["中山區"],[["10",10],["1001",1001,33.06,33.06,33.06],["29",29],["30",30,33.06,33.06,33.06]])
        self.assertEqual(result,p.housing(files,list(files)))

    def test_renamed_column(self):
        with self.assertRaises(KeyError):
            p.housing({"114S4":batch([{"new":1}])},["114S4"])

    def test_failed_update_preserves_snapshot(self):
        output = Path("public/taipei.json")
        before = output.read_bytes()
        with patch("sys.argv",["pipeline.py"]),patch("pipeline.download",side_effect=TimeoutError):
            with self.assertRaises(TimeoutError):
                p.main()
        with patch("pipeline.requests.get") as get:
            get.return_value.content=b""
            with self.assertRaises(ValueError):
                p.download("empty","https://example.invalid",False)
        self.assertEqual(output.read_bytes(),before)
