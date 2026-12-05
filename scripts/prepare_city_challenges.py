"""Offline municipal boundaries for the city mini-challenge map template."""
import json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from src.focus_map import local_features,bounds
from shapely.geometry import shape,mapping,box,Point
CITIES={'boars':('Krynica Morska','prg:221001_1'),'calvary':('Wejherowo','prg:221503_1'),'dwarfs':('Wrocław','prg:026401_1'),'hewelion':('Gdańsk','prg:226101_1')}
def prepare():
 cities={}
 features=local_features('miasta-polska.json.gz')
 for key,(name,id) in CITIES.items():
  feature=next(f for f in features if f['properties']['division_id']==id)
  geometry=shape(feature['geometry']).buffer(0).simplify(.00002,preserve_topology=True)
  boundary={'type':'Feature','properties':{'name':name,'id':id},'geometry':mapping(geometry)}
  mask={'type':'Feature','properties':{},'geometry':mapping(box(-180,-85.05113,180,85.05113).difference(geometry))}
  cities[key]={'name':name,'bounds':bounds(boundary['geometry']),'boundary':boundary,'mask':mask}
  w,s,e,n=cities[key]['bounds'];dx=max(.02,e-w)*.25;dy=max(.02,n-s)*.25
  nearby=box(w-dx,s-dy,e+dx,n+dy);context=[]
  candidates=[f for f in features if f['properties']['division_id']!=id]
  candidates.extend(f for f in local_features('rejony.json.gz') if f['properties']['country']=='PL' and f['properties'].get('level')=='subregion' and f['geometry'])
  for neighbor in candidates:
   nw,ns,ne,nn=bounds(neighbor['geometry'])
   if nw>e+dx or ne<w-dx or ns>n+dy or nn<s-dy:continue
   outline=shape(neighbor['geometry']).buffer(0).boundary.intersection(nearby).difference(geometry).simplify(.0003,preserve_topology=True)
   if not outline.is_empty and outline.geom_type in ('LineString','MultiLineString'):
    context.append({'type':'Feature','properties':{'name':neighbor['properties'].get('@name') or neighbor['properties']['name']},'geometry':mapping(outline)})
  cities[key]['context']={'type':'FeatureCollection','features':context}
  if key in ('dwarfs','calvary'):
   filename='wroclaw.geojson' if key=='dwarfs' else 'wejherowo.geojson'
   district_data=json.loads((ROOT/'data/sources/city-districts'/filename).read_text(encoding='utf-8'))
   districts=[]
   for district in district_data['features']:
    polygon=shape(district['geometry']).buffer(0).intersection(geometry).simplify(.00002,preserve_topology=True).intersection(geometry)
    if polygon.is_empty:continue
    districts.append({**district,'geometry':mapping(polygon)})
   cities[key]['districts']={'type':'FeatureCollection','features':districts}
   cities[key]['district_sources']=district_data['sources']
  if key not in ('hewelion','dwarfs'):
   path=ROOT/'data/challenges'/f'{key}-wyzwanie.json';data=json.loads(path.read_text(encoding='utf-8'))
   active=[];retired={f['properties']['id']:f for f in data.get('retired_features',[])}
   for f in data['features']:
    if geometry.covers(Point(f['geometry']['coordinates'])):active.append(f)
    else:retired[f['properties']['id']]=f
   data['features']=active
   if retired:data['retired_features']=list(retired.values())
   path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
   print(key,len(active),'places;',len(retired),'outside city boundaries retained for imports')
 path=ROOT/'data/challenges/miasta-wyzwan.json'
 path.write_text(json.dumps({'cities':cities,'source':'Państwowy Rejestr Granic (PRG), bundled city boundaries'},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
 print('City map boundaries:',path.stat().st_size,'bytes')
if __name__=='__main__':prepare()
