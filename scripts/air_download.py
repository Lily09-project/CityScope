"""Read public CSV resource metadata. Cache pages locally and never log the download query."""
from pathlib import Path
import json,csv,io,time,requests,sys
from datetime import datetime,timedelta
from urllib.parse import urlsplit
from air import aggregate

def main(end):
    root=Path('.local')/('air-'+end.date().isoformat())
    root.mkdir(exist_ok=True,parents=True)
    meta=requests.get('https://data.gov.tw/api/v2/rest/dataset/151824',timeout=30).json()['result']
    if str(meta['license'])!='1':
        raise ValueError('review terms')
    url=next(d['resourceDownloadUrl'] for d in meta['distribution'] if d['resourceFormat']=='CSV')
    if urlsplit(url)._replace(query='',fragment='').geturl()!='https://data.moenv.gov.tw/api/v2/aqx_p_488':
        raise ValueError('review resource')
    rows=[]
    seen=set()
    with requests.Session() as session:
        for offset in range(0,90000,1000):
            path=root/f'{offset}.csv'
            if not path.exists():
                time.sleep(.6)
                response=session.get(url,params={'offset':offset},timeout=30)
                if not response.ok or b'datacreationdate' not in response.content[:600].lower():
                    raise ValueError('resource unavailable')
                path.write_bytes(response.content)
            page=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))))
            if not page:break
            last=min(row['datacreationdate'] for row in page)
            if last in seen:raise ValueError('page repeated')
            seen.add(last)
            print(offset,last,flush=True)
            rows.extend(page)
            if datetime.fromisoformat(last)<end-timedelta(days=30):break
        else: raise ValueError('partial period')
    result=aggregate(rows,end)
    if not any(r[3][1] is not None for r in result['rows']):
        raise ValueError('insufficient valid hours')
    print('stations',len(result['rows']))
    Path('public/air.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
if __name__=='__main__':
    try:main(datetime.strptime(sys.argv[1],'%Y-%m-%d'))
    except requests.RequestException:
        raise SystemExit('Public AQI service unavailable') from None
