"""Generate a field-limited Taipei parking directory, never cache availability."""
import json
from pathlib import Path
from xml.etree import ElementTree
import requests

URL = "https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.xml"


def extract(content):
    tree = ElementTree.fromstring(content)
    rows = {}
    for park in tree.findall("PARK"):
        try:
            x, y = (float(park.findtext(k)) for k in ["TW97X", "TW97Y"])
            total = int(park.findtext("TOTALCAR"))
            name, code = (park.findtext(k).strip() for k in ["NAME", "ID"])
        except (ValueError, TypeError, AttributeError):
            continue
        if not (280000 < x < 325000 and 2750000 < y < 2800000 and 0 < total < 20000 and code and name):
            continue
        if code in rows:
            raise ValueError("duplicate facility ID")
        rows[code] = [code, name, round(x), round(y), total, park.findtext("TYPE") == "1"]
    if len(rows) < 100:
        raise ValueError("insufficient parking directory")
    return dict(updated=tree.findtext("UPDATETIME"), rows=list(rows.values()))


if __name__ == "__main__":
    response = requests.get(URL, timeout=(6, 30))
    response.raise_for_status()
    data = extract(response.content)
    print(data["updated"], len(data["rows"]))
    target = Path("public/parking.json")
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",",":")), encoding="utf8")
    tmp.replace(target)
