"""Run in .local/bench130 under WSL after building the pilot tiles."""
import csv,json,statistics,time
from pathlib import Path
import valhalla
actor=valhalla.Actor(json.load(open("val.json")))
names=['板橋站出口1','龍山寺站出口1','西門站出口1','台北車站M4','忠孝新生站出口2','頂溪站出口1','古亭站出口1','東門站出口1','大安森林公園站出口1','中正紀念堂站出口1']
places={n:dict(lon=x,lat=y) for n,x,y in json.load(open('../../public/walk.json'))['places']}
baseline=[4627,6792,1161,3361,1204,3277,1442,2291,3752,990,1766,3356,1150,849,604,7063,1696,3300,6054,1482]
with open('val.csv','w',encoding='utf8',newline='') as f:
 w=csv.writer(f)
 w.writerow(['from','to','local_s','val_m','val_s','diff_m','p95_ms'])
 for i,a in enumerate(names):
    for j,k in enumerate([1,3]):
        b=names[(i+k)%10]
        query=dict(locations=[places[a],places[b]],costing='pedestrian',costing_options={'pedestrian':{'walking_speed':4.32}})
        times=[]
        for _ in range(21):
            t=time.perf_counter()
            s=actor.route(query)['trip']['summary']
            times.append((time.perf_counter()-t)*1000)
        sec=baseline[2*i+j]
        w.writerow([a,b,sec,round(s['length']*1000),s['time'],round(s['length']*1000-sec*1.2),round(sorted(times[1:])[18],2)])
