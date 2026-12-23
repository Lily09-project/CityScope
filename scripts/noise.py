"""Match open Taipei quarterly noise data to measurement locations."""
import csv
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZipFile


def build(stations: Path, report: Path):
    with stations.open(encoding="cp950",newline="") as f:
        locations=list(csv.DictReader(f))
    by_name={row["測點名稱"]:row for row in locations}
    if len(locations)!=24 or len(by_name)!=24:
        raise ValueError("Ambiguous or missing station")
    with ZipFile(report) as quarter:
        doc=ET.fromstring(quarter.read('content.xml'))
    rows=[]
    sheet=doc.findall('.//{*}table-row')
    if ["".join(c.itertext()) for c in list(sheet[0])[:7]]!=["測站","年","季","夜","日","晚","單位"]:
        raise ValueError("Unexpected columns")
    for row in sheet[1:]:
        cells=["".join(c.itertext()).strip() for c in list(row)[:7]]
        if not cells or not cells[0]:
            continue
        name,year,season,night,day,evening,unit=cells
        if (year,season,unit)!=("115","2","分貝 db(A)"):
            raise ValueError("Unexpected quarter or unit")
        loc=by_name.pop(name)
        x,y=float(loc["經度"]),float(loc["緯度"])
        if not (121.4<x<121.7 and 24.9<y<25.25):
            raise ValueError("Outside Taipei")
        levels=[float(n) for n in (day,evening,night)]
        if not all(0<n<150 for n in levels):
            raise ValueError("Invalid measurement")
        rows.append([name,loc["測點性質"],x,y,*levels])
    if by_name or any(sum(r[1]==k for r in rows)!=12 for k in ("一般地區","道路交通")):
        raise ValueError("Incomplete report")
    return dict(quarter="115S2",unit="dB(A)",rows=rows,
                sha256={p.suffix[1:]:hashlib.sha256(p.read_bytes()).hexdigest() for p in [stations,report]})


if __name__=="__main__":
    snapshot=build(Path('.local/noise.csv'),Path('.local/noise.ods'))
    Path('public/noise.json').write_text(json.dumps(snapshot,ensure_ascii=False,separators=(',',':')),encoding='utf8')
