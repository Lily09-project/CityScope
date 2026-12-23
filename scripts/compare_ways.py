"""Run after check_routes.mjs with working directory .local/bench130."""
import json
from pathlib import Path
import valhalla
import osmium

actor = valhalla.Actor(json.load(open("val.json")))
cases = json.loads(Path("differences.json").read_text())
ids = set()
for case in cases:
    pts = [dict(lon=x,lat=y) for x,y in case["points"]]
    leg = actor.route(dict(locations=pts, costing="pedestrian", costing_options={"pedestrian":{"walking_speed":4.32}}))["trip"]["legs"][0]
    walk = actor.trace_attributes(dict(costing="pedestrian",encoded_polyline=leg["shape"],shape_match="edge_walk"))
    case["external"] = [e["way_id"] for e in walk["edges"]]
    ids.update(case["external"] + case["ways"])
tags = {}
for w in osmium.FileProcessor("pilot.osm.pbf"):
    if w.is_way() and w.id in ids:
        tags[w.id] = [w.tags.get(k,"") for k in ("name","highway","foot","bridge","sidewalk")]
for case in cases:
    print(case["a"],case["b"],case["delta"])
    for key,other in [("external","ways"),("ways","external")]:
        diff=list(dict.fromkeys(n for n in case[key] if n not in case[other]))
        print(key,[(n,tags.get(n)) for n in diff if n in tags and (tags[n][3] or tags[n][1] in ("primary","secondary") or len(diff)<8)][:6])
Path("way-evidence.json").write_text(json.dumps(dict(tags=tags,cases=cases),ensure_ascii=False))
