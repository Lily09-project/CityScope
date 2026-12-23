"""Publish district statistics only. Reuse the verified MOI archives in .local/raw."""
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from statistics import quantiles
from zipfile import ZipFile
import csv, io, json, math, re


def period(date):
    d=datetime.strptime(str(int(date)+19110000),'%Y%m%d')
    return f"{d.year-1911}S{(d.month-1)//3+1}"


def price(row):
    area=float(row['建物移轉總面積平方公尺'])
    total=float(row['總價元'])
    if '車位' in row['交易標的'] or row['車位類別']:
        a=float(row['車位移轉總面積平方公尺'])
        p=float(row['車位總價元'])
        if not (a>0 and p>0):
            raise ValueError
        area-=a
        total-=p
    if not (0<area<math.inf and 0<total<math.inf):
        raise ValueError
    return total/area*3.305785/10000


def summarize(values):
    n=len(values)
    if n<10:
        return None
    if n<30:
        return [n]
    return [n]+[round(x,2) for x in quantiles(values,n=4,method="inclusive")]


def read(periods,county,kind):
    latest={}
    for q in periods:
        with ZipFile('.local/raw/'+q) as z:
            data=z.read(f'{county}_lvr_land_{kind}.csv').decode('utf-8-sig')
            rows=csv.DictReader(io.StringIO(data))
            next(rows)
            for r in rows:
                if not r['編號'].strip():
                    raise ValueError("missing transaction id")
                latest[r['編號']]=r
    return latest.values()


def build(periods):
    groups=defaultdict(list)
    for county in ['a','f']:
        for kind in ['a','c']:
            for r in read(periods,county,kind):
                if r['主要用途']!='住家用' or r['備註'].strip():
                    continue
                try:
                    date=r['交易年月日' if kind=='a' else '租賃年月日']
                    q=period(date)
                    if q not in periods:
                        continue
                    area=r['鄉鎮市區']
                    if kind=='a':
                        if not r['交易標的'].startswith('房地'):
                            continue
                        amount=price(r)
                        category=r['建物型態'].split('(')[0]
                        year=r['建築完成年月']
                        age=(int(date)//10000-int(year)//10000) if year.isdigit() and len(year)>=6 else -1
                        bucket='未知' if age<0 or age>150 else '未滿10年' if age<10 else '10至29年' if age<30 else '30年以上'
                        groups[area,'買賣',category,bucket,q].append(amount)
                    else:
                        category=r['出租型態']
                        if r['交易標的']!='租賃房屋' or category not in ['整棟(戶)出租','獨立套房','分租套房','分租雅房']:
                            continue
                        if not re.fullmatch(r'\d{6,7}~\d{6,7}',r['租賃期間']):
                            continue
                        start,end=r['租賃期間'].split('~')
                        period(start)
                        period(end)
                        amount=int(r['總額元'])
                        if amount<=0 or int(end)<=int(start):
                            continue
                        groups[area,'租賃',category,'全屋齡',q].append(amount)
                except (ValueError,OverflowError):
                    continue
    return [[*key,*stats] for key,values in sorted(groups.items()) if (stats:=summarize(values))]


if __name__=='__main__':
    quarters=['114S4','115S1','115S2','115S3']
    rows=build(quarters)
    assert {r[1] for r in rows}=={'買賣','租賃'}
    print(len(rows),len(set(r[0] for r in rows)))
    Path('public/market.json').write_text(json.dumps(dict(periods=quarters,rows=rows),ensure_ascii=False,separators=(',',':')),encoding='utf8')
