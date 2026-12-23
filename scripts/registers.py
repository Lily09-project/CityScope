"""Aggregate government registers by district. Exclude contact and address fields."""
import json,csv,zipfile,hashlib
from pathlib import Path
from collections import defaultdict
from xml.etree import ElementTree as ET
from datetime import datetime

files={k:Path('.local/'+('source-' if k=='39284' else 'current-')+k) for k in ('39284','6086','6087','6088','6089','15393','99567')}
areas=[a for city in ('taipei','newtaipei') for a in json.loads(Path('public/'+city+'.json').read_text(encoding='utf8'))['areas']]
groups=defaultdict(set)
def add(kind,address,id):
    normalized=address.replace('台北市','臺北市')
    if not id:return
    area=next((a for a in areas if '臺北市'+a in normalized or '新北市'+a in normalized),None)
    if area:groups[area,kind].add(id)
def rows(key):
    with files[key].open(encoding='utf-8-sig',newline='') as f:
        yield from csv.DictReader(f)
for key,kind in [('6086','幼兒園'),('6087','國小'),('6088','國中'),('6089','一般高中')]:
    for row in rows(key):
        if row['學年度']=='115':
            add(kind,row['地址'],row['代碼'])
for row in rows('39284'):
    try:
        end=row['終止合約或歇業日期'].strip()
        if end and datetime.strptime(end,'%Y%m%d')<datetime(2026,12,23):continue
        date=datetime.strptime(row['合約起日'],'%Y%m%d')
    except ValueError:continue
    if date<=datetime(2026,12,23):
        add('藥局',row['地址'],row['醫事機構代碼'])
for city in json.loads(files['99567'].read_text(encoding='utf-8-sig')):
    for branch in city['圖書館資訊']:
        add('圖書館',branch['Address'],branch['Name'])
with zipfile.ZipFile(files['15393']) as z,z.open('content.xml') as f:
    for event,row in ET.iterparse(f):
        if not row.tag.endswith('}table-row'):continue
        cells=[''.join(c.itertext()) for c in list(row)[:4]]
        if len(cells)==4:
            key,name,_,district=cells
            for category in ['診所','醫院']:
                if category in name:
                    add(category,district,key)
                    break
        row.clear()
report=[[area,kind,len(ids)] for (area,kind),ids in sorted(groups.items())]
assert len(set(r[1] for r in report))==8
print({kind:sum(n for _,k,n in report if k==kind) for kind in set(r[1] for r in report)})
Path('public/registers.json').write_text(json.dumps(dict(asOf='2026-12-23',sha256={k:hashlib.sha256(file.read_bytes()).hexdigest() for k,file in files.items()},rows=report),ensure_ascii=False),encoding='utf8')
