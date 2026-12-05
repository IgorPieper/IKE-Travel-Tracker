"""Import public WroMap names/coordinates, expand grouped figurines, keep legacy IDs."""
import html,json,re,math,unicodedata
from pathlib import Path
from difflib import SequenceMatcher
from shapely.geometry import shape,Point
ROOT=Path(__file__).resolve().parents[1]

def plain(s):return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]*>',' ',s))).strip()
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s.lower().replace('ł','l')).encode('ascii','ignore').decode())
def distance(a,b):
 return math.hypot((a[0]-b[0])*70000,(a[1]-b[1])*111000)
def prepare():
 from urllib.request import urlopen
 cache=ROOT/'.local';pages=cache/'wromap-pages';pages.mkdir(parents=True,exist_ok=True)
 for i in range(1,25):
  path=pages/f'{i}.html'
  if not path.exists():
   with urlopen('https://wromap.pl/pl/ile/'+(f'{i}-str/' if i>1 else ''),timeout=45) as response:path.write_bytes(response.read())
 points_path=cache/'wromap-points.json'
 if not points_path.exists():
  with urlopen('https://wromap.pl/pl/map/',timeout=45) as response:page=response.read().decode('utf-8')
  points=json.loads(html.unescape(re.search(r'data-map="([^"]+)"',page)[1]))['points']
  points_path.write_text(json.dumps(points,ensure_ascii=False),encoding='utf-8')
 points=json.loads((ROOT/'.local/wromap-points.json').read_text(encoding='utf-8'))
 page=''.join((ROOT/'.local/wromap-pages'/f'{i}.html').read_text(encoding='utf-8') for i in range(1,25))
 # A card runs up to the next top-level card, even when it contains a member list.
 cards=re.findall(r'<li class="card card-lite.*?(?=<li class="card card-lite|</ul>\s*<div class="finder-empty"|$)',page,re.S)
 city=shape(json.loads((ROOT/'data/challenges/miasta-wyzwan.json').read_text(encoding='utf-8'))['cities']['dwarfs']['boundary']['geometry'])
 items=[]
 point_by_url={p['u']:p for p in points}
 for card in cards:
  parent=re.search(r'<a[^>]*href="([^"]*?/krasnal/[^"/]+/)"',card)
  if not parent or parent[1] not in point_by_url:continue
  point=point_by_url[parent[1]]
  region=re.search(r'data-reg="(\d+)"',card)[1]
  members=re.search(r'<ul class="cg-members">(.*?)</ul>',card,re.S)
  if members:
   people=[(u,plain(name)) for u,name in re.findall(r'<a href="([^"]+)"[^>]*><b>[^<]+</b>(.*?)</a>',members[1],re.S)]
  else:people=[(parent[1],point['n'])]
  for url,name in people:
   number=re.search(r'/krasnal/(\d+)-',url)[1]
   items.append(dict(id='wromap-'+number,name=name,english=name,group='dwarf',scope='wroclaw' if city.covers(Point(point['lng'],point['lat'])) else 'outside',source=url,location_id=re.search(r'/krasnal/(\d+)-',parent[1])[1],address=plain(re.search(r'<small>(.*?)</small>',card,re.S)[1]) if '<small>' in card else '',coords=[point['lng'],point['lat']],country='LT' if region=='4' else 'PL',unavailable=bool(point.get('no')),limited=point.get('ic','').startswith('o')))
 assert len(items)==1177,(len(cards),len(items))
 old_path=ROOT/'data/challenges/dwarfs-wyzwanie.json';old=json.loads(old_path.read_text(encoding='utf-8'))
 legacy=old.get('legacy_features',old.get('features',[])+old.get('retired_features',[]))
 aliases={};unmatched=[]
 groups={p['u']: [i for i in items if i['location_id']==re.search(r'/krasnal/(\d+)-',p['u'])[1]] for p in points}
 for feature in legacy:
  p=feature['properties'];xy=feature['geometry']['coordinates'];name=norm(p['name']);candidates=[]
  for item in items:
   dist=distance(xy,item['coords'])
   if dist>=150:continue
   similarity=SequenceMatcher(None,name,norm(item['name'])).ratio()
   if dist<150 and similarity>=.62:candidates.append((similarity-dist/1500,item))
  group_matches=[]
  for point in points:
   dist=distance(xy,[point['lng'],point['lat']])
   if dist>=150:continue
   similarity=SequenceMatcher(None,name,norm(point['n'])).ratio()
   if similarity>=.62:group_matches.append((similarity-dist/1500,point))
  if group_matches and (not candidates or max(group_matches,key=lambda x:x[0])[0]>=max(candidates,key=lambda x:x[0])[0]):
   parent=max(group_matches,key=lambda x:x[0])[1]
   aliases[p['id']]=[i['id'] for i in groups[parent['u']]]
  elif candidates:
   match=max(candidates,key=lambda x:x[0])[1]
   aliases[p['id']]=[match['id']]
  else:unmatched.append(p['name'])
 features=[]
 for item in items:
  xy=item.pop('coords');item['description']=item.pop('address');item['description_en']=item['description']
  features.append(dict(type='Feature',properties=item,geometry=dict(type='Point',coordinates=xy)))
 data=dict(type='FeatureCollection',features=features,legacy_features=legacy,retired_features=legacy,aliases=aliases,updated='2026-12-04',sources=[dict(title='WroMap · public dwarf catalogue, 13.11.2026',url='https://wromap.pl/pl/ile/')])
 old_path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print('Dwarfs:',len(features),'city',sum(x['properties']['scope']=='wroclaw' for x in features),'outside',sum(x['properties']['scope']=='outside' for x in features),'legacy matched',len(aliases),'unmatched',len(unmatched));print('Unmatched sample',unmatched[:18])
if __name__=='__main__':prepare()
