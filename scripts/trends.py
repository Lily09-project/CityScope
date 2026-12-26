"""Produce 22 independent public aggregates. Run from CityScope after preparing .local/raw."""
import csv
import hashlib
import io
import json
import re
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile
from datetime import datetime
from urllib.request import urlopen
import argparse

import shapefile
from pyproj import Transformer
from shapely.geometry import shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from scripts.market import period, price, summarize

RAW = Path(".local/raw")
PUBLIC = Path("public/trends")
CORE = "afhbde"
CITIES = CORE + "cgijkmnopqtuvwxz"
PROJECT = Transformer.from_crs(4326,3826,always_xy=True).transform


def quarters(end):
    if not re.fullmatch(r'\d{3}S[1-4]', end):
        raise ValueError("Expected ROC quarter such as 115S3")
    end = int(end[:3])*4+int(end[-1])-1
    return [f"{q//4}S{q%4+1}" for q in range(end-11,end+1)]


def boundaries():
    with ZipFile(RAW / "areas") as z:
        stem=next(n[:-4] for n in z.namelist() if n.startswith("TOWN_MOI") and n.endswith(".shp"))
        reader=shapefile.Reader(**{ext:io.BytesIO(z.read(stem+"."+ext)) for ext in ("shp","dbf","shx")})
        regions=defaultdict(dict)
        for row in reader.iterShapeRecords():
            r=row.record
            key=r.COUNTYID.lower()
            if key in CITIES:
                geom=transform(PROJECT,shape(row.shape.__geo_interface__)).buffer(0)
                regions[key][r.TOWNNAME]=(r.TOWNCODE,r.COUNTYNAME,geom)
        if [len(regions[k]) for k in CITIES] != [12,29,13,29,37,38,7,12,2,13,18,13,26,3,20,18,33,13,16,6,6,4]:
            raise ValueError("Boundary change requires review")
        return stem,regions


def geometry(areas):
    polys=[row[2] for row in areas.values()]
    tree=STRtree(polys)
    # Include exact boundaries and interior points for every district.
    for g in polys:
        for pt in [g.representative_point(),g.boundary.interpolate(0),g.centroid,*(g.boundary.interpolate(t, normalized=True) for t in (.25,.75))]:
            if sorted(tree.query(pt,predicate='intersects')) != [i for i,p in enumerate(polys) if p.intersects(pt)]:
                raise ValueError("Spatial index mismatch")
    left,bottom,right,top=unary_union(polys).bounds
    scale=960/max(right-left,top-bottom)
    def coord(x,y):
        return f"{round((x-left)*scale,1)},{round((top-y)*scale,1)}"
    def render(g):
        g=g.simplify(0.6/scale,preserve_topology=True)
        paths=[]
        for poly in g.geoms if g.geom_type=='MultiPolygon' else [g]:
            for ring in [poly.exterior,*poly.interiors]:
                paths.append('M'+' '.join(coord(x,y) for x,y in ring.coords)+'Z')
        return ''.join(paths)
    return [round((right-left)*scale),round((top-bottom)*scale)], {name:render(row[2]) for name,row in areas.items()}


def education(areas,years):
    result=defaultdict(set)
    city=next(iter(areas.values()))[1]
    for year in years:
        with (RAW/f"moe{year}").open(encoding='utf-8-sig',newline='') as f:
            for row in csv.DictReader(f):
                if row['學年度']!=str(year):
                    raise ValueError("School year mismatch")
                address=row['地址'].replace('台','臺')
                if city not in address or not row['代碼']:
                    continue
                for name in areas:
                    if city+name in address:
                        result[name,year].add(row['代碼'])
                        break
    if any(sum(len(result[name,y]) for name in areas)<min(10,len(areas)) for y in years):
        raise ValueError("Incomplete school coverage")
    return {n:[len(result[n,y]) or None for y in years] for n in areas}


def trade(row,kind):
    if row['主要用途']!='住家用' or row['備註'].strip():
        return None
    date=row['交易年月日' if kind=='a' else '租賃年月日']
    q=period(date)
    name=row['鄉鎮市區'].replace("台","臺")
    if kind=='a':
        if not row['交易標的'].startswith('房地'):
            return None
        category=row['建物型態'].split('(')[0]
        year=row['建築完成年月']
        age=int(date)//10000-int(year)//10000 if year.isdigit() and len(year)>=6 else -1
        bucket='未知' if age<0 or age>150 else '未滿10年' if age<10 else '10至29年' if age<30 else '30年以上'
        amount=price(row)
    else:
        category=row['出租型態']
        if row['交易標的']!='租賃房屋' or category not in ['整棟(戶)出租','獨立套房','分租套房','分租雅房']:
            return None
        if not re.fullmatch(r'\d{6,7}~\d{6,7}',row['租賃期間']):
            return None
        start,end=row['租賃期間'].split('~')
        period(start)
        period(end)
        amount=int(row['總額元'])
        if amount<=0 or int(end)<=int(start):
            return None
        bucket='全屋齡'
    return name,category,bucket,q,amount


def records(key,kind,batches):
    # Later unusable records invalidate old ones. Ignore conflicting IDs inside a batch.
    latest={}
    for batch in batches:
        current={}
        if kind=="c" and key in "wxz":
            with ZipFile(RAW/batch) as archive:
                if f"{key}_lvr_land_c.csv" not in archive.namelist():
                    continue
        with ZipFile(RAW/batch) as z, z.open(f'{key}_lvr_land_{kind}.csv') as raw:
            reader=csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig",newline=''))
            next(reader)
            for row in reader:
                rid=row['編號'].strip()
                if not rid:
                    raise ValueError("Missing id")
                try:
                    value=trade(row,kind)
                except (ValueError,OverflowError):
                    value=None
                current[rid]=None if rid in current else value
        latest.update(current)
    return latest.values()


def aggregate(key,batches,areas):
    groups=defaultdict(list)
    for kind in "ac":
        for rec in records(key,kind,batches):
            if rec is None:
                continue
            name,category,bucket,q,amount=rec
            if name in areas and q in batches:
                groups[name,category,bucket,batches.index(q)].append(amount)
    result=defaultdict(list)
    for (name,category,bucket,index),values in sorted(groups.items()):
        stats=summarize(values)
        if stats:
            result[name].append([category,bucket,index,*stats])
    for kind in (True,False):
        if key in CORE and {i for (_,_,age,i) in groups if (age=='全屋齡')==kind} != set(range(12)):
            raise ValueError("Missing housing coverage "+key)
    return result


def collect(batches,years,refresh):
    RAW.mkdir(parents=True,exist_ok=True)
    sources={q:f"https://plvr.land.moi.gov.tw/DownloadSeason?season={q}&type=zip&fileName=lvr_landCSV.zip" for q in batches}
    sources.update({f"moe{y}":f"https://stats.moe.gov.tw/files/school/{y}/e1_new.csv" for y in years})
    sources["areas"]="https://maps.nlsc.gov.tw/download/%E9%84%89%E9%8E%AE%E5%B8%82%E5%8D%80%E7%95%8C%E7%B7%9A(TWD97%E7%B6%93%E7%B7%AF%E5%BA%A6).zip"
    for name,url in sources.items():
        path=RAW/name
        if path.exists() and not refresh:
            continue
        with urlopen(url,timeout=90) as response:
            blob=response.read()
        tmp=path.with_suffix(".part")
        tmp.write_bytes(blob)
        if name.startswith("moe"):
            if not tmp.read_text(encoding='utf-8-sig').startswith('"學年度"'):
                raise ValueError("Bad school source")
        else:
            with ZipFile(tmp) as archive:
                if archive.testzip():
                    raise ValueError("Bad archive")
        tmp.replace(path)


def encode(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()


def has_rent(key,q):
    with ZipFile(RAW/q) as z:
        return f"{key}_lvr_land_c.csv" in z.namelist()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--end",default="115S3")
    parser.add_argument("--fetch",action="store_true")
    parser.add_argument("--refresh",action="store_true")
    args=parser.parse_args()
    batches=quarters(args.end)
    years=list(range(int(batches[0][:3]),int(args.end[:3])+1))
    if args.fetch or args.refresh:
        collect(batches,years,args.refresh)
    stem,regions=boundaries()
    inputs={name:hashlib.sha256((RAW/name).read_bytes()).hexdigest() for name in [*batches,"areas",*[f"moe{y}" for y in years]]}
    manifest=dict(schema=1,boundary=stem,batches=batches,schoolYears=years,inputs=inputs,cities={})
    PUBLIC.mkdir(exist_ok=True,parents=True)
    for key in CITIES:
        areas=regions[key]
        city=next(iter(areas.values()))[1]
        view,paths=geometry(areas)
        schools=education(areas,years)
        housing=aggregate(key,batches,areas)
        zones=[dict(code=code,name=name,path=paths[name],schools=schools[name],rows=housing[name]) for name,(code,_,_) in sorted(areas.items(),key=lambda r:r[1][0])]
        data=encode(dict(city=city,view=view,zones=zones))
        digest=hashlib.sha256(data).hexdigest()
        (PUBLIC/f"{key}-{digest[:16]}.json").write_bytes(data)
        manifest['cities'][key]=dict(city=city,sha256=digest,zones=len(zones),
            schools=sum(bool(a['schools'][-1]) for a in zones),
            samples=sum(bool(a['rows']) for a in zones),
            prices=sum(any(len(r)==7 for r in a['rows']) for a in zones),
            missingRent=[q for q in batches if not has_rent(key,q)])
        print(city,len(zones),sum(len(a["rows"]) for a in zones),len(data),flush=True)
    tmp=PUBLIC/"index.tmp"
    tmp.write_bytes(encode(manifest))
    tmp.replace(PUBLIC/"index.json")


if __name__=="__main__":
    main()
