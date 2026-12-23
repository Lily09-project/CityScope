"""Download the public Taipei environmental noise quarter report."""
from pathlib import Path
from html.parser import HTMLParser
from zipfile import ZipFile
from io import BytesIO
import requests

STATIONS="https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=ac5e1557-5590-4bec-8709-e5f0f8d4bd1e"
REPORT="https://www.tldep.gov.taipei/Public/DownLoad/Noise_Report.aspx"

class Query(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values={}
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if tag=='input' and d.get('type') in ['hidden','submit'] and d.get('name'):
            if d['type']=='hidden' or d['name'].endswith('$btn_download'):
                self.values[d['name']]=d.get('value','')


if __name__=='__main__':
    with requests.Session() as session:
        pos=session.get(STATIONS,timeout=30)
        pos.raise_for_status()
        page=session.get(REPORT,timeout=30)
        page.raise_for_status()
        form=Query()
        form.feed(page.content.decode("utf-8-sig"))
        form.values.update({"ctl00$CPH_Content$ddl_year":"2026","ctl00$CPH_Content$ddl_season":"2"})
        data=session.post(REPORT,data=form.values,timeout=40)
        data.raise_for_status()
        print(data.headers.get('Content-Disposition'),len(data.content))
        with ZipFile(BytesIO(data.content)) as archive:
            archive.getinfo("content.xml")
        Path('.local/noise.ods').write_bytes(data.content)
        Path('.local/noise.csv').write_bytes(pos.content)
