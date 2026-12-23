"""Benchmark only, in .local/bench130. Convert the existing Taipei metro arcs into two-stop test trips."""
import csv,io,json,subprocess,zipfile,time,requests
from pathlib import Path
from datetime import datetime,timedelta,timezone
base=Path.cwd()
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {schedule} from '../../src/transitSchedule.ts'
import {transitStops,trip,dates} from '../../src/transit.ts'
const stops=transitStops.slice(0,10)
const rows=[]
for(const [day,hour] of [[0,8],[0,13],[0,18],[1,10]])for(const a of stops)for(const b of stops){
 const r=trip(a.id,b.id,dates[day],hour*3600,'metro')
 rows.push([day,hour,a.name,b.name,typeof r==='string'?null:r.seconds])
}
console.log(JSON.stringify({schedule,stops,rows}))
"""]))
names={v['name'].split('出口')[0].replace('M4',''):v['ll'] for v in data['stops']}
station={k:i+1 for i,k in enumerate(names)}
def stamp(t):return f'{t//3600:02d}:{t//60%60:02d}:{t%60:02d}'
def make():
    trips=[]
    times=[]
    for s in data['schedule']:
        for day,table in enumerate(s['schedules']):
            for mins in table.values():
                for minute in mins:
                    for dest,sec in s['durations'].items():
                        id=len(trips)+1
                        trips.append([s['line'],day+1,id])
                        for k,(n,t) in enumerate([(s['origin'],minute*60),(dest,minute*60+sec)]):
                            times.append([id,stamp(t),stamp(t),station[n],k+1])
    with zipfile.ZipFile('metro.gtfs.zip','w',zipfile.ZIP_DEFLATED) as z:
        def put(name,columns,rows):
            f=io.StringIO()
            w=csv.writer(f)
            w.writerow(columns.split())
            w.writerows(rows)
            z.writestr(name+'.txt',f.getvalue())
        put('feed_info','feed_id feed_publisher_name feed_publisher_url feed_lang',[['CS','CityScope','https://lily09-project.github.io/CityScope/','zh-TW']])
        put('agency','agency_id agency_name agency_url agency_timezone',[[1,'CityScope test','https://www.metro.taipei','Asia/Taipei']])
        put('calendar_dates','service_id date exception_type',[[1,20261221,1],[2,20261220,1]])
        put('stops','stop_id stop_name stop_lat stop_lon',[[station[n],n,y,x] for n,(x,y) in names.items()])
        put('routes','route_id agency_id route_short_name route_type',[[l,1,l,1] for l in ('BL','G','O','R')])
        put('transfers','from_stop_id to_stop_id transfer_type min_transfer_time',[[id,id,2,360 if n=='台北車站' else 240] for n,id in station.items()])
        put('trips','route_id service_id trip_id',trips)
        put('stop_times','trip_id arrival_time departure_time stop_id stop_sequence',times)
    Path('router-config.json').write_text('{"routingDefaults":{"transferSlack":"0s"}}')
    Path('build-config.json').write_text('{"transitServiceStart":"2026-12-19","transitServiceEnd":"2026-12-23"}')

def run():
    java=str(next(Path("jre").glob("*/bin/java.exe")))
    with open('otp-run.log','w') as f:
        cmd=[java,'-Xmx2400m','-jar','otp.jar','--build','--serve','--bindAddress','127.0.0.1','--port','18438','.']
        proc=subprocess.Popen(cmd,stdout=f,stderr=subprocess.STDOUT)
        url='http://127.0.0.1:18438/otp/gtfs/v1'
        try:
            for _ in range(150):
                if proc.poll()!=None:raise RuntimeError('OTP exited')
                try:
                    if requests.post(url,json={'query':'{routes { gtfsId }}'},timeout=2).ok:break
                except requests.RequestException:pass
                time.sleep(1)
            with open('otp.csv','w',encoding='utf8',newline='') as out:
                w=csv.writer(out)
                w.writerow(['date','hour','from','to','metro_s','otp_s','mode','ms'])
                for day,hour,a,b,sec in data['rows']:
                    date='2026-12-20' if day else '2026-12-21'
                    def loc(n):
                        return '"CS:'+str(station[n.split('出口')[0].replace('M4','')])+'"'
                    q='{plan(fromPlace:'+loc(a)+',toPlace:'+loc(b)+',date:"'+date+'",time:"%02d:02:00",walkSpeed:1.2,numItineraries:3){itineraries{endTime legs{mode}}}}'%hour
                    t=time.monotonic()
                    r=requests.post(url,json={'query':q},timeout=12).json()
                    if r.get('errors'):raise ValueError(r['errors'][0])
                    choices=r['data']['plan']['itineraries']
                    st=datetime.fromisoformat(f'{date}T{hour:02d}:00:00+08:00').timestamp()
                    best=min(choices,key=lambda v:v['endTime'],default=None)
                    w.writerow([date,hour,a,b,sec,best['endTime']/1000-st+120 if best else '',','.join(v['mode'] for v in best['legs']) if best else '',round(1000*(time.monotonic()-t),2)])
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=12)
if __name__=='__main__':
    make()
    run()
