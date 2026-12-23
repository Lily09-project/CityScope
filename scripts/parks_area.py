"""Union closed OSM park ways within each municipal district."""
from facilities import areas,osmium,source,project,Polygon,unary_union,json,Path
from shapely.ops import transform
from shapely.strtree import STRtree
f=osmium.FileProcessor(source).with_locations().with_filter(osmium.filter.TagFilter(('leisure','park')))
polygons=[]
for obj in f:
    if not obj.is_way() or not obj.is_closed() or len(obj.nodes)<4 or obj.tags.get('access') in ('no','private'):
        continue
    a=obj.nodes[0]
    if not a.location.valid() or not (121.18<a.lon<122.12 and 24.62<a.lat<25.36):
        continue
    if all(n.location.valid() for n in obj.nodes):
        polygons.append(transform(project,Polygon([(n.lon,n.lat) for n in obj.nodes])).buffer(0))
index=STRtree(polygons)
rows=[]
for name,area in areas.items():
    part=unary_union([polygons[i] for i in index.query(area)]).intersection(area)
    rows.append([name,round(part.area),round(area.area)])
assert len(rows)==41 and all(0<=p<=a for _,p,a in rows)
Path('public/parks-area.json').write_text(json.dumps(dict(version=f.header.get('osmosis_replication_timestamp'),source='© OpenStreetMap contributors · ODbL 1.0',rows=rows),ensure_ascii=False),encoding='utf8')
print(len(polygons),len(rows))
