"""Aggregate a local official AQX_P_488 CSV. Only publish a complete comparable period."""
from collections import defaultdict
from datetime import datetime,timedelta
from pathlib import Path
import csv,math,json,sys

def aggregate(rows,end):
    start=end-timedelta(days=30)
    grouped=defaultdict(dict)
    for source in rows:
        r={k.lower().strip():v for k,v in source.items()}
        if r.get('county') not in ('臺北市','台北市','新北市'):
            continue
        stamp=datetime.fromisoformat((r.get('datacreationdate') or r.get('publishtime') or '').replace('/','-'))
        if not start<=stamp<end or stamp.minute or stamp.second:
            continue
        lat,lon=float(r['latitude']),float(r['longitude'])
        if not (24.5<lat<25.5 and 121<lon<122.2):
            raise ValueError('unexpected coordinate')
        station=(r['sitename'],lat,lon)
        def valid(v):
            try:n=float(v)
            except (ValueError,TypeError):return None
            return n if math.isfinite(n) and n>=0 else None
        values=(valid(r.get('aqi')),valid(r.get('pm2.5')))
        if stamp in grouped[station] and grouped[station][stamp]!=values:
            raise ValueError('conflicting hour')
        grouped[station][stamp]=values
    def stat(values):
        a=[x for x in values if x is not None]
        return [len(a),round(sum(a)/len(a),1) if len(a)>=540 else None]
    return dict(start=start.date().isoformat(),end=end.date().isoformat(),rows=[
        [*key,stat(x[0] for x in data.values()),stat(x[1] for x in data.values())]
        for key,data in sorted(grouped.items())])

if __name__=='__main__':
    with open(sys.argv[1],encoding='utf-8-sig',newline='') as f:
        result=aggregate(csv.DictReader(f),datetime.strptime(sys.argv[2],'%Y-%m-%d'))
    if not any(r[3][1] is not None for r in result['rows']):
        raise ValueError('insufficient valid hours')
    Path('public/air.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
