"""Build a separately versioned New Taipei snapshot using verified public inputs."""
import argparse
import hashlib
import io
import json
import unicodedata
import zipfile
from collections import Counter
from datetime import datetime
from pathlib import Path

import shapefile
from shapely.geometry import Point, Polygon, shape
from shapely.ops import transform, unary_union
from pipeline import LOCAL, PROJECT, TAIPEI, URLS, csv_rows, download, housing, seasons

BIKE = "https://data.ntpc.gov.tw/api/datasets/010e5b15-3823-4b20-b401-b1cf000550c5/csv/file"
PARK = "https://data.ntpc.gov.tw/api/datasets/5fe3a136-29cc-4695-a17e-6636a32c3342/csv/file"


def polygons(g):
    return list(g.geoms) if g.geom_type == "MultiPolygon" else [g]


def boundaries(g):
    rings = []
    for piece in polygons(g):
        # TWD97 projection can leave sub-square-metre slivers along shared
        # borders. Remove them before metre rounding inflates them.
        polygon = Polygon(piece.exterior, [h for h in piece.interiors if Polygon(h).area >= 1]).simplify(3)
        for line in [polygon.exterior, *polygon.interiors]:
            points = [[round(x), round(y)] for x, y in line.coords]
            if len(set(map(tuple, points))) >= 3:
                rings.append(points)
    return rings


def shapes(data):
    archive = zipfile.ZipFile(io.BytesIO(data))
    stem = next(n[:-4] for n in archive.namelist() if n.startswith("TOWN_MOI") and n.endswith(".shp"))
    files = {ext: io.BytesIO(archive.read(stem+"."+ext)) for ext in ("shp", "dbf", "shx")}
    areas, taipei = {}, []
    codes = {}
    for f in shapefile.Reader(**files).iterShapeRecords():
        county = f.record.COUNTYNAME
        if county not in ("臺北市", "新北市"):
            continue
        geom = transform(PROJECT, shape(f.shape)).buffer(0)
        if county == "臺北市":
            taipei.append(geom)
        else:
            name = f.record.TOWNNAME
            if any(p.interiors for p in polygons(geom)):
                raise ValueError("Unexpected district hole: " + name)
            areas[name] = geom
            codes[name] = f.record.TOWNCODE
    if len(areas) != 29 or len(set(codes.values())) != 29 or len(taipei) != 12:
        raise ValueError("Incomplete city boundaries")
    return areas, codes, unary_union(taipei)


def points(rows, key, area):
    result, seen, bad = [], set(), 0
    for row in rows:
        bike = key == "bike"
        x, y, label = ("lng", "lat", "sna") if bike else ("經度", "緯度", "出入口名稱")
        lng, lat = float(row[x]), float(row[y])
        name = unicodedata.normalize("NFKC", row[label]).strip().removeprefix("YouBike2.0_")
        identity = row["sno"] if bike else (name, lng, lat)
        if not identity or not name or identity in seen or not (121 < lng < 122.2 and 24.5 < lat < 25.5):
            bad += 1
            continue
        if bike and (row["scity"] != "新北市" or row["act"] not in ("0", "1")):
            raise ValueError("Unexpected operator or status")
        seen.add(identity)
        if not area.covers(Point(*PROJECT(lng, lat))):
            continue
        point = [name, round(lng, 6), round(lat, 6)]
        if bike:
            point.append(row["act"] == "1")
        result.append(point)
    if bad > len(rows)*.05 or len(result) < (1400 if key == "bike" else 90):
        raise ValueError("Incomplete layer: " + key)
    return sorted(result), [len(rows), bad, len(result)]


def build(raw, periods):
    areas, codes, taipei = shapes(raw["areas"])
    city = unary_union(list(areas.values()))
    boundary = city.buffer(25)
    places, stats = {"parks": []}, {}
    bikes = csv_rows(raw["bike"])
    for key, rows in [("metro", csv_rows(raw["metro"], "cp950")), ("bike", bikes)]:
        places[key], stats[key] = points(rows, key, boundary)
    parks = csv_rows(raw["parkDirectory"])
    park_counts = Counter(r["area"] for r in parks)
    if not park_counts or not set(park_counts) <= set(areas):
        raise ValueError("Unexpected park districts")
    sales = housing(raw, periods, county="f")
    if not set(sales["byArea"]) <= set(areas):
        raise ValueError("Unexpected sale district")
    for district in areas:
        sales["byArea"].setdefault(district, [])
    updated = max(datetime.strptime(row["mday"], "%Y%m%dT%H%M%S") for row in bikes)
    return dict(schema=1, model="1.0", stats=stats, places=places, food=[],
                city=boundaries(city), unionCity=boundaries(city.union(taipei)),
                areas={k: boundaries(v) for k, v in areas.items()}, codes=codes,
                housing=sales, bikeTime=updated.isoformat(" "), parkDirectory=park_counts,
                coverage=dict(metro="partial", bike="available", parks="missing", food="missing"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    LOCAL.mkdir(parents=True, exist_ok=True)
    periods = seasons(datetime.now(TAIPEI))
    urls = dict(metro=URLS["metro"], areas=URLS["areas"], bike=BIKE, parkDirectory=PARK)
    for q in periods:
        urls[q] = f"https://plvr.land.moi.gov.tw/DownloadSeason?season={q}&type=zip&fileName=lvr_landCSV.zip"
    files = {"bike": "nt_bike", "parkDirectory": "nt_parks"}
    raw = {k: download(files.get(k, k), url, args.offline) for k, url in urls.items()}
    data = build(raw, periods)
    counts = {k: v[0] for k, v in data["stats"].items()}
    counts.update(data["housing"]["rows"], areas=29, parkDirectory=sum(data["parkDirectory"].values()))
    data["sources"] = {k: dict(url=url, rows=counts[k], fetched=datetime.fromtimestamp(
        (LOCAL / files.get(k, k)).stat().st_mtime, TAIPEI).isoformat(timespec="minutes"))
        for k, url in urls.items()}
    data["sha256"] = {k: hashlib.sha256(v).hexdigest() for k, v in raw.items()}
    data["checked"] = min(r["fetched"] for r in data["sources"].values())
    data["revision"] = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:16]
    target = Path("public/newtaipei.json")
    target.parent.mkdir(exist_ok=True)
    if target.exists():
        old = json.loads(target.read_text(encoding="utf8"))
        for key, stats in data["stats"].items():
            if not .8 <= stats[2] / old["stats"][key][2] <= 1.5:
                raise ValueError("Unexpected coverage change: " + key)
        if data["checked"] < old["checked"] or data["bikeTime"] < old["bikeTime"]:
            raise ValueError("Refusing older snapshot")
    temp = target.with_suffix(".tmp")
    temp.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False), encoding="utf8")
    temp.replace(target)
    print(data["revision"], data["stats"], target.stat().st_size)


if __name__ == "__main__":
    main()
