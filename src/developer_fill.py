"""Date-aware developer visits. Calendar intervals are inclusive and never overlap."""
import json
import math
import random
from datetime import date
from decimal import Decimal
from uuid import uuid4


def default_dates(today):
    year=max(1,today.year-30)
    try: first=today.replace(year=year)
    except ValueError: first=today.replace(year=year,day=28)
    return first,today


class Calendar:
    def __init__(self, rows, first, last, minimum, maximum):
        from .atlas import MAP_CATEGORIES, SKIP_LINKED, additional_visits
        self.last=last.toordinal();self.minimum=minimum;self.maximum=maximum
        start=first.toordinal();end=min(date.max.toordinal(),self.last+maximum)
        occupied=[]
        for row in rows:
            if row['kategoria'] not in (*MAP_CATEGORIES,'pinezka') or row.get('tryb') in ('auto',SKIP_LINKED):continue
            for visit in [row,*additional_visits(row)]:
                if not visit.get('data'):continue
                left=date.fromisoformat(visit['data']).toordinal()
                right=date.fromisoformat(visit.get('data_konca') or visit['data']).toordinal()
                if left<=end and right>=start:occupied.append((max(start,left),min(end,max(left,right))))
        self.gaps=[];cursor=start
        for left,right in sorted(occupied):
            if left>cursor:self.gaps.append((cursor,left-1))
            cursor=max(cursor,right+1)
        if cursor<=end:self.gaps.append((cursor,end))

    def take(self,rng):
        weights=[max(0,min(self.last,right-self.minimum)-left+1) for left,right in self.gaps]
        total=sum(weights)
        if not total:return None
        offset=rng.randrange(total)
        for index,weight in enumerate(weights):
            if offset>=weight:offset-=weight;continue
            left,right=self.gaps[index];arrival=left+offset
            departure=arrival+rng.randint(self.minimum,min(self.maximum,right-arrival))
            gaps=[]
            if left<arrival:gaps.append((left,arrival-1))
            if departure<right:gaps.append((departure+1,right))
            self.gaps[index:index+1]=gaps
            return date.fromordinal(arrival).isoformat(),date.fromordinal(departure).isoformat()


def fill(rows,candidates,percentage,status,*,today=None,rng=None,arrival_from=None,arrival_until=None,stay_min=1,stay_max=7,allow_repeats=False):
    from .atlas import SKIP_LINKED, additional_visits, trip_members
    today=today or date.today();rng=rng or random.Random()
    defaults=default_dates(today)
    first=date.fromisoformat(arrival_from) if arrival_from is not None else defaults[0]
    last=date.fromisoformat(arrival_until) if arrival_until is not None else defaults[1]
    if (first>last or type(stay_min) is not int or type(stay_max) is not int
            or not 1<=stay_min<=stay_max<date.max.toordinal() or type(allow_repeats) is not bool
            or status not in ('visited','planned') or type(percentage) not in (int,float)
            or not math.isfinite(percentage) or not 0<=percentage<=100):raise ValueError('Invalid developer date settings')
    existing={(r['kategoria'],r['id']):r for r in rows if r.get('tryb')!=SKIP_LINKED}
    candidates=list({(p['kategoria'],p['id']):p for p in candidates}.values())
    candidate_keys={(p['kategoria'],p['id']) for p in candidates}
    empty=[p for p in candidates if (p['kategoria'],p['id']) not in existing]
    pool=candidates if allow_repeats else empty
    requested=math.ceil(Decimal(str(percentage))*len(pool)/100)
    eligible=[p for p in pool if len(additional_visits(existing.get((p['kategoria'],p['id']),{})))<100]
    calendar=Calendar(rows,first,last,stay_min,stay_max)
    selected=rng.sample(eligible,min(requested,len(eligible)))
    updated=list(rows)
    positions={(row['kategoria'],row['id']):index for index,row in enumerate(updated)}
    added=repeat_count=new_places=0;moved={};exhausted=False
    for place in selected:
        dates=calendar.take(rng)
        if dates is None:exhausted=True;break
        arrival,departure=dates;key=(place['kategoria'],place['id']);stored=existing.get(key)
        mode='plan' if status=='planned' else ''
        if stored and stored.get('tryb')!='auto':
            record=dict(stored);visits=additional_visits(stored)
            if stored.get('tryb')=='plan' and mode!='plan':
                # Preserve the old plan as an additional visit; a real visit is primary.
                previous={'id':str(uuid4()),'tryb':'plan',**{k:stored.get(k,'') for k in ('data','data_niepewna','data_konca','data_konca_niepewna')}}
                visits=[{**v,'tryb':v.get('tryb','plan')} for v in visits]
                visits.insert(0,previous)
                moved[':'.join(key)]=':'.join(key)+':visit:'+previous['id']
                record.update(tryb='',data=arrival,data_konca=departure,data_niepewna='',data_konca_niepewna='')
            else:visits.append({'id':str(uuid4()),'data':arrival,'data_konca':departure,'tryb':mode})
            record['kolejne_wizyty']=json.dumps(visits,separators=(',',':'));repeat_count+=1
            updated[positions[key]]=record
        else:
            record={**(stored or {}),**place,'tryb':mode,'data':arrival,'data_konca':departure}
            if key in positions:updated[positions[key]]=record
            else:
                updated.append(record)
            new_places+=1
        added+=1
    if moved:
        updated=[{**r,'miejsca':json.dumps([moved.get(k,k) for k in trip_members(r)],separators=(',',':'))} if r['kategoria']=='wycieczka' else r for r in updated]
    return updated,{'added':added,'added_places':new_places,'repeat_visits':repeat_count,'pool':len(pool),'target':requested,
        'remaining':len(eligible) if allow_repeats else len(empty)-added,'total':len(candidates),'filled':len({(r['kategoria'],r['id']) for r in updated if r.get('tryb')!=SKIP_LINKED and (r['kategoria'],r['id']) in candidate_keys}),
        'status':status,'dates_exhausted':exhausted,'missing_dates':requested-added if exhausted else 0,'moved_visits':moved}
