import json,re,hashlib,xml.etree.ElementTree as ET
from pathlib import Path
root=Path(__file__).resolve().parents[1];out=root/'data/challenges'
from urllib.request import urlopen
(root/'.local').mkdir(exist_ok=True)
def cached(name,url):
 path=root/'.local'/name
 if not path.exists():
  with urlopen(url,timeout=45) as response:path.write_bytes(response.read())
 return path.read_text(encoding='utf-8')
def save(key,features,sources):
 d=dict(type='FeatureCollection',features=features,sources=sources,updated='2026-12-04')
 (out/(key+'-wyzwanie.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(key,len(features))
def feature(key,name,en,lon,lat,**props):return dict(type='Feature',properties=dict(id=key,name=name,english=en,**props),geometry=dict(type='Point',coordinates=[round(lon,6),round(lat,6)]))
import sys
sys.path.insert(0,str(root))
from scripts.prepare_dwarfs import prepare as prepare_dwarfs
prepare_dwarfs()
s=cached('wejherowo-vr.txt','https://www.wejherowo.pl/kalwaria360/indexdata/index_vr.xml');pairs=re.findall(r'@PanoName="([^"]+)".*?<scene name="([^"]+)"\s+latitude="([^"]+)"\s+longitude="([^"]+)"',s,re.S)
messages=ET.fromstring(cached('wejherowo-en.xml','https://www.wejherowo.pl/kalwaria360/indexdata/index_messages_en.xml'));english={x.attrib['name']:x.text for x in messages.findall('data')}
features=[]
for name,key,lat,lon in pairs:
 if any(v in name for v in ['wnętrze','z lotu','Wejście na','Kościół św. Anny','Grób hrabiny']):continue
 features.append(feature('chapel-'+key,name,english.get('en_'+key+'_title') or name,float(lon),float(lat),country='PL',group='chapel'))
save('calvary',features,[{'title':'Miasto Wejherowo · Kalwaria Wejherowska','url':'https://www.wejherowo.pl/kalwaria360/'}])

# Apply exact municipal clipping after refreshing the point catalogues.
import sys
sys.path.insert(0,str(root))
from scripts.prepare_city_challenges import prepare
prepare()
