"""Build a bounded pedestrian network from a Geofabrik Taiwan OSM snapshot."""
import sys, time, json, hashlib
from pathlib import Path
import osmium

start = time.monotonic()
file = sys.argv[1]
out = Path(sys.argv[2] if len(sys.argv) > 2 else ".local/walk-stage")
out.mkdir(exist_ok=True, parents=True)
stamp = osmium.io.Reader(file).header().get("osmosis_replication_timestamp")
vertices = {}
bound = (121.45, 25.003, 121.545, 25.055)
roads = []
blocks = []


class Pilot(osmium.SimpleHandler):
    def node(self, n):
        x = n.location.lon
        y = n.location.lat
        if bound[0] <= x <= bound[2] and bound[1] <= y <= bound[3]:
            t = n.tags
            if t.get("foot", t.get("access")) not in ("no", "private") and t.get(
                "barrier"
            ) not in ("wall", "fence"):
                vertices[n.id] = (round(x * 1e7), round(y * 1e7))

    def way(self, w):
        t = w.tags
        h = t.get("highway")
        if not h and t.get("barrier") not in ("wall", "fence", "retaining_wall"):
            return
        if w.nodes[0].ref not in vertices and w.nodes[-1].ref not in vertices:
            return
        access = t.get("foot", t.get("access", "yes"))
        barrier = h in ("primary", "trunk", "secondary", "motorway") or not h
        walk = h in (
            "steps",
            "footway",
            "pedestrian",
            "living_street",
            "residential",
            "service",
            "unclassified",
            "tertiary",
            "path",
            "track",
        ) or (
            h in ("cycleway", "primary", "secondary", "road")
            and t.get("foot") in ("designated", "yes", "permissive")
        )
        if not walk and not barrier:
            return
        bridge = t.get("bridge", "no") != "no"
        if walk and (
            access not in ("yes", "designated", "permissive", "public")
            or t.get("area") == "yes"
            or t.get("indoor") == "yes"
            or t.get("sidewalk") == "separate"
            or t.get("construction")
            or t.get("oneway:foot") == "yes"
            or t.get("conveying")
            or t.get("motorroad") == "yes"
        ):
            return
        prev = None
        for n in w.nodes:
            v = n.ref if n.ref in vertices else None
            if prev and v and v != prev:
                if walk:
                    roads.append(
                        (prev, v, w.id, 2 if bridge else 1 if h == "steps" else 0)
                    )
                if barrier and not bridge and t.get("tunnel", "no") == "no":
                    blocks.append((prev, v))
            prev = v


f = osmium.filter
Pilot().apply_file(file, filters=[f.EntityFilter(osmium.osm.NODE | osmium.osm.WAY)])
print(
    "extract",
    len(vertices),
    len(roads),
    len(blocks),
    time.monotonic() - start,
    flush=True,
)
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from pyproj import Transformer
from shapely import LineString, STRtree

key = {n: i for i, n in enumerate(sorted({n for a, b, _, _ in roads for n in (a, b)}))}
u, v = zip(*[(key[a], key[b]) for a, b, _, _ in roads])
_, groups = connected_components(
    coo_matrix((np.ones(len(u)), (u, v)), shape=(len(key), len(key))), directed=False
)
main = np.argmax(np.bincount(groups))
nodes = {n: i for i, n in enumerate(n for n in key if groups[key[n]] == main)}
transform = Transformer.from_crs(4326, 3826, always_xy=True)
inverse = Transformer.from_crs(3826, 4326, always_xy=True)


def pos(n):
    return transform.transform(*(i / 1e7 for i in vertices[n]))


points = np.array([pos(n) for n in nodes])
tree = cKDTree(points)
edges = [(nodes[a], nodes[b], w, k) for a, b, w, k in roads if a in nodes]
walls = [[*pos(a), *pos(b)] for a, b in blocks]
segments = STRtree([LineString([r[:2], r[2:]]) for r in walls])


def snap(x, y, limit=30):
    for d, i in zip(*tree.query([x, y], k=20)):
        if d > limit or len(
            segments.query(LineString([(x, y), points[i]]), predicate="crosses")
        ):
            continue
        return [int(i), round(float(d), 2)]


names = [
    "板橋站出口1",
    "龍山寺站出口1",
    "西門站出口1",
    "台北車站M4",
    "忠孝新生站出口2",
    "頂溪站出口1",
    "古亭站出口1",
    "東門站出口1",
    "大安森林公園站出口1",
]
places = []
for city in ("taipei", "newtaipei"):
    for name, x, y, *_ in json.loads(
        Path("public/" + city + ".json").read_text(encoding="utf8")
    )["places"]["metro"]:
        hit = snap(*transform.transform(x, y))
        if name in names:
            print(name, hit)
        if hit:
            places.append([name, x, y])
grid = []
for size in [100, 250]:
    count = 0
    for x in range(290000 + size // 2, 310000, size):
        for y in range(2760000 + size // 2, 2780000, size):
            hit = snap(x, y, 20)
            if hit:
                count += 1
                if size == 250:
                    grid.append([x, y, *hit])
    print(size, count)
print(len(nodes), len(edges), len(walls), len(places), len(grid))
(out / "walk.bin").write_bytes(
    np.array([len(nodes), len(edges), len(walls)], dtype="<i4").tobytes()
    + np.round(points * 100).astype("<i4").tobytes()
    + np.array(edges, dtype="<i4").tobytes()
    + np.round(np.array(walls) * 100).astype("<i4").tobytes()
)
(out / "walk.json").write_text(
    json.dumps(
        dict(
            source="© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright",
            version=stamp,
            sha256=hashlib.sha256((out / "walk.bin").read_bytes()).hexdigest(),
            places=places,
            grid=grid,
        ),
        ensure_ascii=False,
        separators=(",", ":"),
    ),
    encoding="utf8",
)


print("wall time", time.monotonic() - start, "s")
print(
    "Pin walk.json digest in src/walk.ts:",
    hashlib.sha256((out / "walk.json").read_bytes()).hexdigest(),
)
