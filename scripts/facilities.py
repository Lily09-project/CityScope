"""Offline OSM pilot. Run from repository root with a local Taiwan PBF."""
import json
from pathlib import Path
import osmium
from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

source = '.local/tw.pbf'
types = {'hospital':'醫院','clinic':'診所','pharmacy':'藥局','kindergarten':'幼兒園',
         'school':'學校','college':'大專','university':'大專','library':'圖書館',
         'community_centre':'社區中心','parking':'停車場','sports_centre':'運動中心'}
project = Transformer.from_crs(4326,3826,always_xy=True).transform
areas = {}
for city in ('taipei','newtaipei'):
    for district,rings in json.loads(Path(f'public/{city}.json').read_text(encoding='utf8'))['areas'].items():
        areas[district] = unary_union([Polygon(r).buffer(0) for r in rings])
seen = set()
rows = []
def collect(obj):
    tag = obj.tags
    name = tag.get('name:zh') or tag.get('name')
    kind = types.get(tag.get('amenity') or tag.get('leisure'))
    if not name or not kind or tag.get('access') in ('private','no') or len(name)>80:
        return
    if obj.is_node():
        lon,lat = obj.location.lon,obj.location.lat
    elif obj.is_way() and obj.is_closed() and len(obj.nodes)>=4:
        if not obj.nodes[0].location.valid() or not 121.2<obj.nodes[0].lon<122.1:
            return
        if not all(n.location.valid() for n in obj.nodes):
            return
        pt = Polygon([(n.lon,n.lat) for n in obj.nodes]).representative_point()
        lon,lat = pt.x,pt.y
    else:
        return
    if not (121.2<lon<122.1 and 24.64<lat<25.32):
        return
    x,y=map(round,project(lon,lat))
    point=Point(x,y)
    district=next((k for k,p in areas.items() if p.covers(point)),None)
    if not district:
        return
    if kind=='學校':
        for part,level in [('國民小學','國小'),('國民中學','國中'),('高級中學','高中'),('高級職業','高中職')]:
            if part in name:
                kind=level
                break
    if (name,kind,district) in seen:return
    seen.add((name,kind,district))
    rows.append([kind,name,x,y,district,obj.type_str()+str(obj.id)])

if __name__=='__main__':
    f=osmium.FileProcessor(source).with_locations().with_filter(osmium.filter.KeyFilter('amenity','leisure'))
    for obj in f:
        collect(obj)
    stamp=f.header.get('osmosis_replication_timestamp')
    assert len(rows)>1000 and stamp
    Path('public/facilities.json').write_text(json.dumps(dict(source='© OpenStreetMap contributors · ODbL 1.0',version=stamp,rows=sorted(rows)),ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(stamp,len(rows),len(set(r[4] for r in rows)))
