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
        self.assertEqual(t.quarters("115S3")[0],"110S4")
        self.assertEqual(len(t.quarters("115S3")),20)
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

    def test_rental_files_without_home_type_are_not_used(self):
        rent=dict(編號="r",主要用途="住家用",備註="",租賃年月日="1120310",交易標的="租賃房屋",
            鄉鎮市區="北區",總額元="20000")
        with TemporaryDirectory() as raw,patch.object(t,"RAW",Path(raw)):
            for name,row in [("old",rent),("new",dict(rent,出租型態="獨立套房",租賃期間="1120310~1130309"))]:
                text=io.StringIO()
                writer=csv.DictWriter(text,fieldnames=list(row))
                writer.writeheader()
                writer.writeheader()
                writer.writerow(row)
                with ZipFile(Path(raw)/name,"w") as archive:
                    archive.writestr("a_lvr_land_c.csv",text.getvalue())
            self.assertIsNone(t.batch_records("a","c","old"))
            # A lease of an earlier quarter in a usable file does not make that quarter whole.
            self.assertEqual(t.aggregate("w",["112S1","112S2"],{"北區"},dict(a=[{},{}],
                c=[None,{str(n):("北區","獨立套房","全屋齡",q,20000) for n in range(40) for q in [("112S1","112S2")[n%2]]}])),
                {"北區":[["獨立套房","全屋齡",1,20]]})
            self.assertEqual(t.batch_records("a","c","new"),{"r":("北區","獨立套房","全屋齡","112S1",20000)})

    def test_late_registration(self):
        # Nine quarters of 100 trades: 20 in the own file, 70 one file later, 10 two files later.
        batches=[f"q{i}" for i in range(9)]
        parts=[{} for _ in batches]
        for i,q in enumerate(batches):
            for n in range(100):
                lag=0 if n<20 else 1 if n<90 else 2
                if i+lag<9:
                    # The first file holds the cheaper trades.
                    parts[i+lag][f"{q}-{n}"]=("北區","公寓","未知",q,100 if n<20 else 110)
        seen=t.history(parts,batches,{"北區"})
        self.assertEqual(t.lateness(parts,batches,seen),[.2,.9,1,1])
        total,ready,moves=t.drift(batches,seen)
        self.assertEqual([total,ready],[5,[0,5]])
        self.assertEqual([round(m,9) for m in moves[1]],[0]*5)
        # Too few settled quarters give no estimate rather than a guess.
        self.assertEqual(t.lateness(parts[:7],batches[:7],seen[:7]),[None]*4)

    def test_revision_reports_files_and_groups(self):
        old=dict(batches=["1","2"],inputs={"1":"a","2":"b"})
        before={("z","公寓","未知","1"):[12],("z","公寓","未知","2"):[40,1,2,3]}
        after={("z","公寓","未知","1"):[12],("z","公寓","未知","2"):[41,1,2,3],
               ("y","公寓","未知","2"):[10],("z","公寓","未知","3"):[10]}
        r=t.revision(old,before,{"1":"a","2":"c","3":"d"},after,["1","2","3"],"2026-12-26")
        self.assertEqual([r["files"],r["changed"]],[2,["2"]])
        self.assertEqual(r["groups"],[["1",1,0],["2",2,2]])
