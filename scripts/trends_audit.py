"""Recalculate published quartiles independently from cleaned observations."""
from collections import defaultdict
import statistics
import json

from scripts.trends import PUBLIC, merge, batch_records, records


def audit():
    index=json.loads((PUBLIC/'index.json').read_bytes())
    batches=index['batches']
    for key,meta in index['cities'].items():
        shard=json.loads((PUBLIC/(key+'-'+meta['sha256'][:16]+'.json')).read_bytes())
        values=defaultdict(list)
        for kind in 'ac':
            for record in records(key,kind,batches):
                if record is not None:
                    name,category,age,season,price=record
                    if season in batches[index['rentFrom'] if kind=='c' else 0:]:
                        values[name,category,age,batches.index(season)].append(price)
        checked=0
        for area in shard['zones']:
            for category,age,season,n,*stats in area['rows']:
                raw=sorted(values.pop((area['name'],category,age,season)))
                if len(raw)!=n or n<10:
                    raise ValueError("Bad count")
                if n<30:
                    if stats:
                        raise ValueError("Masked sample has prices")
                    continue
                if abs(statistics.median(raw)-stats[1])>.00501:
                    raise ValueError("Bad median")
                for p,observed in zip((.25,.75),[stats[0],stats[2]]):
                    i,f=divmod((n-1)*p,1)
                    i=int(i)
                    if abs(raw[i]+(raw[i+1]-raw[i])*f-observed)>.00501:
                        raise ValueError("Bad percentile")
                checked+=1
        if (key in "afhbde" and checked<2) or any(len(v)>=10 and name in {z["name"] for z in shard["zones"]} for (name,*_),v in values.items()):
            raise ValueError("Unaccounted sample")
        print(key,checked,"price groups verified",flush=True)


def audit_lateness():
    # Count every stage from scratch instead of carrying the records forward.
    index=json.loads((PUBLIC/'index.json').read_bytes())
    late=json.loads((PUBLIC/'quality.json').read_bytes())['late']
    batches=index['batches']
    for key,kind in (('a','c'),('u','a'),('i','a')):
        meta=index['cities'][key]
        zones={z['name'] for z in json.loads((PUBLIC/(key+'-'+meta['sha256'][:16]+'.json')).read_bytes())['zones']}
        parts=[batch_records(key,kind,b) for b in batches]
        stages=[]
        for n in range(len(batches)):
            stages.append([v[3] for v in merge(parts[:n+1]) if v and v[0] in zones])
        first=index['rentFrom'] if kind=='c' else 0
        shares=[[] for _ in range(4)]
        for i in range(first,len(batches)-4):
            final=stages[i+4].count(batches[i])
            if final>=30:
                for lag in range(4):
                    shares[lag].append(min(1,stages[i+lag].count(batches[i])/final))
        expected=[round(statistics.median(s),3) if len(s)>=4 else None for s in shares]
        if expected!=late[kind][key]:
            raise ValueError(f"Bad late share {key} {expected} {late[kind][key]}")
        print(key,kind,expected,"late shares verified",flush=True)


if __name__=='__main__':
    audit_lateness()
    audit()
