"""Build public ODbL directories from a Geofabrik Taiwan .osm.pbf snapshot."""
import json
import sys
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
from shapely.ops import unary_union

LIVING = {
    "hospital": "醫院", "clinic": "診所", "pharmacy": "藥局",
    "kindergarten": "幼兒園", "school": "學校", "college": "大專",
    "university": "大專", "library": "圖書館", "community_centre": "社區中心",
    "parking": "停車場", "sports_centre": "運動中心",
    "supermarket": "超市", "convenience": "便利商店",
}
DINING = {"restaurant", "fast_food", "cafe", "food_court"}
REGION = (121.18, 24.62, 122.12, 25.36)


def within(lon, lat):
    west, south, east, north = REGION
    return west < lon < east and south < lat < north


def coordinates(obj):
    if obj.is_node():
        if obj.location.valid() and within(obj.lon, obj.lat):
            return obj.lon, obj.lat
    elif obj.is_way() and obj.is_closed() and len(obj.nodes) >= 4:
        first = obj.nodes[0]
        if (first.location.valid() and within(first.lon, first.lat)
                and all(n.location.valid() for n in obj.nodes)):
            point = Polygon([(n.lon, n.lat) for n in obj.nodes]).buffer(0).representative_point()
            if not point.is_empty:
                return point.x, point.y
    return None


def export(source):
    project = Transformer.from_crs(4326, 3826, always_xy=True).transform
    districts = []
    polygons = []
    for city in ("taipei", "newtaipei"):
        data = json.loads(Path(f"public/{city}.json").read_text(encoding="utf8"))
        for district, rings in data["areas"].items():
            districts.append((city, district))
            polygons.append(unary_union([Polygon(ring).buffer(0) for ring in rings]))
    index = STRtree(polygons)
    processor = osmium.FileProcessor(source).with_locations().with_filter(
        osmium.filter.KeyFilter("amenity", "leisure", "shop", "railway"))
    version = processor.header.get("osmosis_replication_timestamp")
    if not version:
        raise ValueError("OSM snapshot has no date")
    living, supplement = [], []
    for obj in processor:
        tag = obj.tags
        if tag.get("access") in ("private", "no") or tag.get("disused") == "yes":
            continue
        name = tag.get("name:zh-Hant") or tag.get("name:zh") or tag.get("name")
        amenity = tag.get("amenity")
        kind = LIVING.get(tag.get("shop")) or LIVING.get(amenity) or LIVING.get(tag.get("leisure"))
        extra = None
        if tag.get("railway") == "subway_entrance":
            extra = "捷運出入口"
            name = name or "捷運出入口" + (" " + tag["ref"] if tag.get("ref") else "")
        elif tag.get("leisure") == "park":
            extra = "公園"
        elif amenity in DINING:
            extra = "餐飲"
        if kind in ("超市", "便利商店"):
            name = name or tag.get("brand")
        if not name or len(name) > 80 or not (extra or kind):
            continue
        ll = coordinates(obj)
        if ll is None:
            continue
        x, y = map(round, project(*ll))
        hits = index.query(Point(x, y), predicate="covered_by")
        if not len(hits):
            continue
        city, district = districts[min(hits)]
        identity = obj.type_str() + str(obj.id)
        if kind:
            if kind == "學校":
                for part, level in (("國民小學", "國小"), ("國民中學", "國中"),
                                    ("高級中學", "高中"), ("高級職業", "高中職")):
                    if part in name:
                        kind = level
                        break
            living.append([kind, name, x, y, district, identity])
        if extra and city == "newtaipei":
            supplement.append([extra, name, x, y, district, identity])
    meta = dict(source="© OpenStreetMap contributors · ODbL 1.0", version=version)
    for filename, rows, groups in (
        ("facilities", living, {"醫院", "超市", "便利商店"}),
        ("newtaipei-osm", supplement, {"捷運出入口", "公園", "餐飲"}),
    ):
        if len(rows) < 1000 or not groups <= {row[0] for row in rows}:
            raise ValueError(f"Incomplete {filename} snapshot")
    for filename, rows in (("facilities", living), ("newtaipei-osm", supplement)):
        # Exact duplicates can occur when the same POI is represented by a point and a building.
        unique = {tuple(row[:5]): row for row in sorted(rows, reverse=True)}
        target = Path(f"public/{filename}.json")
        target.write_text(json.dumps(dict(meta, rows=sorted(unique.values())),
                                     ensure_ascii=False, separators=(",", ":")) + "\n",
                          encoding="utf8")
        print(filename, version, len(unique), len({row[4] for row in rows}))


if __name__ == "__main__":
    export(sys.argv[1] if len(sys.argv) > 1 else ".local/tw.pbf")
