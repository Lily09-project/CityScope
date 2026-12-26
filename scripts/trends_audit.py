"""Recalculate published quartiles independently from cleaned observations."""
from collections import defaultdict
import statistics
import json

from scripts.trends import PUBLIC, records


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
                    if season in batches:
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


if __name__=='__main__':
    audit()
