import unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch
from pathlib import Path
from zipfile import ZipFile
import csv
import io

from scripts import trends as t


class TrendTests(unittest.TestCase):
    def setUp(self):
        self.sale = dict(編號="x",主要用途="住家用",備註="",交易年月日="1150310",
            建築完成年月="1120201",交易標的="房地含車位",鄉鎮市區="北區",建物型態="華廈",
            建物移轉總面積平方公尺="120",總價元="12000000",車位類別="平面",
            車位移轉總面積平方公尺="20",車位總價元="2000000")

    def test_window(self):
        self.assertEqual(t.quarters("115S3")[0],"112S4")
        self.assertEqual(t.quarters("115S1")[-2],"114S4")
        with self.assertRaises(ValueError):
            t.quarters("115S0")

    def test_groups(self):
        name,category,age,q,value=t.trade(self.sale,"a")
        self.assertEqual([name,category,age,q],["北區","華廈","未滿10年","115S1"])
        self.assertAlmostEqual(value,33.05785)
        self.assertEqual(t.trade(dict(self.sale,建築完成年月=""),"a")[2],"未知")
        with self.assertRaises(ValueError):
            t.trade(dict(self.sale,車位總價元="0"),"a")
        self.assertIsNone(t.trade(dict(self.sale,備註="撤銷"),"a"))

    def test_corrections_and_retractions(self):
        with TemporaryDirectory() as raw,patch.object(t,"RAW",Path(raw)):
            for key,rows in [('one',[self.sale]),('two',[dict(self.sale,總價元='22000000')]),
                             ('duplicate',[self.sale,self.sale]),('three',[dict(self.sale,備註="撤銷")])]:
                text=io.StringIO()
                writer=csv.DictWriter(text,fieldnames=list(self.sale))
                writer.writeheader()
                writer.writeheader()
                writer.writerows(rows)
                with ZipFile(Path(raw)/key,'w') as archive:
                    archive.writestr("a_lvr_land_a.csv",text.getvalue())
            self.assertAlmostEqual(list(t.records('a','a',['one','two']))[0][-1],66.1157)
            self.assertEqual(list(t.records('a','a',['one','duplicate'])),[None])
            self.assertEqual(list(t.records('a','a',['one','two','three'])),[None])
