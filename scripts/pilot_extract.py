"""Run inside .local/bench130 for a local benchmark only."""
import osmium
file='../tw.pbf'
f=osmium.FileProcessor(file).with_locations().with_filter(osmium.filter.KeyFilter('highway','barrier'))
with osmium.BackReferenceWriter('pilot.osm.pbf',file,overwrite=True) as out:
    for way in f:
        if not way.is_way() or not way.nodes: continue
        n=way.nodes[0]
        if n.location.valid() and 121.45<=n.lon<=121.545 and 25.003<=n.lat<=25.055:
            out.add(way)
