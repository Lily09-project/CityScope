"""Build a public Taipei snapshot. Raw downloads stay in .local/."""
import argparse
import csv
import hashlib
import io
import json
import statistics
import time
import math
import unicodedata
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
import shapefile
from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.ops import transform, unary_union

from snapshot_guard import validate

SOURCE = "https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid="
URLS = {
    "metro": SOURCE + "307a7f61-e302-4108-a817-877ccbfca7c1",
    "food": SOURCE + "e94a712a-be5b-4d8b-89c9-30a5ee21f25d",
    "parks": "https://parks.gov.taipei/parks/api/",
    "bike": "https://tcgbusfs.blob.core.windows.net/dotapp/youbike/v2/youbike_immediate.json",
    "areas": "https://maps.nlsc.gov.tw/download/鄉鎮市區界線(TWD97經緯度).zip",
}
LOCAL = Path(".local/raw")
PROJECT = Transformer.from_crs(4326, 3826, always_xy=True).transform
TAIPEI = timezone(timedelta(hours=8))
RETAIN = timedelta(days=7)


def seasons(now):
    # Allow a month for publication after quarter end.
    date = now - timedelta(days=32)
    current = (date.year - 1911) * 4 + (date.month - 1) // 3
    return [f"{q // 4}S{q % 4 + 1}" for q in range(current - 4, current)]


def download(name, url, offline):
    path = LOCAL / name
    if not offline:
        response = requests.get(url, timeout=(4, 20) if name == "parks" else (15, 100))
        response.raise_for_status()
        data = response.content
        if len(data) < 1000:
            raise ValueError(f"Empty data: {name}")
        if name == "parks":
            rows = json.loads(data)
            if not isinstance(rows, list) or len(rows) < 100 or not all(
                isinstance(r, dict) and isinstance(r.get("pm_name"), str) and {"pm_name", "pm_Longitude", "pm_Latitude"} <= r.keys()
                for r in rows
            ):
                raise ValueError("Invalid park schema")
        tmp = path.with_suffix(".part")
        tmp.write_bytes(data)
        tmp.replace(path)
    return path.read_bytes()


def city_shapes(data):
    archive = zipfile.ZipFile(io.BytesIO(data))
    stem = next(n[:-4] for n in archive.namelist() if n.startswith("TOWN_MOI") and n.endswith(".shp"))
    files = {ext: io.BytesIO(archive.read(stem+"."+ext)) for ext in ("shp", "dbf", "shx")}
    districts = {}
    for feature in shapefile.Reader(**files).iterShapeRecords():
        if feature.record.COUNTYNAME == "臺北市":
            districts[feature.record.TOWNNAME] = transform(PROJECT, shape(feature.shape)).buffer(0)
    if len(districts) != 12:
        raise ValueError("Expected 12 districts")
    return districts


def rings(geom):
    parts = geom.geoms if geom.geom_type == "MultiPolygon" else [geom]
    return [[[round(x), round(y)] for x, y in p.exterior.coords] for p in parts]


def csv_rows(data, encoding="utf-8-sig"):
    return list(csv.DictReader(io.StringIO(data.decode(encoding))))


def housing(raw, periods, county="a"):
    sales = {}
    reasons = Counter()
    rows = {}
    for period in periods:
        archive = zipfile.ZipFile(io.BytesIO(raw[period]))
        batch = csv_rows(archive.read(f"{county}_lvr_land_a.csv"))[1:]
        if not batch:
            raise ValueError("Empty housing batch")
        rows[period] = len(batch)
        for r in batch:
            if not r["編號"].strip():
                raise ValueError("Missing transaction ID")
            if r["編號"] in sales:
                reasons["superseded"] += 1
            sales[r["編號"]] = r
    prices = defaultdict(list)
    dates = []
    for r in sales.values():
        if not r["交易標的"].startswith("房地") or r["主要用途"] != "住家用" or r["備註"].strip():
            reasons["excluded"] += 1
            continue
        try:
            date = int(r["交易年月日"])
            total = float(r["總價元"])
            size = float(r["建物移轉總面積平方公尺"])
            if "車位" in r["交易標的"]:
                parking = float(r["車位總價元"])
                area = float(r["車位移轉總面積平方公尺"])
                if min(area, parking) <= 0:
                    raise ValueError
                total -= parking
                size -= area
            if not all(math.isfinite(v) and v > 0 for v in (total, size)):
                raise ValueError
        except ValueError:
            reasons["ambiguous"] += 1
            continue
        year, quarter = int(periods[0][:-2]), int(periods[0][-1])
        if not year*10000+(quarter*3-2)*100+1 <= date < (year+1)*10000+(quarter*3-2)*100+1:
            reasons["outside"] += 1
            continue
        dates.append(date)
        category = r["建物型態"].split("(")[0]
        prices[r["鄉鎮市區"],category].append(total/size*3.305785/10000)
    if len(dates) < 1000:
        raise ValueError("Insufficient housing data")
    result = defaultdict(list)
    for (district, category), values in sorted(prices.items()):
        if len(values) >= 10:
            spread = statistics.quantiles(values,n=4,method="inclusive") if len(values)>=30 else []
            result[district].append([category,len(values),*[round(x,2) for x in spread]])
    return dict(rows=rows,periods=periods,dates=[min(dates),max(dates)],counts=reasons,byArea=result)


def build(raw, periods):
    areas = city_shapes(raw["areas"])
    city = unary_union(list(areas.values()))
    boundary = city.buffer(25)
    parsers = {
        "metro": (lambda data: csv_rows(data,"cp950"),"出入口名稱","經度","緯度"),
        "bike": (json.loads,"sna","longitude","latitude"),
        "parks": (json.loads,"pm_name","pm_Longitude","pm_Latitude"),
        "food": (csv_rows,"商業地址","Longitude","Latitude")
    }
    # Layers that could not be downloaded are left out here and restored by main().
    datasets = {key:(read(raw[key]),*fields) for key,(read,*fields) in parsers.items() if key in raw}
    places, stats, grid = layers(datasets,boundary)
    snapshot = dict(schema=1,model="1.0",stats=stats,places=places,food=[[x,y,n] for (x,y),n in sorted(grid.items())],
                    city=rings(city.simplify(3)),areas={k:rings(v.simplify(3)) for k,v in areas.items()})
    if all(period in raw for period in periods):
        snapshot["housing"] = housing(raw,periods)
    if "bike" in raw:
        snapshot["bikeTime"] = max(r["mday"] for r in datasets["bike"][0])
    return snapshot


def layers(datasets,boundary):
    places = {}
    stats = {}
    grid = Counter()
    for key,(rows,title,lng,lat) in datasets.items():
        if key == "parks" and not rows:
            continue
        seen = set()
        points = []
        bad = 0
        for r in rows:
            try:
                x,y = float(r[lng]), float(r[lat])
                if not 121.25 < x < 121.8 or not 24.85 < y < 25.35:
                    raise ValueError
            except (ValueError,TypeError):
                bad += 1
                continue
            name = unicodedata.normalize("NFKC", r[title]).strip().replace("YouBike2.0_","")
            if not name:
                bad += 1
                continue
            east,north = PROJECT(x,y)
            if key=="food":
                address = "".join(name.split()).replace("台北","臺北")
                if address not in seen and r["統一編號"] not in seen:
                    grid[int(east//50)*50+25,int(north//50)*50+25] += 1
                    seen.update((address,r["統一編號"]))
                continue
            if not boundary.covers(Point(east,north)):
                continue
            point = [name,round(x,6),round(y,6)]
            if key=="bike":
                point.append(str(r["act"])=="1")
            points.append(point)
        stats[key]=[len(rows),bad,sum(grid.values()) if key=="food" else len(points)]
        print(key,stats[key],flush=True)
        if bad>len(rows)*.05 or stats[key][2]<100:
            raise ValueError("Invalid coverage: "+key)
        if key!="food":
            places[key]=sorted(points)
    return places, stats, grid


def transient(error):
    status = error.response.status_code if error.response is not None else None
    return not status or status >= 500 or status in (408, 429)


def fetch(key, url, offline, failures=None):
    if offline:
        return download(key, url, offline)
    if key != "parks":
        try:
            return download(key, url, False)
        except requests.RequestException as error:
            if not transient(error):
                raise
            time.sleep(1)
            return download(key, url, False)
    for attempt in range(2):
        try:
            return download(key, url, False)
        except ValueError:
            if failures is not None:
                failures.append("format")
            print("Invalid park response, keeping verified layer")
            return None
        except requests.RequestException as error:
            status = error.response.status_code if error.response is not None else None
            if failures is not None:
                failures.append("429" if status==429 else "timeout" if isinstance(error,requests.Timeout) else "network")
            if not transient(error):
                break
            if not attempt:
                time.sleep(1)
    print("Park API unreachable. Keeping previously verified layer.")
    return None


def park_time(snapshot):
    return datetime.fromisoformat(snapshot["sources"]["parks"]["fetched"])


def newest_layer(previous, published, now):
    # Only import the public park fields. Never trust a URL from a remote manifest.
    try:
        info = published["sources"]["parks"]
        points = published["places"]["parks"]
        counts = published["stats"]["parks"]
        digest = published["sha256"]["parks"]
        valid = (
            published["schema"] == previous["schema"] and published["model"] == previous["model"]
            and info["url"] == URLS["parks"] and info["rows"] == counts[0]
            and len(counts) == 3 and all(type(n) is int and n >= 0 for n in counts)
            and counts[2] == len(points) and counts[0] >= len(points)
            and len(set(map(tuple, points))) == len(points) and previous["places"]["parks"]
            and .8 <= len(points)/len(previous["places"]["parks"]) <= 1.5
            and len(digest) == 64 and all(ch in "0123456789abcdef" for ch in digest)
            and park_time(previous) < park_time(published) <= now
            and all(isinstance(name,str) and name and 121.25<x<121.8 and 24.85<y<25.35
                    for name,x,y in points)
        )
        if valid:
            return published
    except (TypeError, ValueError, KeyError, IndexError, AttributeError):
        pass
    return previous


def park_due(snapshot, now):
    return now - park_time(snapshot) >= timedelta(days=7)


def restore_layer(snapshot, previous, key):
    if previous["schema"] != snapshot["schema"] or previous["model"] != snapshot["model"]:
        raise ValueError("Incompatible layer: " + key)
    if key == "housing":
        snapshot["housing"] = previous["housing"]
        for period in previous["housing"]["periods"]:
            for field in ("sources", "sha256"):
                snapshot[field][period] = previous[field][period]
        return
    for field in ("sources", "sha256", "stats"):
        snapshot[field][key] = previous[field][key]
    if key == "food":
        snapshot["food"] = previous["food"]
    else:
        snapshot["places"][key] = previous["places"][key]
    if key == "bike":
        snapshot["bikeTime"] = previous["bikeTime"]


def restore_parks(snapshot, previous):
    restore_layer(snapshot, previous, "parks")


def retainable(key, base, now):
    # Older gaps must fail the run, so that GitHub notifies the maintainer.
    if not base or key not in ("metro", "bike", "food", "housing"):
        return False
    names = base["housing"]["periods"] if key == "housing" else [key]
    return all(timedelta(0) <= now - datetime.fromisoformat(base["sources"][name]["fetched"]) < RETAIN
               for name in names)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--offline",action="store_true")
    parser.add_argument("--reuse-parks", action="store_true")
    parser.add_argument("--published", action="store_true")
    args=parser.parse_args()
    LOCAL.mkdir(parents=True,exist_ok=True)
    now=datetime.now(TAIPEI)
    periods=seasons(now)
    urls=dict(URLS)
    out=Path("public/taipei.json")
    previous=json.loads(out.read_text(encoding="utf8")) if out.exists() else None
    origin = "snapshot"
    # Only a complete snapshot can lend its other layers. The repository copy may be older than Pages.
    base = None if args.published else previous
    if previous and args.published and not args.offline:
        for source,url in [
            ("Pages","https://lily09-project.github.io/CityScope/taipei.json"),
            ("park-data","https://raw.githubusercontent.com/Lily09-project/CityScope/park-data/parks.json")
        ]:
            try:
                response=requests.get(url,timeout=(4,8))
                response.raise_for_status()
                published=response.json()
                if source=="Pages":
                    try:
                        validate(published)
                        base=published
                    except (ValueError, KeyError, TypeError):
                        print("::warning::Published snapshot is not usable as a fallback")
                candidate=newest_layer(previous,published,now)
                if candidate is not previous:
                    print("Newer verified park layer from",source,park_time(candidate))
                    previous=candidate
                    origin=source
            except (requests.RequestException, ValueError):
                print(source,"unavailable, keeping validated baseline")
        local_feed=Path(".local/park-source/parks.json")
        if local_feed.is_file():
            try:
                candidate=newest_layer(previous,json.loads(local_feed.read_text(encoding="utf8")),now)
            except (ValueError, OSError):
                candidate=previous
            if candidate is not previous:
                print("Newer verified park layer from checkout",park_time(candidate))
                previous=candidate
                origin="park-data"
    reuse=bool(previous and args.reuse_parks and not args.offline and not park_due(previous,now))
    if reuse:
        del urls["parks"]
    for period in periods:
        urls[period]="https://plvr.land.moi.gov.tw/DownloadSeason?season="+period+"&type=zip&fileName=lvr_landCSV.zip"
    failures=[]
    kept={}
    def attempt(key):
        try:
            return fetch(key,urls[key],args.offline,failures)
        except (requests.RequestException, ValueError) as error:
            layer="housing" if key in periods else key
            if args.offline or not retainable(layer,base,now):
                raise
            kept[layer]=type(error).__name__
            return None
    with ThreadPoolExecutor(4) as pool:
        raw=dict(zip(urls,pool.map(attempt,urls)))
    for key in periods if "housing" in kept else []:
        del raw[key]
    for key in kept.keys()-{"housing"}:
        del raw[key]
    if not reuse and raw["parks"] is None:
        del raw["parks"]
    try:
        snapshot=build(raw,periods)
    except ValueError as exc:
        if str(exc)!="Invalid coverage: parks" or not previous or args.offline:
            raise
        failures.append("coverage")
        del raw["parks"]
        snapshot=build(raw,periods)
    counts = {k:v[0] for k,v in snapshot["stats"].items()}
    if "housing" in snapshot:
        counts.update(snapshot["housing"]["rows"])
    counts["areas"] = len(snapshot["areas"])
    snapshot["sources"] = {k:dict(url=urls[k],rows=counts[k],fetched=datetime.fromtimestamp((LOCAL/k).stat().st_mtime,TAIPEI).isoformat(timespec="minutes")) for k in raw}
    snapshot["sha256"]={k:hashlib.sha256(data).hexdigest() for k,data in raw.items()}
    for key,reason in sorted(kept.items()):
        restore_layer(snapshot,base,key)
        print("::warning::Kept the published layer:",key,reason)
    if set(snapshot["housing"]["byArea"]) != set(snapshot["areas"]):
        raise ValueError("Incomplete housing coverage")
    if "parks" in raw and previous and not args.offline:
        if newest_layer(previous,snapshot,datetime.now(TAIPEI)) is previous:
            failures.append("quality")
            print("Rejected anomalous or non-newer park data")
            del raw["parks"]
    if "parks" not in raw:
        if not previous:
            raise ValueError("No valid park layer")
        restore_parks(snapshot,previous)
        if not reuse:
            print("::warning::Park refresh failed. Data is",(now-park_time(previous)).days,"days old, fetched",
                  park_time(previous),"- run sync_parks.py --publish from a network that can reach the API")
    fallback="parks" not in raw and not reuse
    if kept or fallback:
        snapshot["retained"]=sorted(kept)+["parks"]*fallback
    snapshot["parkCheck"] = dict(
        source=origin if "parks" not in raw else ("offline" if args.offline else "API"),
        checked=datetime.now(TAIPEI).isoformat(timespec="minutes"),
        state="reuse" if reuse else "fallback" if fallback else "loaded")
    if fallback and failures:
        snapshot["parkCheck"]["reason"]=failures[-1]
    print("Park layer", "verified cache" if reuse else "fallback" if fallback else "official API", snapshot["sources"]["parks"]["fetched"])
    snapshot["checked"]=min(item["fetched"] for item in snapshot["sources"].values())
    snapshot["revision"]=hashlib.sha256(json.dumps(snapshot["sha256"],sort_keys=True).encode()).hexdigest()[:16]
    print("Snapshot",snapshot["revision"],flush=True)
    out.parent.mkdir(exist_ok=True)
    if out.exists():
        old=json.loads(out.read_text(encoding="utf8"))
        for key,counts in snapshot["stats"].items():
            if not .8 <= counts[2]/old["stats"][key][2] <= 1.5:
                raise ValueError("Unexpected row count: "+key)
    tmp=out.with_suffix(".tmp")
    tmp.write_text(json.dumps(snapshot,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf8")
    tmp.replace(out)
    print(snapshot["checked"],periods,out.stat().st_size)


if __name__=="__main__":
    main()
