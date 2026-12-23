import unittest
from datetime import datetime,timedelta
from scripts.air import aggregate
from scripts.market import price,summarize,period

class Living(unittest.TestCase):
    def test_quartiles(self):
        self.assertIsNone(summarize(range(9)))
        for n in (10,29):
            self.assertEqual(summarize(range(n)),[n])
        self.assertEqual(summarize(range(30)),[30,7.25,14.5,21.75])

    def test_parking(self):
        row={'交易標的':'房地+車位','建物移轉總面積平方公尺':120,'總價元':12000000,'車位移轉總面積平方公尺':20,'車位總價元':2000000}
        self.assertAlmostEqual(price(row),33.05785)
        row['車位總價元']=0
        with self.assertRaises(ValueError): price(row)
        self.assertEqual(period('1150701'),'115S3')

    def test_air(self):
        end=datetime(2026,12,1)
        data=[dict(county='臺北市',sitename='測試',latitude=25,longitude=121.5,datacreationdate=str(end-timedelta(hours=i+1)),aqi=42,**{'pm2.5':8 if i else '-'}) for i in range(540)]
        self.assertEqual(aggregate(data+data,end)['rows'][0][3:],[[540,42],[539,None]])
        with self.assertRaises(ValueError): aggregate(data+[dict(data[0],aqi=40)],end)
